/** StudyService: session trees, nested side-question nodes, and note generation. */
import { randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { Context } from "@deepseek-ai/cordis"
import type { Session, SessionEvent } from "@deepseek-ai/dsh-session"
import type { StudyBuddyConfig } from "../config.ts"
import type {
  CreateNodeRequest, StudyAnchor, StudyCorpus, StudyNode, StudyNodeView,
  StudyTree, StudyTreeView, StudyNoteVersionMeta, StudyGenerateNoteResult,
  StudyTemplateFile,
} from "../contract/types.ts"
import { buildCorpus, deriveStatus, extractOwnTurns, extractQaPairs, extractTurns, truncateCorpus } from "../core/corpus.ts"
import type { CorpusEvent, ExtractedTurn } from "../core/corpus.ts"
import { needsGeneratedTitle, resolveNodeTitle } from "../core/node-title.ts"
import { studyReferenceQuestion } from "../core/references.ts"
import { generateNodeTitle, isOwnHumanPrompt } from "./titles.ts"
import { renderAgentSource, renderDirect } from "../core/note.ts"
import { StudyStore } from "../core/store.ts"
import { childrenOf, findNode, preOrder, subtreeIds } from "../core/tree.ts"
import { loadTemplates, TEMPLATE_FILES, compileTemplate } from "../core/templates.ts"
import { BUILTIN_TEMPLATES } from "../core/builtin-templates.ts"
import { readSettings, writeSettings } from "../core/settings.ts"
import type { StudySettings } from "../contract/types.ts"
import { forkNestedSideSession, readSessionEvents, readSessionTitle, resolveMainSessionId, sessionExists } from "./sessions.ts"
import { generateAgentSource } from "./agent.ts"

export class StudyServiceError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "StudyServiceError"
  }
}

/** Host-side learning service bound to one workspace resolver. */
export class StudyService {
  private readonly stores = new Map<string, StudyStore>()
  private readonly writeQueues = new Map<string, Promise<unknown>>()
  /** Nodes whose model title generation was already attempted for one node revision. */
  private readonly titleAttempts = new Set<string>()
  /** Nodes with a title generation call in flight. */
  private readonly titleInFlight = new Set<string>()

  constructor(
    private readonly ctx: Context,
    private readonly config: StudyBuddyConfig,
    private readonly resolveWorkspace: (sessionId: string) => Promise<string | undefined>,
  ) {}

  private async rootOf(sessionId: string): Promise<string> {
    const root = await this.resolveWorkspace(sessionId)
    if (root === undefined) throw new StudyServiceError("workspace not found for session", 404)
    return root
  }

  private store(root: string): StudyStore {
    let store = this.stores.get(root)
    if (store === undefined) {
      store = new StudyStore(root)
      this.stores.set(root, store)
    }
    return store
  }

  private serialize<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.writeQueues.get(key) ?? Promise.resolve()
    const next = previous.then(task, task)
    this.writeQueues.set(key, next.catch(() => undefined))
    return next
  }

  // ---- session tree ----

  private async readTree(mainSessionId: string): Promise<{ tree: StudyTree; workspace: string }> {
    const workspace = await this.rootOf(mainSessionId)
    const tree = await this.store(workspace).readTree(mainSessionId)
    return { tree, workspace }
  }

  /** Resolve a side-question node session to its owning main conversation. */
  private async mainOf(sessionId: string): Promise<string> {
    return resolveMainSessionId(this.ctx, sessionId)
  }

  /** Read the full tree with every node's derived view state. */
  async readTreeView(sessionId: string): Promise<StudyTreeView> {
    const mainSessionId = await this.mainOf(sessionId)
    const { tree } = await this.readTree(mainSessionId)
    const nodes: Record<string, StudyNodeView> = {}
    await Promise.all(tree.nodes.map(async node => {
      nodes[node.id] = await this.nodeView(tree, node)
    }))
    return { tree, nodes }
  }

  private async nodeView(tree: StudyTree, node: StudyNode): Promise<StudyNodeView> {
    const childCount = childrenOf(tree, node.id).length
    const isRoot = node.id === tree.rootNodeId
    let status: StudyNodeView["status"] = "draft"
    let displayTitle = ""
    let lastAnswerExcerpt: string | undefined
    let ownTurns: import("../contract/types.ts").StudyNodeTurn[] | undefined
    let lagCount: number | undefined
    const exists = isRoot ? true : await sessionExists(this.ctx, node.sessionId)
    if (!exists) {
      status = "missing"
    } else {
      try {
        const events = await readSessionEvents(this.ctx, node.sessionId)
        status = deriveStatus(events)
        ownTurns = extractOwnTurns(events)
        const qa = extractQaPairs(events)
        const last = qa.at(-1)
        if (last !== undefined && last.answer !== "") {
          lastAnswerExcerpt = last.answer.split("\n").find(line => line.trim() !== "")?.slice(0, 140)
        }
        const firstQuestion = studyReferenceQuestion(qa[0]?.question ?? "")
        displayTitle = resolveNodeTitle({ node, events, firstQuestion, isRoot })
        if (!isRoot) this.queueTitleGeneration(node, events)
        if (!isRoot && node.anchor !== undefined) {
          const parent = findNode(tree, node.parentNodeId ?? "")
          if (parent !== undefined) {
            const parentEvents = await readSessionEvents(this.ctx, parent.sessionId)
            lagCount = extractTurns(parentEvents).filter(turn => turn.seq > (node.anchor as StudyAnchor).seq).length
          }
        }
      } catch {
        status = "missing"
      }
    }
    if (displayTitle === "") displayTitle = isRoot ? "主会话" : "侧问"
    // Nodes created before the organize kind existed are matched by their fixed title.
    const kind = node.kind ?? (node.title === "AI 整理笔记" ? "organize" : undefined)
    return {
      ...node,
      ...(kind === undefined ? {} : { kind }),
      status,
      displayTitle,
      ...(lastAnswerExcerpt === undefined ? {} : { lastAnswerExcerpt }),
      ...(ownTurns === undefined ? {} : { ownTurns }),
      childCount,
      ...(node.anchor === undefined ? {} : { forkSourceTurn: node.anchor.turn }),
      ...(lagCount === undefined ? {} : { lagCount }),
    }
  }

  /** React to a live session event: generate a node title once its own first question arrives. */
  onSessionEvent(session: Session, event: SessionEvent): void {
    if (!isOwnHumanPrompt(session, event)) return
    if (session.header.origin !== "side") return
    void this.handleOwnPrompt(session).catch((error: unknown) => {
      this.ctx.logger.warn(`study-buddy: handling own prompt for "${String(session.id)}" failed: ${String(error)}`)
    })
  }

  private async handleOwnPrompt(session: Session): Promise<void> {
    const mainSessionId = await this.mainOf(String(session.id))
    const { tree } = await this.readTree(mainSessionId)
    const node = tree.nodes.find(item => String(item.sessionId) === String(session.id))
    if (node === undefined) return
    const events = await readSessionEvents(this.ctx, node.sessionId)
    this.queueTitleGeneration(node, events)
  }

  /** Resolve the live Session object for a node session, when it is currently in the store. */
  private liveSession(sessionId: StudyNode["sessionId"]): Session | undefined {
    const sessions = this.ctx.get("sessions") as { get?: (id: string) => Session | undefined } | undefined
    return sessions?.get?.(sessionId as never)
  }

  /** Rename a live node session through DSH's native sessionTitle service (best effort). */
  private renameLiveSession(sessionId: StudyNode["sessionId"], title: string): void {
    const session = this.liveSession(sessionId)
    if (session === undefined) return
    const titles = this.ctx.get("sessionTitle") as { rename?: (target: Session, next: string) => unknown } | undefined
    try { titles?.rename?.(session, title) } catch (error: unknown) {
      this.ctx.logger.warn(`study-buddy: renaming session "${sessionId}" failed: ${String(error)}`)
    }
  }

  /** Ask the model for a short title once per node revision, then write it as the native session title. */
  private queueTitleGeneration(node: StudyNode, events: readonly CorpusEvent[]): void {
    if (node.kind === "organize" || this.titleInFlight.has(node.id)) return
    const qa = extractQaPairs(events)
    const rawQuestion = qa[0]?.question ?? ""
    if (rawQuestion === "") return
    const firstQuestion = studyReferenceQuestion(rawQuestion)
    if (!needsGeneratedTitle({ node, events, firstQuestion, isRoot: false })) return
    const session = this.liveSession(node.sessionId)
    if (session === undefined) return
    const key = `${node.id}:${node.updatedAt}`
    if (this.titleAttempts.has(key)) return
    this.titleAttempts.add(key)
    this.titleInFlight.add(node.id)
    const answer = qa[0]?.answer ?? ""
    void generateNodeTitle(this.ctx, session, { question: firstQuestion, ...(answer === "" ? {} : { answer }) })
      .then(title => {
        if (title === undefined) return
        const titles = this.ctx.get("sessionTitle") as { rename?: (target: Session, next: string) => unknown } | undefined
        try { titles?.rename?.(session, title) } catch (error: unknown) {
          this.ctx.logger.warn(`study-buddy: writing generated title for "${node.id}" failed: ${String(error)}`)
        }
      })
      .catch((error: unknown) => {
        this.ctx.logger.warn(`study-buddy: generating title for "${node.id}" failed: ${String(error)}`)
      })
      .finally(() => { this.titleInFlight.delete(node.id) })
  }

  /** Create a child node by forking its parent at the anchor. Idempotent by requestKey. */
  async createNode(sessionId: string, request: CreateNodeRequest): Promise<StudyNode> {
    const mainSessionId = await this.mainOf(sessionId)
    return this.serialize(`tree:${mainSessionId}`, async () => {
      const { tree, workspace } = await this.readTree(mainSessionId)
      // Idempotency: the same requestKey returns the already-created node, never a second fork.
      const existing = tree.nodes.find(node => node.requestKey === request.requestKey)
      if (existing !== undefined) return existing
      const parent = findNode(tree, request.parentNodeId)
      if (parent === undefined) throw new StudyServiceError(`parent node "${request.parentNodeId}" not found`, 404)
      validateAnchor(request.anchor)
      // Only explicit user/organizer titles are pinned now; ordinary side questions get a
      // model-generated DSH session title after their own first prompt.
      const title = request.title?.trim() || undefined
      const child = await forkNestedSideSession(this.ctx, {
        parentSessionId: String(parent.sessionId),
        atSeq: request.anchor.seq,
        ...(title === undefined ? {} : { title }),
        ...(request.agentPreset === undefined ? {} : { agentPreset: request.agentPreset }),
      })

      const now = new Date().toISOString()
      const node: StudyNode = {
        id: `node_${randomUUID()}`,
        sessionId: child.sessionId as StudyNode["sessionId"],
        parentNodeId: parent.id,
        anchor: request.anchor,
        requestKey: request.requestKey,
        ...(title === undefined ? {} : { title }),
        ...(request.kind === undefined ? {} : { kind: request.kind }),
        included: true,
        createdAt: now,
        updatedAt: now,
      }
      tree.nodes.push(node)
      tree.updatedAt = now
      await this.store(workspace).saveTree(tree)
      return node
    })
  }

  /** Update a node's user-editable fields (title, included). */
  async updateNode(sessionId: string, nodeId: string, patch: { title?: string; included?: boolean }): Promise<StudyNode> {
    const mainSessionId = await this.mainOf(sessionId)
    return this.serialize(`tree:${mainSessionId}`, async () => {
      const { tree, workspace } = await this.readTree(mainSessionId)
      const node = findNode(tree, nodeId)
      if (node === undefined) throw new StudyServiceError(`node "${nodeId}" not found`, 404)
      if (patch.title !== undefined) node.title = patch.title
      if (patch.included !== undefined) node.included = node.id === tree.rootNodeId ? true : patch.included
      node.updatedAt = new Date().toISOString()
      tree.updatedAt = node.updatedAt
      await this.store(workspace).saveTree(tree)
      if (patch.title !== undefined && patch.title.trim() !== "") this.renameLiveSession(node.sessionId, patch.title)
      return node
    })
  }

  /** Delete a node and its subtree from the tree; underlying sessions are kept. */
  async deleteNode(sessionId: string, nodeId: string): Promise<void> {
    const mainSessionId = await this.mainOf(sessionId)
    await this.serialize(`tree:${mainSessionId}`, async () => {
      const { tree, workspace } = await this.readTree(mainSessionId)
      if (nodeId === tree.rootNodeId) throw new StudyServiceError("the root node cannot be deleted")
      const ids = new Set(subtreeIds(tree, nodeId))
      if (ids.size === 0) throw new StudyServiceError(`node "${nodeId}" not found`, 404)
      tree.nodes = tree.nodes.filter(node => !ids.has(node.id))
      tree.updatedAt = new Date().toISOString()
      await this.store(workspace).saveTree(tree)
    })
  }

  // ---- mainline ----

  /** Read the workspace settings for a session's workspace. */
  async readSettingsFor(sessionId: string): Promise<StudySettings> {
    return readSettings(await this.rootOf(await this.mainOf(sessionId)))
  }

  /** Merge and persist workspace settings for a session's workspace. */
  async updateSettingsFor(sessionId: string, patch: Partial<StudySettings>): Promise<StudySettings> {
    return writeSettings(await this.rootOf(await this.mainOf(sessionId)), patch)
  }

  /** Extract the main conversation's turns for reference. */
  async readMainline(sessionId: string): Promise<{ turns: ExtractedTurn[]; title: string }> {
    const mainSessionId = await this.mainOf(sessionId)
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const title = await readSessionTitle(this.ctx, mainSessionId)
    return { turns: extractTurns(events), title }
  }

  // ---- corpus & notes ----

  /** Build the note corpus for a main session. Only included, non-draft nodes unless includeAll. */
  async buildCorpusFor(sessionId: string, options: { includeAll?: boolean } = {}): Promise<StudyCorpus> {
    const mainSessionId = await this.mainOf(sessionId)
    const { tree } = await this.readTree(mainSessionId)
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const turns = extractTurns(events)
    const title = await readSessionTitle(this.ctx, mainSessionId)
    const nodes: { nodeId: string; parentNodeId?: string; parentTitle?: string; anchor?: StudyAnchor; title: string; included: boolean; depth: number; status: import("../contract/types.ts").StudyNodeStatus; qa: { question: string; answer: string }[] }[] = []
    for (const entry of preOrder(tree)) {
      const node = entry.node
      if (node.id === tree.rootNodeId) continue
      if (options.includeAll !== true && !node.included) continue
      const nodeEvents = await readSessionEvents(this.ctx, node.sessionId)
      const status = deriveStatus(nodeEvents)
      if (options.includeAll !== true && status === "draft") continue
      const qa = extractQaPairs(nodeEvents)
      // A node with no human question (empty organizer / placeholder) contributes nothing
      // to a summary; keep it out even when includeAll is requested.
      if (qa.length === 0) continue
      // “AI 整理笔记” nodes are note-generation meta conversations, not learning material.
      if ((node.kind ?? (node.title === "AI 整理笔记" ? "organize" : undefined)) === "organize") continue
      const title = resolveNodeTitle({ node, events: nodeEvents, firstQuestion: studyReferenceQuestion(qa[0]?.question ?? ""), isRoot: false })
      nodes.push({
        nodeId: node.id,
        ...(node.anchor === undefined ? {} : { anchor: node.anchor }),
        title,
        included: node.included,
        depth: entry.depth,
        status,
        qa,
      })
    }
    // Attach each card to its nearest ancestor that is itself in the corpus; direct root children attach to the mainline.
    const titles = new Map(nodes.map(entry => [entry.nodeId, entry.title]))
    for (const entry of nodes) {
      let parentId = findNode(tree, entry.nodeId)?.parentNodeId
      while (parentId !== undefined && parentId !== tree.rootNodeId && !titles.has(parentId)) {
        parentId = findNode(tree, parentId)?.parentNodeId
      }
      if (parentId === undefined || parentId === tree.rootNodeId) continue
      entry.parentNodeId = parentId
      const parentTitle = titles.get(parentId)
      if (parentTitle !== undefined) entry.parentTitle = parentTitle
    }
    return truncateCorpus(buildCorpus({ topic: title, mainSessionId, mainTitle: title, turns, nodes }))
  }

  /** Generate a new note version directly from templates (no model). */
  async generateDirect(sessionId: string, options: { includeAll?: boolean } = {}): Promise<StudyGenerateNoteResult> {
    const mainSessionId = await this.mainOf(sessionId)
    const workspace = await this.rootOf(mainSessionId)
    const settings = await readSettings(workspace)
    const mergedOptions = { includeAll: options.includeAll ?? false }
    const corpus = await this.buildCorpusFor(mainSessionId, mergedOptions)
    const templates = await loadTemplates(join(workspace, settings.templateDir), true)
    const rendered = renderDirect(corpus, templates)
    const written = await this.writeVersion(workspace, mainSessionId, corpus, "direct", "", rendered, settings.notesDir)
    const warnings = [...(corpus.warnings ?? []), ...(written.warnings ?? [])]
    return warnings.length === 0 ? written : { ...written, warnings }
  }

  /** Run the optional agent pass and render the result into a new note version. */
  async generateAgent(sessionId: string, options: { includeAll?: boolean } = {}): Promise<StudyGenerateNoteResult & { warnings: string[] }> {
    const mainSessionId = await this.mainOf(sessionId)
    const workspace = await this.rootOf(mainSessionId)
    const settings = await readSettings(workspace)
    const mergedOptions = { includeAll: options.includeAll ?? false }
    const corpus = await this.buildCorpusFor(mainSessionId, mergedOptions)
    const templates = await loadTemplates(join(workspace, settings.templateDir), true)
    const result = await generateAgentSource(this.ctx, corpus, templates["prompt.md"])
    const rendered = renderAgentSource(result.source, corpus, templates)
    const written = await this.writeVersion(workspace, mainSessionId, corpus, "agent", result.source, rendered, settings.notesDir)
    return { ...written, warnings: [...(corpus.warnings ?? []), ...result.warnings, ...(written.warnings ?? [])] }
  }

  private async writeVersion(
    workspace: string,
    mainSessionId: string,
    corpus: StudyCorpus,
    mode: "direct" | "agent",
    source: string,
    rendered: { markdown: string; html: string; templateHash: string },
    notesDir?: string,
  ): Promise<StudyGenerateNoteResult> {
    const versionId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 6)}`
    const dir = join(workspace, notesDir ?? this.config.notesDir, mainSessionId, versionId)
    await mkdir(dir, { recursive: true })
    const meta = {
      id: versionId,
      mainSessionId,
      mode,
      templateSet: this.config.templateDir,
      templateHash: rendered.templateHash,
      createdAt: new Date().toISOString(),
      includedCards: corpus.cards.filter(card => card.included).map(card => card.nodeId),
      stats: corpus.stats,
      ...(corpus.warnings === undefined ? {} : { warnings: corpus.warnings }),
      ...(corpus.truncated === undefined ? {} : { truncated: corpus.truncated }),
    }
    await writeFile(join(dir, "corpus.json"), JSON.stringify(corpus, null, 2) + "\n", "utf8")
    await writeFile(join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n", "utf8")
    if (mode === "agent") await writeFile(join(dir, "source.md"), source, "utf8")
    await writeFile(join(dir, "note.md"), rendered.markdown, "utf8")
    await writeFile(join(dir, "note.html"), rendered.html, "utf8")
    return {
      versionId,
      notePath: join(dir, "note.md"),
      htmlPath: join(dir, "note.html"),
      stats: corpus.stats,
      ...(corpus.warnings === undefined ? {} : { warnings: corpus.warnings }),
    }
  }

  /**
   * Create the Study side-question that organizes the tree into a note: a fresh
   * child of the root anchored at the main conversation's latest turn, composed
   * with the Study preset, with the organize prompt pre-filled in the composer.
   */
  async createOrganizeNode(mainSessionId: string): Promise<{ node: StudyNode; prompt: string }> {
    mainSessionId = await this.mainOf(mainSessionId)
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const turns = extractTurns(events)
    const last = turns.at(-1)
    if (last === undefined) throw new StudyServiceError("主会话还没有已完成的回答，无法用 AI 整理。")
    const settings = await this.readSettingsFor(mainSessionId)
    const node = await this.createNode(mainSessionId, {
      parentNodeId: "node_root",
      anchor: { kind: "turn", turn: last.turn, seq: last.seq },
      requestKey: `organize-${String(Date.now())}-${randomUUID().slice(0, 8)}`,
      title: "AI 整理笔记",
      agentPreset: "study",
      kind: "organize",
    })
    return { node, prompt: settings.organizePrompt ?? "" }
  }

  /** List note versions for a main session (newest first). */
  async listNoteVersions(sessionId: string): Promise<StudyNoteVersionMeta[]> {
    const mainSessionId = await this.mainOf(sessionId)
    const workspace = await this.rootOf(mainSessionId)
    const { readdir, readFile } = await import("node:fs/promises")
    const base = join(workspace, this.config.notesDir, mainSessionId)
    try {
      const entries = await readdir(base, { withFileTypes: true })
      const versions: StudyNoteVersionMeta[] = []
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        try {
          versions.push(JSON.parse(await readFile(join(base, entry.name, "meta.json"), "utf8")) as StudyNoteVersionMeta)
        } catch { /* incomplete version directory ignored */ }
      }
      return versions.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
      throw error
    }
  }

  /** Read one note version's files. */
  async readNoteVersion(sessionId: string, versionId: string): Promise<{ meta: unknown; markdown: string; html: string; notePath: string; htmlPath: string }> {
    const mainSessionId = await this.mainOf(sessionId)
    const workspace = await this.rootOf(mainSessionId)
    const { readFile } = await import("node:fs/promises")
    const dir = join(workspace, this.config.notesDir, mainSessionId, versionId)
    const meta = JSON.parse(await readFile(join(dir, "meta.json"), "utf8")) as unknown
    const markdown = await readFile(join(dir, "note.md"), "utf8").catch(() => "")
    const html = await readFile(join(dir, "note.html"), "utf8").catch(() => "")
    return { meta, markdown, html, notePath: join(dir, "note.md"), htmlPath: join(dir, "note.html") }
  }

  /** Save model-written Markdown as a new note version (rendered through the note templates). */
  async saveNoteContent(sessionId: string, content: string, options: { includeAll?: boolean } = {}): Promise<StudyGenerateNoteResult> {
    const mainSessionId = await this.mainOf(sessionId)
    const workspace = await this.rootOf(mainSessionId)
    const settings = await readSettings(workspace)
    const corpus = await this.buildCorpusFor(mainSessionId, { includeAll: options.includeAll ?? false })
    const templates = await loadTemplates(join(workspace, settings.templateDir), true)
    const rendered = renderAgentSource(content, corpus, templates)
    return this.writeVersion(workspace, mainSessionId, corpus, "agent", content, rendered, settings.notesDir)
  }

  /** The full learning corpus for the study_read_tree tool (every node, own Q&A only). */
  async readTreeCorpus(mainSessionId: string): Promise<StudyCorpus> {
    return this.buildCorpusFor(mainSessionId, { includeAll: true })
  }

  // ---- templates ----

  /** List the note template files with their current or built-in source. */
  async listTemplatesFor(sessionId: string): Promise<StudyTemplateFile[]> {
    const workspace = await this.rootOf(await this.mainOf(sessionId))
    const settings = await readSettings(workspace)
    const dir = join(workspace, settings.templateDir)
    const { readFile } = await import("node:fs/promises")
    const files: StudyTemplateFile[] = []
    for (const name of TEMPLATE_FILES) {
      try {
        const content = await readFile(join(dir, name), "utf8")
        files.push({ name, purpose: templatePurpose(name), content, builtin: false })
      } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
        files.push({ name, purpose: templatePurpose(name), content: BUILTIN_TEMPLATES[name], builtin: true })
      }
    }
    return files
  }

  /** Save one template file, rejecting syntax errors for Handlebars templates. */
  async saveTemplateFor(sessionId: string, name: string, content: string): Promise<StudyTemplateFile> {
    if (!(TEMPLATE_FILES as readonly string[]).includes(name)) throw new StudyServiceError(`unknown template "${name}"`, 404)
    if (typeof content !== "string" || content.length > 512 * 1024) throw new StudyServiceError("template content is invalid")
    if (name.endsWith(".hbs")) {
      try { compileTemplate(name, content) } catch (error: unknown) {
        throw new StudyServiceError(error instanceof Error ? error.message : String(error))
      }
    }
    const workspace = await this.rootOf(await this.mainOf(sessionId))
    const settings = await readSettings(workspace)
    const dir = join(workspace, settings.templateDir)
    const { mkdir, writeFile } = await import("node:fs/promises")
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, name), content, "utf8")
    return { name, purpose: templatePurpose(name), content, builtin: false }
  }

  /** Replace one template file with the built-in source. */
  async resetTemplateFor(sessionId: string, name: string): Promise<StudyTemplateFile> {
    if (!(TEMPLATE_FILES as readonly string[]).includes(name)) throw new StudyServiceError(`unknown template "${name}"`, 404)
    return this.saveTemplateFor(sessionId, name, BUILTIN_TEMPLATES[name as keyof typeof BUILTIN_TEMPLATES])
  }
}

/** Human-readable purpose for each template file. */
function templatePurpose(name: string): string {
  switch (name) {
    case "direct.md.hbs": return "直接生成笔记的 Markdown 模板"
    case "direct.html.hbs": return "直接生成笔记的 HTML 模板"
    case "note.md.hbs": return "AI 整理结果 → Markdown 模板"
    case "note.html.hbs": return "AI 整理结果 → HTML 模板"
    case "prompt.md": return "AI 整理提示词模板（含 {{corpus}}）"
    default: return "模板"
  }
}

/** Validate an anchor from the wire. */
function validateAnchor(value: StudyAnchor): void {
  if (value === null || typeof value !== "object") throw new StudyServiceError("anchor is required")
  if (value.kind !== "turn" && value.kind !== "quote") throw new StudyServiceError("invalid anchor kind")
  if (!Number.isInteger(value.turn) || value.turn < 1) throw new StudyServiceError("invalid anchor turn")
  if (!Number.isInteger(value.seq) || value.seq < 0) throw new StudyServiceError("invalid anchor seq")
}
