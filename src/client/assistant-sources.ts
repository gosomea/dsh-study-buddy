/** Assistant-source registry: maps a rendered assistant row to its durable messageId/seq, like sidecar's controller.sourceForRow. */

export interface AssistantSource {
  messageId: string
  sourceSeq: number
  text: string
}

export interface AssistantRowSource {
  sessionId: string
  candidate: AssistantSource
  /** Resolve the durable source of one rendered row through this component's Chat snapshot. */
  resolveRow: (row: HTMLElement) => AssistantSource | undefined
}

/** Mutable registry shared by assistant-actions registration and the selection overlay. */
export interface AssistantSourceRegistry {
  add(entry: AssistantRowSource): () => void
  /** Resolve the durable source of a row rendered by the main chat (never the embedded study chat). */
  resolve(row: HTMLElement): { sessionId: string; source: AssistantSource } | undefined
}

/** Create the assistant-source registry. */
export function createAssistantSourceRegistry(): AssistantSourceRegistry {
  const entries = new Map<string, Set<AssistantRowSource>>()
  return {
    add(entry) {
      const set = entries.get(entry.sessionId) ?? new Set<AssistantRowSource>()
      set.add(entry)
      entries.set(entry.sessionId, set)
      return () => {
        set.delete(entry)
        if (set.size === 0) entries.delete(entry.sessionId)
      }
    },
    resolve(row) {
      const surface = row.closest<HTMLElement>("[data-conversation-session]")
      const sessionId = surface?.dataset.conversationSession
      if (sessionId === undefined) return undefined
      for (const entry of entries.get(sessionId) ?? []) {
        const source = entry.resolveRow(row)
        if (source !== undefined) return { sessionId, source }
      }
      return undefined
    },
  }
}

/** Build a resolveRow callback from a Chat snapshot and the row's data-chat-node-key/flow-key. */
export function resolverFromSnapshot(snapshot: unknown): (row: HTMLElement) => AssistantSource | undefined {
  const nodes = (snapshot as { nodes?: { get?: (key: string) => unknown } } | null | undefined)?.nodes
  const get = nodes?.get
  if (get === undefined) return () => undefined
  return (row) => {
    const key = row.dataset.chatFlowKey ?? row.dataset.chatNodeKey
    if (key === undefined) return undefined
    const node = get.call(nodes, key) as { data?: { finalNode?: { messageId?: string; seq?: number; blocks?: readonly { kind?: string; text?: string }[] } } } | undefined
    const final = node?.data?.finalNode
    if (final?.messageId === undefined || typeof final.seq !== "number") return undefined
    return {
      messageId: final.messageId,
      sourceSeq: final.seq,
      text: (final.blocks ?? []).filter(block => block.kind === "text").map(block => block.text ?? "").join("\n"),
    }
  }
}

/** Resolve the durable source of an assistant message in a snapshot (for the assistant action). */
export function findAssistantSource(snapshot: unknown, messageId: string): AssistantSource | undefined {
  const nodes = (snapshot as { nodes?: { values?: () => Iterable<unknown> } } | null | undefined)?.nodes
  if (nodes?.values === undefined) return undefined
  for (const node of nodes.values()) {
    const data = (node as { data?: { finalNode?: { messageId?: string; seq?: number; blocks?: readonly { kind?: string; text?: string }[] } } }).data
    const final = data?.finalNode
    if (final?.messageId !== messageId || typeof final.seq !== "number") continue
    return {
      messageId,
      sourceSeq: final.seq,
      text: (final.blocks ?? []).filter(block => block.kind === "text").map(block => block.text ?? "").join("\n"),
    }
  }
  return undefined
}

/** Whether a rendered row belongs to an assistant message (not the embedded study chat). */
export function assistantSelectionRow(selection: Selection): HTMLElement | undefined {
  if (selection.rangeCount === 0 || selection.isCollapsed) return undefined
  const range = selection.getRangeAt(0)
  const start = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer as Element : range.startContainer.parentElement
  const end = range.endContainer.nodeType === Node.ELEMENT_NODE ? range.endContainer as Element : range.endContainer.parentElement
  const row = start?.closest<HTMLElement>('[data-chat-flow-kind="assistant"], [data-chat-flow-kind="assistant-step"]')
  if (row === null || row === undefined || !row.contains(end)) return undefined
  if (row.closest("[data-study-embedded]") !== null) return undefined
  return row
}