/** Pure node-title rules: legacy synthetic detection, own session title, generation normalization, display priority. */
import type { StudyAnchor, StudyNode } from "../contract/types.ts"
import type { CorpusEvent } from "./corpus.ts"

const ROUND_TITLE = /^第 \d+ 轮的侧问$/
const MAX_FALLBACK_QUESTION = 60
const MAX_GENERATED_TITLE = 24

/** Whether a stored title was synthesized by an old plugin version rather than chosen by the user. */
export function isSyntheticNodeTitle(title: string, anchor?: StudyAnchor): boolean {
  const value = title.trim()
  if (value === '') return false
  if (ROUND_TITLE.test(value)) return true
  if (anchor?.quote !== undefined && anchor.quote.trim() !== '' && anchor.quote.slice(0, 60).trim().startsWith(value)) return true
  return false
}

/**
 * Read the latest own session title from a session log, skipping the fork-inherited prefix,
 * legacy synthetic titles, and fallback titles derived from inherited messages.
 * @param events - complete logical session events.
 * @param anchor - node anchor used to reject legacy quote-fragment titles.
 * @returns the own display title, or undefined when the node has none yet.
 */
export function ownSessionTitle(events: readonly CorpusEvent[], anchor?: StudyAnchor): string | undefined {
  let cut = -1
  for (let index = 0; index < events.length; index++) {
    const event = events[index]
    if (event?.type === 'session/end-seed' && (event.data as { inherited?: boolean } | undefined)?.inherited === true) cut = index
  }
  const cutSeq = cut >= 0 ? (events[cut]?.seq ?? -1) : -1
  let title: string | undefined
  for (let index = cut + 1; index < events.length; index++) {
    const event = events[index]
    if (event?.type !== 'session/title') continue
    const data = (event.data ?? {}) as { title?: unknown; messageSeqs?: unknown; source?: { kind?: unknown } }
    if (typeof data.title !== 'string') continue
    const value = data.title.trim()
    if (value === '' || isSyntheticNodeTitle(value, anchor)) continue
    if (data.source?.kind === 'fallback' && Array.isArray(data.messageSeqs) && data.messageSeqs.length > 0
      && data.messageSeqs.every(seq => typeof seq === 'number' && seq <= cutSeq)) continue
    title = value
  }
  return title
}

/** Normalize a model-written title to one short terminal-safe line. */
export function normalizeGeneratedTitle(input: string): string {
  return Array.from(
    input
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .replace(/^\s*标题\s*[:：]\s*/u, '')
      .replace(/^[\s"'“”‘’`]+|[\s"'“”‘’`]+$/g, '')
      .replace(/[。.!！?？;；,，]+$/u, '')
      .replace(/\s+/g, ' ')
      .trim(),
  ).slice(0, MAX_GENERATED_TITLE).join('').trim()
}

/** Resolve the displayed title: manual/organize title > own session title > own first question > fallback. */
export function resolveNodeTitle(input: {
  node: Pick<StudyNode, 'title' | 'anchor' | 'kind'>
  events: readonly CorpusEvent[]
  /** First own human question with study-reference tags already removed. */
  firstQuestion?: string | undefined
  isRoot: boolean
}): string {
  const raw = input.node.title?.trim() ?? ''
  if (input.node.kind === 'organize') return raw !== '' ? raw : 'AI 整理笔记'
  if (raw !== '' && !isSyntheticNodeTitle(raw, input.node.anchor)) return raw
  const own = ownSessionTitle(input.events, input.node.anchor)
  if (own !== undefined) return own
  const question = input.firstQuestion?.trim() ?? ''
  if (question !== '') return question.slice(0, MAX_FALLBACK_QUESTION)
  // Keep a legacy title (e.g. an old quote fragment) as the last resort before a generic label.
  if (raw !== '') return raw
  return input.isRoot ? '主会话' : '侧问'
}

/** Whether a node should receive a generated title now (not root/organize, no real title, has a question). */
export function needsGeneratedTitle(input: {
  node: Pick<StudyNode, 'title' | 'anchor' | 'kind'>
  events: readonly CorpusEvent[]
  firstQuestion?: string | undefined
  isRoot: boolean
}): boolean {
  if (input.isRoot || input.node.kind === 'organize') return false
  const raw = input.node.title?.trim() ?? ''
  if (raw !== '' && !isSyntheticNodeTitle(raw, input.node.anchor)) return false
  if (ownSessionTitle(input.events, input.node.anchor) !== undefined) return false
  return (input.firstQuestion?.trim() ?? '') !== ''
}
