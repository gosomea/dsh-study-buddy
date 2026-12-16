/** StudyService: projects, learning maps, side-question cards, note generation. */
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { StudyBuddyConfig } from '../config.ts'
import type {
  CreateProjectRequest, StudyCard, StudyCardThread, StudyCorpus, StudyMainline, StudyMap, StudyMapDetail, StudyProject, StudyTreeDirectory,
} from '../contract/types.ts'
import { buildCorpus, extractQaPairs, extractTurns, ownEvents } from '../core/corpus.ts'
import { renderAgentSource, renderDirect } from '../core/note.ts'
import { StudyStore } from '../core/store.ts'
import { loadTemplates, TEMPLATE_FILES, type TemplateFile } from '../core/templates.ts'
import { readTree, workspaceRelative } from '../core/tree.ts'
import { createSideThread, promptSession, readSessionEvents, readSessionTitle } from './sessions.ts'
import { generateAgentSource } from './agent.ts'

export class StudyServiceError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = 'StudyServiceError'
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

  /** Workspace root for a main session. */
  private async rootOf(sessionId: string): Promise<string> {
    const root = await this.resolveWorkspace(sessionId)
    if (root === undefined) throw new StudyServiceError('workspace not found for session', 404)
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

  /** Serialize writes to one key so concurrent HTTP requests cannot interleave. */
  private serialize<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.writeQueues.get(key) ?? Promise.resolve()
    const next = previous.then(task, task)
    this.writeQueues.set(key, next.catch(() => undefined))
    return next
  }

  // ---- projects ----

  /**
   * List workspace projects.
   * @param workspace - Absolute workspace root.
   */
  async listProjects(workspace: string): Promise<StudyProject[]> {
    return this.store(workspace).listProjects()
  }

  /**
   * Create a study project.
   * @param workspace - Absolute workspace root.
   * @param request - Project fields.
   */
  async createProject(workspace: string, request: CreateProjectRequest): Promise<StudyProject> {
    const name = request.name.trim()
    if (name === '') throw new StudyServiceError('project name is required')
    const ownerDir = normalizeDir(workspace, request.ownerDir)
    const sourceDirs = request.sourceDirs.map(dir => normalizeDir(workspace, dir))
    return this.serialize(`projects:${workspace}`, async () => {
      const projects = await this.store(workspace).listProjects()
      const now = new Date().toISOString()
      const project: StudyProject = {
        id: `proj_${randomUUID()}`,
        name,
        ...(request.description === undefined || request.description.trim() === '' ? {} : { description: request.description.trim() }),
        ownerDir,
        sourceDirs,
        ...(request.templateSet === undefined ? {} : { templateSet: request.templateSet }),
        createdAt: now,
        updatedAt: now,
      }
      projects.push(project)
      await this.store(workspace).saveProjects(projects)
      return project
    })
  }

  /**
   * Update a project's mutable fields.
   * @param workspace - Absolute workspace root.
   * @param id - Project id.
   * @param patch - Partial fields.
   */
  async updateProject(workspace: string, id: string, patch: Partial<Pick<StudyProject, 'name' | 'description' | 'ownerDir' | 'sourceDirs' | 'archived' | 'mainSessionId'>>): Promise<StudyProject> {
    return this.serialize(`projects:${workspace}`, async () => {
      const projects = await this.store(workspace).listProjects()
      const project = projects.find(item => item.id === id)
      if (project === undefined) throw new StudyServiceError(`project "${id}" not found`, 404)
      if (patch.name !== undefined) {
        if (patch.name.trim() === '') throw new StudyServiceError('project name is required')
        project.name = patch.name.trim()
      }
      if (patch.description !== undefined) project.description = patch.description
      if (patch.ownerDir !== undefined) project.ownerDir = normalizeDir(workspace, patch.ownerDir)
      if (patch.sourceDirs !== undefined) project.sourceDirs = patch.sourceDirs.map(dir => normalizeDir(workspace, dir))
      if (patch.archived !== undefined) project.archived = patch.archived
      if (patch.mainSessionId !== undefined) project.mainSessionId = patch.mainSessionId
      project.updatedAt = new Date().toISOString()
      await this.store(workspace).saveProjects(projects)
      return project
    })
  }

  /**
   * Bind a project's main session and point the session's map at the project.
   * @param workspace - Absolute workspace root.
   * @param id - Project id.
   * @param sessionId - Main conversation id.
   */
  async bindProjectSession(workspace: string, id: string, sessionId: string): Promise<StudyProject> {
    const project = await this.updateProject(workspace, id, { mainSessionId: sessionId as NonNullable<StudyProject['mainSessionId']> })
    const map = await this.readMap(sessionId)
    map.projectId = id
    map.updatedAt = new Date().toISOString()
    await this.store(workspace).saveMap(map)
    return project
  }

  /**
   * Delete (unbind) a project; sessions and note files stay.
   * @param workspace - Absolute workspace root.
   * @param id - Project id.
   */
  async deleteProject(workspace: string, id: string): Promise<void> {
    await this.serialize(`projects:${workspace}`, async () => {
      const projects = await this.store(workspace).listProjects()
      const next = projects.filter(item => item.id !== id)
      if (next.length === projects.length) throw new StudyServiceError(`project "${id}" not found`, 404)
      await this.store(workspace).saveProjects(next)
    })
  }

  // ---- directory tree ----

  /**
   * Read the workspace directory tree with project nodes attached.
   * @param workspace - Absolute workspace root.
   * @param depth - Directory recursion depth.
   */
  async readTree(workspace: string, depth = 3): Promise<StudyTreeDirectory> {
    const projects = await this.store(workspace).listProjects()
    return readTree(workspace, '', projects, depth)
  }

  // ---- learning map & cards ----

  /**
   * Read a main session's learning map.
   * @param mainSessionId - Main conversation id.
   */
  async readMap(mainSessionId: string): Promise<StudyMap> {
    const workspace = await this.rootOf(mainSessionId)
    return await this.store(workspace).readMap(mainSessionId) ?? {
      version: 1,
      mainSessionId: mainSessionId as StudyMap['mainSessionId'],
      cards: [],
      updatedAt: new Date().toISOString(),
    }
  }

  /**
   * Create a draft card on a main session's map.
   * @param mainSessionId - Main conversation id.
   * @param input - Anchor, question, and context mode.
   */
  async createCard(mainSessionId: string, input: {
    title?: string
    anchor: StudyCard['anchor']
    contextMode?: StudyCard['contextMode']
    included?: boolean
    parentCardId?: string
  }): Promise<StudyCard> {
    const workspace = await this.rootOf(mainSessionId)
    return this.serialize(`map:${mainSessionId}`, async () => {
      const map = await this.readMap(mainSessionId)
      const now = new Date().toISOString()
      const card: StudyCard = {
        id: `card_${randomUUID()}`,
        anchor: input.anchor,
        contextMode: input.contextMode ?? this.config.defaultContextMode,
        ...(input.title === undefined || input.title.trim() === '' ? {} : { title: input.title.trim() }),
        included: input.included ?? true,
        status: 'draft',
        ...(input.parentCardId === undefined ? {} : { parentCardId: input.parentCardId }),
        createdAt: now,
        updatedAt: now,
      }
      map.cards.push(card)
      map.updatedAt = now
      await this.store(workspace).saveMap(map)
      return card
    })
  }

  /**
   * Update a card's mutable fields.
   * @param mainSessionId - Main conversation id.
   * @param cardId - Card id.
   * @param patch - Partial fields.
   */
  async updateCard(mainSessionId: string, cardId: string, patch: Partial<Pick<StudyCard, 'title' | 'included' | 'tags' | 'status' | 'error' | 'threadSessionId' | 'contextMode' | 'anchor'>>): Promise<StudyCard> {
    const workspace = await this.rootOf(mainSessionId)
    return this.serialize(`map:${mainSessionId}`, async () => {
      const map = await this.readMap(mainSessionId)
      const card = map.cards.find(item => item.id === cardId)
      if (card === undefined) throw new StudyServiceError(`card "${cardId}" not found`, 404)
      Object.assign(card, patch)
      card.updatedAt = new Date().toISOString()
      map.updatedAt = card.updatedAt
      await this.store(workspace).saveMap(map)
      return card
    })
  }

  /**
   * Delete a card record (the thread session is not deleted).
   * @param mainSessionId - Main conversation id.
   * @param cardId - Card id.
   */
  async deleteCard(mainSessionId: string, cardId: string): Promise<void> {
    const workspace = await this.rootOf(mainSessionId)
    await this.serialize(`map:${mainSessionId}`, async () => {
      const map = await this.readMap(mainSessionId)
      const next = map.cards.filter(item => item.id !== cardId)
      if (next.length === map.cards.length) throw new StudyServiceError(`card "${cardId}" not found`, 404)
      map.cards = next
      map.updatedAt = new Date().toISOString()
      await this.store(workspace).saveMap(map)
    })
  }

  /**
   * Send the first question of a draft card, creating its thread and updating status.
   * @param mainSessionId - Main conversation id.
   * @param cardId - Card id.
   * @param question - First question.
   */
  async askCard(mainSessionId: string, cardId: string, question: string): Promise<StudyCard> {
    if (question.trim() === '') throw new StudyServiceError('question is required')
    const workspace = await this.rootOf(mainSessionId)
    const card = (await this.readMap(mainSessionId)).cards.find(item => item.id === cardId)
    if (card === undefined) throw new StudyServiceError(`card "${cardId}" not found`, 404)
    if (card.threadSessionId !== undefined) throw new StudyServiceError('card already has a thread')
    await this.updateCard(mainSessionId, cardId, { title: question.trim().slice(0, 80), included: card.included })
    try {
      let contextText: string | undefined
      // A child card anchored in another card's thread cannot fork that thread: DSH refuses
      // side-origin fork sources, so child cards always run as reference threads.
      const mode: StudyCard['contextMode'] = card.anchor.kind === 'card-message' ? 'reference' : card.contextMode
      let atSeq: number | undefined
      if (mode === 'fork') {
        atSeq = await this.anchorBoundarySeq(mainSessionId, card.anchor)
      } else {
        contextText = await this.contextPack(mainSessionId, card.anchor, question)
      }
      const thread = await createSideThread(this.ctx, {
        mainSessionId,
        ...(atSeq === undefined ? {} : { atSeq }),
        mode,
        cwd: workspace,
        question,
        ...(contextText === undefined ? {} : { contextText }),
      })
      return await this.updateCard(mainSessionId, cardId, thread.sessionId === undefined ? { status: 'running' } : { threadSessionId: thread.sessionId as NonNullable<StudyCard['threadSessionId']>, status: 'running' })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      await this.updateCard(mainSessionId, cardId, { status: 'failed', error: message })
      throw new StudyServiceError(message, 500)
    }
  }

  /**
   * Send a follow-up question in an existing card thread.
   * @param mainSessionId - Main conversation id.
   * @param cardId - Card id.
   * @param question - Follow-up text.
   */
  async followUp(mainSessionId: string, cardId: string, question: string): Promise<void> {
    if (question.trim() === '') throw new StudyServiceError('question is required')
    const card = (await this.readMap(mainSessionId)).cards.find(item => item.id === cardId)
    if (card?.threadSessionId === undefined) throw new StudyServiceError('card has no thread', 404)
    await promptSession(this.ctx, card.threadSessionId, question)
    await this.updateCard(mainSessionId, cardId, { status: 'running' })
  }

  /** Last event seq of the anchor turn, used as the fork cut. */
  private async anchorBoundarySeq(mainSessionId: string, anchor: StudyCard['anchor']): Promise<number> {
    const events = await readSessionEvents(this.ctx, mainSessionId)
    let boundary = anchor.seq
    let inTurn = false
    let turnNumber: number | undefined
    for (const event of events) {
      if (event.type === 'turn/start') {
        const turn = (event.data as { turn?: number }).turn
        if (inTurn && turnNumber === anchor.turn && event.seq - 1 >= boundary) boundary = event.seq - 1
        turnNumber = turn
        inTurn = true
      }
      if (inTurn && turnNumber === anchor.turn) boundary = event.seq
      if (inTurn && event.type === 'turn/end') inTurn = false
    }
    return boundary
  }

  /** Build a compact context pack for summary/reference threads. */
  private async contextPack(mainSessionId: string, anchor: StudyCard['anchor'], question: string): Promise<string> {
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const turns = extractTurns(events)
    const lines = ['本专题目录：']
    for (const turn of turns) {
      const summary = turn.answer.split('\n').find(line => line.trim() !== '')?.slice(0, 60) ?? ''
      lines.push(`第 ${turn.turn} 轮：${turn.question.slice(0, 60)} → ${summary}`)
    }
    const anchored = turns.find(turn => turn.turn === anchor.turn)
    lines.push('', `锚定轮（第 ${anchor.turn} 轮）全文：`, `Q：${anchored?.question ?? ''}`, `A：${anchored?.answer ?? ''}`)
    if (anchor.quote !== undefined) lines.push('', `引用句：${anchor.quote}`)
    if (anchor.parentCardId !== undefined) {
      const parent = (await this.readMap(mainSessionId)).cards.find(item => item.id === anchor.parentCardId)
      if (parent?.threadSessionId !== undefined) {
        const parentQa = extractQaPairs(await readSessionEvents(this.ctx, parent.threadSessionId))
        lines.push('', '父卡片追问记录：')
        for (const pair of parentQa) lines.push(`Q：${pair.question}`, `A：${pair.answer}`)
      }
    }
    lines.push('', `本次侧问：${question}`)
    return lines.join('\n')
  }

  // ---- corpus & notes ----

  /**
   * Build the note corpus for a main session. Only included cards are kept unless requested.
   * @param mainSessionId - Main conversation id.
   * @param options - Inclusion filter.
   */
  async buildCorpusFor(mainSessionId: string, options: { includeAll?: boolean } = {}): Promise<StudyCorpus> {
    const workspace = await this.rootOf(mainSessionId)
    const map = await this.readMap(mainSessionId)
    const projects = await this.store(workspace).listProjects()
    const project = map.projectId === undefined ? undefined : projects.find(item => item.id === map.projectId)
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const turns = extractTurns(events)
    const title = await readSessionTitle(this.ctx, mainSessionId)
    const selected = map.cards.filter(card => {
      if (options.includeAll === true) return true
      return card.included && card.status !== 'draft' && card.threadSessionId !== undefined
    })
    const cards: { card: StudyCard; qa: { question: string; answer: string }[] }[] = []
    for (const card of selected) {
      if (card.threadSessionId === undefined) continue
      const threadEvents = await readSessionEvents(this.ctx, card.threadSessionId)
      cards.push({ card, qa: extractQaPairs(threadEvents) })
    }
    return buildCorpus({
      ...(project === undefined ? {} : { project: { id: project.id, name: project.name, ...(project.description === undefined ? {} : { description: project.description }) } }),
      topic: project?.name ?? title,
      mainSessionId,
      mainTitle: title,
      turns,
      cards,
    })
  }


  /**
   * Read a card thread's Q/A pairs and status for display.
   * @param mainSessionId - Main conversation id.
   * @param cardId - Card id.
   */
  async readCardThread(mainSessionId: string, cardId: string): Promise<StudyCardThread> {
    const card = (await this.readMap(mainSessionId)).cards.find(item => item.id === cardId)
    if (card === undefined) throw new StudyServiceError(`card "${cardId}" not found`, 404)
    if (card.threadSessionId === undefined) return { qa: [], title: card.title ?? '', status: card.status }
    let exists = true
    try { await readSessionEvents(this.ctx, card.threadSessionId) } catch { exists = false }
    if (!exists) {
      await this.updateCard(mainSessionId, cardId, { status: 'missing', error: 'thread session not found' })
      return { qa: [], title: card.title ?? '', status: 'missing' }
    }
    const events = await readSessionEvents(this.ctx, card.threadSessionId)
    const qa = extractQaPairs(events)
    const status = await this.threadStatus(card.threadSessionId, events)
    if (status !== card.status) await this.updateCard(mainSessionId, cardId, status === 'failed' ? { status, error: 'thread turn ended with an error' } : { status })
    return { qa, title: (await readSessionTitle(this.ctx, card.threadSessionId)) || (card.title ?? ''), threadSessionId: card.threadSessionId, status }
  }

  /**
   * Read a learning map together with the readable state of every card thread.
   * Thread-derived statuses are persisted before the returned map is re-read.
   * @param mainSessionId - Main conversation id.
   */
  async readMapDetail(mainSessionId: string): Promise<StudyMapDetail> {
    const initial = await this.readMap(mainSessionId)
    const threads: Record<string, StudyCardThread> = {}
    await Promise.all(initial.cards.map(async (card) => {
      if (card.threadSessionId === undefined) {
        threads[card.id] = { qa: [], title: card.title ?? '', status: card.status }
        return
      }
      try {
        threads[card.id] = await this.readCardThread(mainSessionId, card.id)
      } catch {
        threads[card.id] = { qa: [], title: card.title ?? '', status: 'missing' }
      }
    }))
    const map = await this.readMap(mainSessionId)
    for (const card of map.cards) {
      const thread = threads[card.id]
      if (thread !== undefined && thread.status !== card.status) threads[card.id] = { ...thread, status: card.status }
    }
    return { map, threads }
  }

  /** Derive a card's status from its thread's last question and turn ending. */
  private async threadStatus(threadSessionId: string, events: readonly { seq: number; type: string; data: unknown }[]): Promise<StudyCard['status']> {
    let lastHuman = -1
    let lastAssistant = -1
    let lastEnd: { seq: number; kind: string | undefined } | undefined
    for (const event of ownEvents(events)) {
      if (event.type === 'user/message' && (event.data as { source?: { kind?: string } }).source?.kind === 'user') lastHuman = event.seq
      else if (event.type === 'assistant/message') lastAssistant = event.seq
      else if (event.type === 'turn/end') lastEnd = { seq: event.seq, kind: (event.data as { reason?: { kind?: string } }).reason?.kind }
    }
    void threadSessionId
    if (lastHuman === -1) return 'draft'
    if (lastAssistant > lastHuman) {
      const kind = lastEnd?.kind
      if (kind === 'error') return 'failed'
      if (kind === 'aborted') return 'stopped'
      return 'done'
    }
    return 'running'
  }

  /**
   * Extract mainline turns for the left-hand read-only list.
   * @param mainSessionId - Main conversation id.
   * @returns Turn summaries in order (question preview + final answer).
   */
  async readMainline(mainSessionId: string): Promise<StudyMainline> {
    const workspace = await this.rootOf(mainSessionId)
    let map = await this.store(workspace).readMap(mainSessionId)
    const events = await readSessionEvents(this.ctx, mainSessionId)
    const turns = extractTurns(events)
    const title = await readSessionTitle(this.ctx, mainSessionId)
    // A session that already belongs to a project gets bound on first read.
    if (map === undefined || map.projectId === undefined) {
      const project = (await this.store(workspace).listProjects()).find(item => item.mainSessionId === mainSessionId)
      if (project !== undefined) {
        const now = new Date().toISOString()
        map = map ?? { version: 1, mainSessionId: mainSessionId as StudyMap['mainSessionId'], cards: [], updatedAt: now }
        map.projectId = project.id
        map.updatedAt = now
        await this.store(workspace).saveMap(map)
      }
    }
    const project = map?.projectId === undefined
      ? undefined
      : (await this.store(workspace).listProjects()).find(item => item.id === map?.projectId)
    return { turns, title, ...(project === undefined ? {} : { projectId: project.id, projectName: project.name }) }
  }

  /**
   * List projects of one workspace (for the companion's project picker).
   * @param workspace - Absolute workspace root.
   */
  /**
   * Generate a new note version directly from templates (no model).
   * @param mainSessionId - Main conversation id.
   * @param options - Optional subset or manual corpus.
   */
  async generateDirect(mainSessionId: string, options: { includeAll?: boolean; corpus?: StudyCorpus } = {}): Promise<{ versionId: string; meta: unknown }> {
    const workspace = await this.rootOf(mainSessionId)
    const corpus = options.corpus ?? await this.buildCorpusFor(mainSessionId, { ...(options.includeAll === undefined ? {} : { includeAll: options.includeAll }) })
    const templates = await loadTemplates(join(workspace, this.config.templateDir), true)
    const rendered = renderDirect(corpus, templates)
    return await this.writeVersion(workspace, mainSessionId, corpus, 'direct', '', rendered)
  }

  /**
   * Run the optional agent pass and render the result into a new note version.
   * @param mainSessionId - Main conversation id.
   * @param options - Inclusion filter and cancellation.
   */
  async generateAgent(mainSessionId: string, options: { includeAll?: boolean } = {}): Promise<{ versionId: string; meta: unknown; warnings: string[] }> {
    const workspace = await this.rootOf(mainSessionId)
    const corpus = await this.buildCorpusFor(mainSessionId, { ...(options.includeAll === undefined ? {} : { includeAll: options.includeAll }) })
    const templates = await loadTemplates(join(workspace, this.config.templateDir), true)
    const result = await generateAgentSource(this.ctx, corpus, templates['prompt.md'])
    const rendered = renderAgentSource(result.source, corpus, templates)
    const { versionId, meta } = await this.writeVersion(workspace, mainSessionId, corpus, 'agent', result.source, rendered)
    return { versionId, meta: { ...(typeof meta === 'object' && meta !== null ? meta : {}), model: result.model, warnings: result.warnings }, warnings: result.warnings }
  }

  /**
   * Render an agent-written lecture source into a new note version.
   * @param mainSessionId - Main conversation id.
   * @param source - Markdown source with anchor markers.
   * @param options - Optional corpus override.
   */
  async renderAgentNote(mainSessionId: string, source: string, options: { corpus?: StudyCorpus } = {}): Promise<{ versionId: string; meta: unknown }> {
    const workspace = await this.rootOf(mainSessionId)
    const corpus = options.corpus ?? await this.buildCorpusFor(mainSessionId, { includeAll: false })
    const templates = await loadTemplates(join(workspace, this.config.templateDir), true)
    const rendered = renderAgentSource(source, corpus, templates)
    return await this.writeVersion(workspace, mainSessionId, corpus, 'agent', source, rendered)
  }

  /** Persist corpus, metadata, and rendered files into a version directory. */
  private async writeVersion(
    workspace: string,
    mainSessionId: string,
    corpus: StudyCorpus,
    mode: 'direct' | 'agent',
    source: string,
    rendered: { markdown: string; html: string; templateHash: string },
  ): Promise<{ versionId: string; meta: unknown }> {
    const versionId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 6)}`
    const dir = join(workspace, this.config.notesDir, mainSessionId, versionId)
    await mkdir(dir, { recursive: true })
    const meta = {
      id: versionId,
      mainSessionId,
      mode,
      templateSet: this.config.templateDir,
      templateHash: rendered.templateHash,
      createdAt: new Date().toISOString(),
      includedCards: corpus.cards.filter(card => card.included).map(card => card.cardId),
      stats: corpus.stats,
    }
    await writeFile(join(dir, 'corpus.json'), JSON.stringify(corpus, null, 2) + '\n', 'utf8')
    await writeFile(join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8')
    if (mode === 'agent') await writeFile(join(dir, 'source.md'), source, 'utf8')
    await writeFile(join(dir, 'note.md'), rendered.markdown, 'utf8')
    await writeFile(join(dir, 'note.html'), rendered.html, 'utf8')
    return { versionId, meta }
  }

  /**
   * List note versions for a main session (newest first).
   * @param mainSessionId - Main conversation id.
   */
  async listNoteVersions(mainSessionId: string): Promise<unknown[]> {
    const workspace = await this.rootOf(mainSessionId)
    const { readdir, readFile } = await import('node:fs/promises')
    const base = join(workspace, this.config.notesDir, mainSessionId)
    try {
      const entries = await readdir(base, { withFileTypes: true })
      const versions = []
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        try {
          versions.push(JSON.parse(await readFile(join(base, entry.name, 'meta.json'), 'utf8')) as unknown)
        } catch { /* incomplete version directory ignored */ }
      }
      return versions.sort((a, b) => String((b as { createdAt?: string }).createdAt).localeCompare(String((a as { createdAt?: string }).createdAt)))
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }

  /**
   * Read one note version's files.
   * @param mainSessionId - Main conversation id.
   * @param versionId - Version directory name.
   */
  async readNoteVersion(mainSessionId: string, versionId: string): Promise<{ meta: unknown; markdown: string; html: string }> {
    const workspace = await this.rootOf(mainSessionId)
    const { readFile } = await import('node:fs/promises')
    const dir = join(workspace, this.config.notesDir, mainSessionId, versionId)
    const meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8')) as unknown
    const markdown = await readFile(join(dir, 'note.md'), 'utf8').catch(() => '')
    const html = await readFile(join(dir, 'note.html'), 'utf8').catch(() => '')
    return { meta, markdown, html }
  }
}

/** Normalize a workspace-relative directory string to POSIX separators; reject escapes. */
function normalizeDir(workspace: string, dir: string): string {
  const cleaned = dir.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  if (cleaned === '') return ''
  if (cleaned.split('/').some(part => part === '..' || part === '.')) throw new StudyServiceError(`invalid directory "${dir}"`)
  const relative = workspaceRelative(workspace, join(workspace, cleaned))
  if (relative === undefined) throw new StudyServiceError(`directory "${dir}" escapes the workspace`)
  return relative
}

/** Export template file list for tests. */
export { TEMPLATE_FILES }
export type { TemplateFile }