/** Pure extraction of learning material from DSH session events. */
import type { StudyCardCorpus, StudyCorpus, StudyTurn } from '../contract/types.ts'
import type { StudyCard, StudyAnchor } from '../contract/types.ts'

/** Minimal event view used by the extraction; matches DSH session event envelopes. */
export interface CorpusEvent {
  seq: number
  type: string
  data: unknown
}

interface TextBlock { type?: string; text?: string }

function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content as TextBlock[]) {
    if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text)
    }
  }
  return parts.join('').trim()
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
 * history with this module's marker; side-question threads and forks carry the
 * source conversation before it, which must not leak into the new thread's Q&A.
 * @param events - Ordered session events.
 * @returns Events after the last inherited end-seed marker (all events when none).
 */
export function ownEvents(events: readonly CorpusEvent[]): CorpusEvent[] {
  let cut = -1
  for (let index = 0; index < events.length; index++) {
    const event = events[index] as CorpusEvent
    if (event.type === 'session/end-seed' && (event.data as { inherited?: boolean } | undefined)?.inherited === true) cut = index
  }
  return cut === -1 ? [...events] : events.slice(cut + 1)
}

/** Whether a user/message event is a human prompt (not injected context). */
function isHumanPrompt(event: CorpusEvent): boolean {
  const source = dataOf(event).source
  if (source?.kind !== undefined) return source.kind === 'user'
  return true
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
 * Only human prompts and the final text answer of each turn are kept; tool
 * calls, reasoning, and injected context never enter the result.
 * @param events - Ordered session events.
 * @returns Turns in conversation order.
 */
export function extractTurns(events: readonly CorpusEvent[]): ExtractedTurn[] {
  const turns: ExtractedTurn[] = []
  let current: { turn: number; seq: number; question: string; lastAnswer: string } | undefined
  for (const event of ownEvents(events)) {
    if (event.type === 'turn/start') {
      const turn = (event.data as { turn?: number }).turn
      if (typeof turn === 'number') {
        if (current !== undefined) {
          turns.push({ turn: current.turn, seq: current.seq, question: current.question, answer: current.lastAnswer })
        }
        current = { turn, seq: event.seq, question: '', lastAnswer: '' }
      }
    } else if (current !== undefined && event.type === 'user/message' && current.question === '' && isHumanPrompt(event)) {
      current.question = textOf(messageContent(event))
    } else if (current !== undefined && event.type === 'assistant/message') {
      const text = textOf(messageContent(event))
      if (text !== '') current.lastAnswer = text
    }
  }
  if (current !== undefined) {
    turns.push({ turn: current.turn, seq: current.seq, question: current.question, answer: current.lastAnswer })
  }
  return turns
}

/**
 * Extract Q/A pairs from a side-question thread's events.
 * @param events - Ordered session events of one thread.
 * @returns Question/answer pairs in order.
 */
export function extractQaPairs(events: readonly CorpusEvent[]): { question: string; answer: string }[] {
  const pairs: { question: string; answer: string }[] = []
  let pendingQuestion = ''
  let pendingAnswer = ''
  for (const event of ownEvents(events)) {
    if (event.type === 'user/message' && isHumanPrompt(event)) {
      const text = textOf(messageContent(event))
      if (text === '') continue
      if (pendingQuestion !== '') pairs.push({ question: pendingQuestion, answer: pendingAnswer })
      pendingQuestion = text
      pendingAnswer = ''
    } else if (event.type === 'assistant/message') {
      const text = textOf(messageContent(event))
      if (text !== '') pendingAnswer = text
    }
  }
  if (pendingQuestion !== '') pairs.push({ question: pendingQuestion, answer: pendingAnswer })
  return pairs
}

/**
 * Build the note corpus from a main conversation and its side-question threads.
 * @param input - Main session identity, extracted main turns, and card threads.
 * @returns StudyCorpus with counts.
 */
export function buildCorpus(input: {
  project?: { id?: string; name?: string; description?: string }
  topic: string
  mainSessionId: string
  mainTitle: string
  turns: readonly ExtractedTurn[]
  cards: readonly { card: StudyCard; qa: { question: string; answer: string }[] }[]
}): StudyCorpus {
  const turns: StudyTurn[] = input.turns.map(turn => ({
    turn: turn.turn,
    seq: turn.seq,
    question: turn.question,
    answer: turn.answer,
  }))
  const cards: StudyCardCorpus[] = input.cards.map(({ card, qa }) => ({
    cardId: card.id,
    anchor: card.anchor,
    title: card.title ?? card.anchor.quote ?? areaTitle(card.anchor),
    contextMode: card.contextMode,
    included: card.included,
    ...(card.tags === undefined ? {} : { tags: card.tags }),
    qa,
    status: card.status,
  }))
  const questionCount = turns.length + cards.reduce((sum, card) => sum + card.qa.length, 0)
  const charCount = turns.reduce((sum, turn) => sum + turn.question.length + turn.answer.length, 0)
    + cards.reduce((sum, card) => sum + card.qa.reduce((n, qa) => n + qa.question.length + qa.answer.length, 0), 0)
  return {
    format: 'study-buddy-corpus/1',
    ...(input.project === undefined ? {} : { project: input.project }),
    topic: input.topic,
    generatedAt: new Date().toISOString(),
    main: { sessionId: input.mainSessionId as StudyCorpus['main']['sessionId'], title: input.mainTitle, turns },
    cards,
    stats: { turnCount: turns.length, cardCount: cards.length, questionCount, charCount },
  }
}

function areaTitle(anchor: StudyAnchor): string {
  return anchor.kind === 'turn' ? `第 ${anchor.turn} 轮的追问` : '追问'
}