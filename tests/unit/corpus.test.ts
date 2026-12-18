import { describe, expect, it } from "vitest"
import { buildCorpus, deriveStatus, extractOwnTurns, extractQaPairs, extractTurns, ownEvents, truncateCorpus } from "../../src/core/corpus.ts"
import type { CorpusEvent } from "../../src/core/corpus.ts"

const ev = (seq: number, type: string, data: unknown): CorpusEvent => ({ seq, type, data })
const user = (seq: number, text: string): CorpusEvent => ev(seq, "user/message", { content: [{ type: "text", text }], source: { kind: "user" } })
const assistant = (seq: number, text: string): CorpusEvent => ev(seq, "assistant/message", { content: [{ type: "text", text }] })

describe("ownEvents", () => {
  it("drops the fork-inherited prefix before session/end-seed", () => {
    const events = [
      ev(0, "turn/start", { turn: 1 }),
      user(1, "inherited question"),
      assistant(2, "inherited answer"),
      ev(3, "session/end-seed", { inherited: true }),
      user(4, "own question"),
      assistant(5, "own answer"),
    ]
    const own = ownEvents(events)
    expect(own.map(e => e.seq)).toEqual([4, 5])
  })

  it("keeps all events when there is no inherited marker", () => {
    const events = [user(0, "q"), assistant(1, "a")]
    expect(ownEvents(events)).toHaveLength(2)
  })
})

describe("extractTurns", () => {
  it("extracts question and final text answer per turn, ignoring tool-only content", () => {
    const events = [
      ev(0, "turn/start", { turn: 1 }),
      user(1, "Q1"),
      assistant(2, "A1"),
      ev(3, "turn/end", { reason: { kind: "done" } }),
      ev(4, "turn/start", { turn: 2 }),
      user(5, "Q2"),
      assistant(6, "A2"),
    ]
    const turns = extractTurns(events)
    expect(turns.map(t => [t.turn, t.question, t.answer])).toEqual([[1, "Q1", "A1"], [2, "Q2", "A2"]])
  })
})

describe("extractQaPairs", () => {
  it("pairs each question with the following answer", () => {
    const events = [user(0, "Q1"), assistant(1, "A1"), user(2, "Q2"), assistant(3, "A2")]
    expect(extractQaPairs(events)).toEqual([{ question: "Q1", answer: "A1" }, { question: "Q2", answer: "A2" }])
  })
})

describe("deriveStatus", () => {
  it("returns draft with no human prompt", () => {
    expect(deriveStatus([assistant(0, "a")])).toBe("draft")
  })
  it("returns done when an answer follows the last question", () => {
    expect(deriveStatus([user(0, "q"), assistant(1, "a"), ev(2, "turn/end", { reason: { kind: "done" } })])).toBe("done")
  })
  it("returns failed on error turn end", () => {
    expect(deriveStatus([user(0, "q"), assistant(1, "a"), ev(2, "turn/end", { reason: { kind: "error" } })])).toBe("failed")
  })
  it("returns stopped on aborted turn end", () => {
    expect(deriveStatus([user(0, "q"), assistant(1, "a"), ev(2, "turn/end", { reason: { kind: "aborted" } })])).toBe("stopped")
  })
  it("returns running when the last question has no answer", () => {
    expect(deriveStatus([user(0, "q")])).toBe("running")
  })
})

describe("buildCorpus", () => {
  it("assembles turns and nodes with stats", () => {
    const corpus = buildCorpus({
      topic: "Topic",
      mainSessionId: "session-main",
      mainTitle: "Main",
      turns: [{ turn: 1, seq: 0, question: "Q", answer: "A" }],
      nodes: [{ nodeId: "n1", title: "Side", included: true, depth: 1, status: "done", qa: [{ question: "sq", answer: "sa" }] }],
    })
    expect(corpus.format).toBe("study-buddy-corpus/1")
    expect(corpus.main.turns).toHaveLength(1)
    expect(corpus.cards).toHaveLength(1)
    expect(corpus.cards[0]?.nodeId).toBe("n1")
    expect(corpus.stats.turnCount).toBe(1)
    expect(corpus.stats.cardCount).toBe(1)
    expect(corpus.stats.questionCount).toBe(2)
    expect(corpus.stats.charCount).toBeGreaterThan(0)
  })
})
describe("extractOwnTurns", () => {
  it("keeps inherited global turn numbers and only the node's own turns", () => {
    const events = [
      ev(0, "turn/start", { turn: 1 }),
      user(1, "inherited"),
      ev(2, "session/end-seed", { inherited: true }),
      ev(3, "turn/start", { turn: 2 }),
      user(4, "追问 <study_reference>{}</study_reference> 的问题"),
      assistant(5, "a"),
      ev(6, "turn/start", { turn: 3 }),
      user(7, "第二问"),
    ]
    expect(extractOwnTurns(events)).toEqual([
      { turn: 2, seq: 3, question: "追问 的问题" },
      { turn: 3, seq: 6, question: "第二问" },
    ])
  })
})

describe("corpus hierarchy and truncation", () => {
  const corpus = buildCorpus({
    topic: "Topic", mainSessionId: "session-main", mainTitle: "Main",
    turns: [1, 2, 3].map(turn => ({ turn, seq: turn, question: `Q${turn}`, answer: `A${turn}` })),
    nodes: [
      { nodeId: "a", parentNodeId: "node_root", parentTitle: "Main", anchor: { kind: "turn", turn: 1, seq: 1 }, title: "A", included: true, depth: 1, status: "done", qa: [{ question: "qa", answer: "aa" }] },
      { nodeId: "a1", parentNodeId: "a", parentTitle: "A", anchor: { kind: "turn", turn: 1, seq: 1 }, title: "A1", included: true, depth: 2, status: "done", qa: [{ question: "qa1", answer: "aa1" }] },
      { nodeId: "b", parentNodeId: "node_root", parentTitle: "Main", anchor: { kind: "turn", turn: 2, seq: 2 }, title: "B", included: true, depth: 1, status: "done", qa: [{ question: "qb", answer: "ab" }] },
    ],
  })
  it("keeps parentNodeId/parentTitle for prompt context", () => {
    expect(corpus.cards.map(card => [card.nodeId, card.parentNodeId, card.parentTitle])).toEqual([["a", "node_root", "Main"], ["a1", "a", "A"], ["b", "node_root", "Main"]])
  })
  it("returns the corpus unchanged when it fits", () => {
    expect(truncateCorpus(corpus, 1_000_000)).toBe(corpus)
  })
  it("drops oldest turns first, then trailing cards with their subtrees", () => {
    const oneTurnLess = JSON.stringify({ ...corpus, main: { ...corpus.main, turns: corpus.main.turns.slice(1) } }).length
    const turnDropped = truncateCorpus(corpus, oneTurnLess)
    expect(turnDropped.main.turns.map(turn => turn.turn)).toEqual([2, 3])
    expect(turnDropped.truncated?.droppedTurns).toBe(1)
    expect(turnDropped.cards.map(card => card.nodeId)).toEqual(["a", "a1", "b"])
    expect(turnDropped.warnings?.[0]).toContain("丢弃最早的 1 轮主线")
    // with only one turn left, trailing cards are dropped next, each taking its subtree
    const lastTurn = corpus.main.turns.slice(-1)
    const dropB = JSON.stringify({ ...corpus, main: { ...corpus.main, turns: lastTurn }, cards: corpus.cards.slice(0, 2) }).length
    const cardDropped = truncateCorpus(corpus, dropB)
    expect(cardDropped.main.turns.map(turn => turn.turn)).toEqual([3])
    expect(cardDropped.cards.map(card => card.nodeId)).toEqual(["a", "a1"])
    expect(cardDropped.warnings?.[0]).toContain("丢弃 1 个追问节点")
    const dropA = JSON.stringify({ ...corpus, main: { ...corpus.main, turns: lastTurn }, cards: [] }).length
    const subtreeDropped = truncateCorpus(corpus, dropA)
    expect(subtreeDropped.cards.map(card => card.nodeId)).toEqual([])
    expect(subtreeDropped.cards).toHaveLength(0)
    expect(subtreeDropped.truncated?.droppedCards).toBe(3)
  })
  it("trims oversized answers down to a floor and reports it", () => {
    const huge = buildCorpus({
      topic: "Topic", mainSessionId: "session-main", mainTitle: "Main",
      turns: [{ turn: 1, seq: 1, question: "Q", answer: "x".repeat(5000) }],
      nodes: [],
    })
    const cut = truncateCorpus(huge, 4000)
    expect(cut.main.turns[0]?.answer.length).toBeLessThan(5000)
    expect(cut.main.turns[0]?.answer.endsWith("…")).toBe(true)
    expect(cut.truncated?.trimmedTexts).toBeGreaterThan(0)
    expect(cut.warnings?.[0]).toContain("截短")
  })
})
