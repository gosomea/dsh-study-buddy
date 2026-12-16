/** StudyService: session trees, nested side-question nodes, and note generation. */
import { randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { Context } from "@deepseek-ai/cordis"
import type { StudyBuddyConfig } from "../config.ts"
import type {
  CreateNodeRequest, StudyAnchor, StudyCorpus, StudyNode, StudyNodeView,
  StudyTree, StudyTreeView, StudyNoteVersionMeta, StudyGenerateNoteResult,
} from "../contract/types.ts"
import { buildCorpus, deriveStatus, extractQaPairs, extractTurns } from "../core/corpus.ts"
import type { ExtractedTurn } from "../core/corpus.ts"
import { renderAgentSource, renderDirect } from "../core/note.ts"
import { StudyStore } from "../core/store.ts"
import { childrenOf, findNode, preOrder, subtreeIds } from "../core/tree.ts"
import { loadTemplates } from "../core/templates.ts"
import { readSettings, writeSettings } from "../core/settings.ts"
import type { StudySettings } from "../contract/types.ts"
import { forkNestedSideSession, readSessionEvents, readSessionTitle, sessionExists } from "./sessions.ts"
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

  /** Read the full tree with every node's derived view state. */
  async readTreeView(mainSessionId: string): Promise<StudyTreeView> {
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
    let displayTitle = node.title ?? ""
    let lastAnswerExcerpt: string | undefined
    let lagCount: number | undefined
    const exists = isRoot ? true : await sessionExists(this.ctx, node.sessionId)
    if (!exists) {
      status = "missing"
    } else {
      try {
        const events = await readSessionEvents(this.ctx, node.sessionId)
        status = deriveStatus(events)
        const qa = extractQaPairs(events)
        const last = qa.at(-1)
        if (last !== undefined && last.answer !== "") {
          lastAnswerExcerpt = last.answer.split("\n").find(line => line.trim() !== "")?.slice(0, 140)
        }
        if (displayTitle === "") {
          const sessionTitle = await readSessionTitle(this.ctx, node.sessionId)
          displayTitle = sessionTitle !== node.sessionId ? sessionTitle : (qa[0]?.question ?? "").slice(0, 60)
        }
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
    return {
      ...node,
      status,
      displayTitle,
      ...(lastAnswerExcerpt === undefined ? {} : { lastAnswerExcerpt }),
      childCount,
      ...(node.anchor === undefined ? {} : { forkSourceTurn: node.anchor.turn }),
      ...(lagCount === undefined ? {} : { lagCount }),
    }
  }

  /** Create a child node by forking its parent at the anchor. Idempotent by requestKey. */
  async createNode(mainSessionId: string, request: CreateNodeRequest): Promise<StudyNode> {
    return this.serialize(`tree:${mainSessionId}`, async () => {
      const { tree, workspace } = await this.readTree(mainSessionId)
      // Idempotency: the same requestKey returns the already-created node, never a second fork.
      const existing = tree.nodes.find(node => node.requestKey === request.requestKey)
      if (existing !== undefined) return existing
      const parent = findNode(tree, request.parentNodeId)
      if (parent === undefined) throw new StudyServiceError(`parent node "${request.parentNodeId}" not found`, 404)
      validateAnchor(request.anchor)
      const title = request.title?.trim() || request.anchor.quote?.slice(0, 60) || `第 ${request.anchor.turn} 轮的侧问`
      const settings = await readSettings(workspace)
      const child = await forkNestedSideSession(this.ctx, {
        parentSessionId: String(parent.sessionId),
        atSeq: request.anchor.seq,
        title,
        readOnly: settings.readOnlyNodes,
      })
      const now = new Date().toISOString()
      const node: StudyNode = {
        id: `node_${randomUUID()}`,
        sessionId: child.sessionId as StudyNode["sessionId"],
        parentNodeId: parent.id,
        anchor: request.anchor,
        requestKey: request.requestKey,
        ...(request.title === undefined ? {} : { title: request.title }),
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
  async updateNode(mainSessionId: string, nodeId: string, patch: { title?: string; included?: boolean }): Promise<StudyNode> {
    return this.serialize(`tree:${mainSessionId}`, async () => {
      const { tree, workspace } = await this.readTree(mainSessionId)
      const node = findNode(tree, nodeId)
      if (node === undefined) throw new StudyServiceError(`node "${nodeId}" not found`, 404)
      if (patch.title !== undefined) node.title = patch.title
      if (patch.included !== undefined) node.included = node.id === tree.rootNodeId ? true : patch.included
      node.updatedAt = new Date().toISOString()
      tree.updatedAt = node.updatedAt
      await this.store(workspace).saveTree(tree)
      return node
    })
  }

  /** Delete a node and its subtree from the tree; underlying sessions are kept. */
  async deleteNode(mainSessionId: string, nodeId: string): Promise<void> {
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
    return readSettings(await this.rootOf(sessionId))
  }

  /** Merge and persist workspace settings for a session's workspace. */
  async updateSettingsFor(sessionId: string, patch: Partial<StudySettings>): Promise<StudySettings> {
    return writeSettings(await this.rootOf(sessionId), patch)
  }

  /** Extract the main conversation's turns for reference. */
  async readMainline(mainSessionId: string): Promise<{ turns: ExtractedTurn[]; title: string }> {
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const title = await readSessionTitle(this.ctx, mainSessionId)
    return { turns: extractTurns(events), title }
  }

  // ---- corpus & notes ----

  /** Build the note corpus for a main session. Only included, non-draft nodes unless includeAll. */
  async buildCorpusFor(mainSessionId: string, options: { includeAll?: boolean } = {}): Promise<StudyCorpus> {
    const { tree } = await this.readTree(mainSessionId)
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const turns = extractTurns(events)
    const title = await readSessionTitle(this.ctx, mainSessionId)
    const nodes: { nodeId: string; anchor?: StudyAnchor; title: string; included: boolean; depth: number; status: import("../contract/types.ts").StudyNodeStatus; qa: { question: string; answer: string }[] }[] = []
    for (const entry of preOrder(tree)) {
      const node = entry.node
      if (node.id === tree.rootNodeId) continue
      if (options.includeAll !== true && !node.included) continue
      const nodeEvents = await readSessionEvents(this.ctx, node.sessionId)
      const status = deriveStatus(nodeEvents)
      if (options.includeAll !== true && status === "draft") continue
      const qa = extractQaPairs(nodeEvents)
      const sessionTitle = await readSessionTitle(this.ctx, node.sessionId)
      nodes.push({
        nodeId: node.id,
        ...(node.anchor === undefined ? {} : { anchor: node.anchor }),
        title: node.title ?? (sessionTitle !== node.sessionId ? sessionTitle : qa[0]?.question ?? "侧问"),
        included: node.included,
        depth: entry.depth,
        status,
        qa,
      })
    }
    return buildCorpus({ topic: title, mainSessionId, mainTitle: title, turns, nodes })
  }

  /** Generate a new note version directly from templates (no model). */
  async generateDirect(mainSessionId: string, options: { includeAll?: boolean } = {}): Promise<StudyGenerateNoteResult> {
    const workspace = await this.rootOf(mainSessionId)
    const settings = await readSettings(workspace)
    const mergedOptions = { includeAll: options.includeAll ?? settings.defaultIncludeAll }
    const corpus = await this.buildCorpusFor(mainSessionId, mergedOptions)
    const templates = await loadTemplates(join(workspace, settings.templateDir), true)
    const rendered = renderDirect(corpus, templates)
    return this.writeVersion(workspace, mainSessionId, corpus, "direct", "", rendered, settings.notesDir)
  }

  /** Run the optional agent pass and render the result into a new note version. */
  async generateAgent(mainSessionId: string, options: { includeAll?: boolean } = {}): Promise<StudyGenerateNoteResult & { warnings: string[] }> {
    const workspace = await this.rootOf(mainSessionId)
    const settings = await readSettings(workspace)
    const mergedOptions = { includeAll: options.includeAll ?? settings.defaultIncludeAll }
    const corpus = await this.buildCorpusFor(mainSessionId, mergedOptions)
    const templates = await loadTemplates(join(workspace, settings.templateDir), true)
    const result = await generateAgentSource(this.ctx, corpus, templates["prompt.md"])
    const rendered = renderAgentSource(result.source, corpus, templates)
    const written = await this.writeVersion(workspace, mainSessionId, corpus, "agent", result.source, rendered, settings.notesDir)
    return { ...written, warnings: result.warnings }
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
    }
  }

  /** List note versions for a main session (newest first). */
  async listNoteVersions(mainSessionId: string): Promise<StudyNoteVersionMeta[]> {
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
  async readNoteVersion(mainSessionId: string, versionId: string): Promise<{ meta: unknown; markdown: string; html: string; notePath: string; htmlPath: string }> {
    const workspace = await this.rootOf(mainSessionId)
    const { readFile } = await import("node:fs/promises")
    const dir = join(workspace, this.config.notesDir, mainSessionId, versionId)
    const meta = JSON.parse(await readFile(join(dir, "meta.json"), "utf8")) as unknown
    const markdown = await readFile(join(dir, "note.md"), "utf8").catch(() => "")
    const html = await readFile(join(dir, "note.html"), "utf8").catch(() => "")
    return { meta, markdown, html, notePath: join(dir, "note.md"), htmlPath: join(dir, "note.html") }
  }
}

/** Validate an anchor from the wire. */
function validateAnchor(value: StudyAnchor): void {
  if (value === null || typeof value !== "object") throw new StudyServiceError("anchor is required")
  if (value.kind !== "turn" && value.kind !== "quote") throw new StudyServiceError("invalid anchor kind")
  if (!Number.isInteger(value.turn) || value.turn < 1) throw new StudyServiceError("invalid anchor turn")
  if (!Number.isInteger(value.seq) || value.seq < 0) throw new StudyServiceError("invalid anchor seq")
}
