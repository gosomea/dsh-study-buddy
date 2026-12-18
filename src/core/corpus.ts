/** Pure extraction of learning material from DSH session events. */
import type { StudyNodeCorpus, StudyCorpus, StudyTurn, StudyAnchor, StudyNodeStatus } from "../contract/types.ts"
import { studyReferenceQuestion } from "./references.ts"

/** Minimal event view used by the extraction; matches DSH session event envelopes. */
export interface CorpusEvent {
  seq: number
  type: string
  data: unknown
}

interface TextBlock { type?: string; text?: string }

/** Plain text of one message event's content (ignores non-text blocks). */
export function messageTextOf(event: CorpusEvent): string {
  return textOf(messageContent(event))
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) return ""
  const parts: string[] = []
  for (const block of content as TextBlock[]) {
    if (block !== null && typeof block === "object" && block.type === "text" && typeof block.text === "string") {
      parts.push(block.text)
    }
  }
  return parts.join("").trim()
}

interface MessageData {
  content?: unknown
  message?: { content?: unknown }
  source?: { kind?: string }
}

function dataOf(event: CorpusEvent): MessageData {
  return (event.data ?? {}) as MessageData
}

function messageContent(event: CorpusEvent): unknown {
  const data = dataOf(event)
  return data.content ?? data.message?.content
}

/**
 * Drop the fork-inherited prefix of a session log. DSH marks the end of inherited
 * history with session/end-seed { inherited: true }; forked nodes carry the parent
 * conversation before it, which must not leak into the node's own Q&A.
 */
export function ownEvents(events: readonly CorpusEvent[]): CorpusEvent[] {
  let cut = -1
  for (let index = 0; index < events.length; index++) {
    const event = events[index] as CorpusEvent
    if (event.type === "session/end-seed" && (event.data as { inherited?: boolean } | undefined)?.inherited === true) cut = index
  }
  return cut === -1 ? [...events] : events.slice(cut + 1)
}

/** Whether a user/message event is a human prompt (not injected context). */
function isHumanPrompt(event: CorpusEvent): boolean {
  const source = dataOf(event).source
  if (source?.kind !== undefined) return source.kind === "user"
  return true
}

/** One own turn of a node session for the session-tree turn rows. */
export interface OwnTurn {
  /** Session-local turn number (forked sessions keep their inherited turn counter). */
  turn: number
  /** Seq of the turn/start event (or the first human message when no turn/start preceded it). */
  seq: number
  /** First human question of the turn, with study-reference tags removed. */
  question: string
}

/** Extract a node's own turns (after the inherited prefix) with their first human questions. */
export function extractOwnTurns(events: readonly CorpusEvent[]): OwnTurn[] {
  const turns: OwnTurn[] = []
  let current: OwnTurn | undefined
  let lastTurn = 0
  for (const event of ownEvents(events)) {
    if (event.type === "turn/start") {
      const turn = (event.data as { turn?: number }).turn
      if (typeof turn !== "number") continue
      if (current !== undefined) turns.push(current)
      current = { turn, seq: event.seq, question: "" }
      lastTurn = turn
    } else if (event.type === "user/message" && (current === undefined || current.question === "") && isHumanPrompt(event)) {
      const text = textOf(messageContent(event))
      if (text === "") continue
      if (current === undefined) {
        lastTurn += 1
        current = { turn: lastTurn, seq: event.seq, question: "" }
      }
      current.question = studyReferenceQuestion(text)
    }
  }
  if (current !== undefined) turns.push(current)
  return turns
}

/** One question/answer pair extracted from a conversation. */
export interface ExtractedTurn {
  turn: number
  seq: number
  question: string
  answer: string
}

/**
 * Extract question/final-answer turns from a main conversation's events.
 * Only human prompts and the final text answer of each turn are kept.
 */
export function extractTurns(events: readonly CorpusEvent[]): ExtractedTurn[] {
  const turns: ExtractedTurn[] = []
  let current: { turn: number; seq: number; question: string; lastAnswer: string } | undefined
  for (const event of ownEvents(events)) {
    if (event.type === "turn/start") {
      const turn = (event.data as { turn?: number }).turn
      if (typeof turn === "number") {
        if (current !== undefined) {
          turns.push({ turn: current.turn, seq: current.seq, question: current.question, answer: current.lastAnswer })
        }
        current = { turn, seq: event.seq, question: "", lastAnswer: "" }
      }
    } else if (current !== undefined && event.type === "user/message" && current.question === "" && isHumanPrompt(event)) {
      current.question = textOf(messageContent(event))
    } else if (current !== undefined && event.type === "assistant/message") {
      const text = textOf(messageContent(event))
      if (text !== "") current.lastAnswer = text
    }
  }
  if (current !== undefined) {
    turns.push({ turn: current.turn, seq: current.seq, question: current.question, answer: current.lastAnswer })
  }
  return turns
}

/** Extract Q/A pairs from a node session's own events (fork prefix dropped). */
export function extractQaPairs(events: readonly CorpusEvent[]): { question: string; answer: string }[] {
  const pairs: { question: string; answer: string }[] = []
  let pendingQuestion = ""
  let pendingAnswer = ""
  for (const event of ownEvents(events)) {
    if (event.type === "user/message" && isHumanPrompt(event)) {
      const text = textOf(messageContent(event))
      if (text === "") continue
      if (pendingQuestion !== "") pairs.push({ question: pendingQuestion, answer: pendingAnswer })
      pendingQuestion = text
      pendingAnswer = ""
    } else if (event.type === "assistant/message") {
      const text = textOf(messageContent(event))
      if (text !== "") pendingAnswer = text
    }
  }
  if (pendingQuestion !== "") pairs.push({ question: pendingQuestion, answer: pendingAnswer })
  return pairs
}

/** Derive a node's lifecycle status from its own session events. */
export function deriveStatus(events: readonly CorpusEvent[]): StudyNodeStatus {
  let lastHuman = -1
  let lastAssistant = -1
  let lastEnd: { seq: number; kind: string | undefined } | undefined
  for (const event of ownEvents(events)) {
    if (event.type === "user/message" && isHumanPrompt(event)) lastHuman = event.seq
    else if (event.type === "assistant/message") lastAssistant = event.seq
    else if (event.type === "turn/end") lastEnd = { seq: event.seq, kind: (event.data as { reason?: { kind?: string } }).reason?.kind }
  }
  if (lastHuman === -1) return "draft"
  if (lastAssistant > lastHuman) {
    const kind = lastEnd?.kind
    if (kind === "error") return "failed"
    if (kind === "aborted") return "stopped"
    return "done"
  }
  return "running"
}

/** Default cap of a corpus JSON document (characters); larger corpora lose the oldest material. */
export const CORPUS_MAX_CHARS = 512 * 1024

/** Smallest text length kept when trimming oversized answers/questions/titles. */
const MIN_TRIM_TEXT = 200

/** Build the note corpus from a main conversation and its side-question nodes. */
export function buildCorpus(input: {
  topic: string
  mainSessionId: string
  mainTitle: string
  turns: readonly ExtractedTurn[]
  nodes: readonly {
    nodeId: string
    parentNodeId?: string
    parentTitle?: string
    anchor?: StudyAnchor
    title: string
    included: boolean
    depth: number
    status: StudyNodeStatus
    qa: { question: string; answer: string }[]
  }[]
}): StudyCorpus {
  const turns: StudyTurn[] = input.turns.map(turn => ({ turn: turn.turn, seq: turn.seq, question: turn.question, answer: turn.answer }))
  const cards: StudyNodeCorpus[] = input.nodes.map(node => ({
    nodeId: node.nodeId,
    ...(node.parentNodeId === undefined ? {} : { parentNodeId: node.parentNodeId }),
    ...(node.parentTitle === undefined ? {} : { parentTitle: node.parentTitle }),
    ...(node.anchor === undefined ? {} : { anchor: node.anchor }),
    title: node.title,
    included: node.included,
    depth: node.depth,
    qa: node.qa,
    status: node.status,
  }))
  return corpusOf(input.topic, input.mainSessionId, input.mainTitle, turns, cards)
}

function corpusOf(topic: string, mainSessionId: string, mainTitle: string, turns: StudyTurn[], cards: StudyNodeCorpus[], truncated?: StudyCorpus["truncated"], warnings?: string[]): StudyCorpus {
  const questionCount = turns.length + cards.reduce((sum, card) => sum + card.qa.length, 0)
  const charCount = turns.reduce((sum, turn) => sum + turn.question.length + turn.answer.length, 0)
    + cards.reduce((sum, card) => sum + card.qa.reduce((n, qa) => n + qa.question.length + qa.answer.length, 0), 0)
  return {
    format: "study-buddy-corpus/1",
    topic,
    generatedAt: new Date().toISOString(),
    main: { sessionId: mainSessionId as StudyCorpus["main"]["sessionId"], title: mainTitle, turns },
    cards,
    stats: { turnCount: turns.length, cardCount: cards.length, questionCount, charCount },
    ...(truncated === undefined ? {} : { truncated }),
    ...(warnings === undefined || warnings.length === 0 ? {} : { warnings }),
  }
}

/** Keep the corpus within a character budget: oldest mainline turns first, then trailing cards with their subtrees, then oversized texts halved. */
export function truncateCorpus(corpus: StudyCorpus, maxChars: number = CORPUS_MAX_CHARS): StudyCorpus {
  if (JSON.stringify(corpus).length <= maxChars) return corpus
  const turns = corpus.main.turns.map(turn => ({ ...turn }))
  let cards = corpus.cards.map(card => ({ ...card, qa: card.qa.map(pair => ({ ...pair })) }))
  let droppedTurns = 0
  let droppedCards = 0
  let trimmedTexts = 0
  const assemble = (): StudyCorpus => {
    const truncated = { maxChars, droppedTurns, droppedCards, trimmedTexts }
    const warnings: string[] = []
    if (droppedTurns > 0 || droppedCards > 0 || trimmedTexts > 0) {
      const parts: string[] = []
      if (droppedTurns > 0) parts.push("丢弃最早的 " + droppedTurns + " 轮主线")
      if (droppedCards > 0) parts.push("丢弃 " + droppedCards + " 个追问节点")
      if (trimmedTexts > 0) parts.push("截短 " + trimmedTexts + " 段过长文本")
      warnings.push("语料超过 " + Math.round(maxChars / 1024) + " KB 上限，已" + parts.join("、") + "；笔记仅基于保留内容。")
    }
    const built = corpusOf(corpus.topic, corpus.main.sessionId, corpus.main.title, turns, cards, truncated, warnings)
    return { ...built, generatedAt: corpus.generatedAt }
  }
  // Budget measures the corpus content (turns/cards/stats), not the truncation metadata itself.
  const fits = (): boolean => {
    const built = assemble()
    const { truncated: _truncated, warnings: _warnings, ...content } = built
    return JSON.stringify(content).length <= maxChars
  }
  while (!fits() && turns.length > 1) {
    turns.shift()
    droppedTurns += 1
  }
  const parentOf = new Map<string, string | undefined>()
  for (const card of cards) parentOf.set(card.nodeId, card.parentNodeId)
  const hasDroppedAncestor = (card: StudyNodeCorpus, dropped: ReadonlySet<string>): boolean => {
    let current: string | undefined = card.parentNodeId
    while (current !== undefined) {
      if (dropped.has(current)) return true
      current = parentOf.get(current)
    }
    return false
  }
  const dropped = new Set<string>()
  while (!fits() && cards.length > 0) {
    const last = cards[cards.length - 1] as StudyNodeCorpus
    if (dropped.has(last.nodeId)) { cards.pop(); continue }
    dropped.add(last.nodeId)
    const before = cards.length
    cards = cards.filter(card => !dropped.has(card.nodeId) && !hasDroppedAncestor(card, dropped))
    droppedCards += before - cards.length
  }
  const trimOne = (): boolean => {
    const candidates: { length: number; apply: (value: string) => void; value: string }[] = []
    for (const turn of turns) {
      candidates.push({ value: turn.answer, length: turn.answer.length, apply: value => { turn.answer = value } })
      candidates.push({ value: turn.question, length: turn.question.length, apply: value => { turn.question = value } })
    }
    for (const card of cards) {
      candidates.push({ value: card.title, length: card.title.length, apply: value => { card.title = value } })
      for (const pair of card.qa) {
        candidates.push({ value: pair.answer, length: pair.answer.length, apply: value => { pair.answer = value } })
        candidates.push({ value: pair.question, length: pair.question.length, apply: value => { pair.question = value } })
      }
    }
    let longest: { length: number; apply: (value: string) => void; value: string } | undefined
    for (const candidate of candidates) {
      if (candidate.length <= MIN_TRIM_TEXT) continue
      if (longest === undefined || candidate.length > longest.length) longest = candidate
    }
    if (longest === undefined) return false
    const next = Math.max(MIN_TRIM_TEXT, Math.floor(longest.length / 2))
    longest.apply(longest.value.slice(0, next).trimEnd() + "…")
    return true
  }
  while (!fits()) {
    if (!trimOne()) break
    trimmedTexts += 1
  }
  return assemble()
}
