import { describe, expect, it } from "vitest"
import { buildCorpus, deriveStatus, extractQaPairs, extractTurns, ownEvents } from "../../src/core/corpus.ts"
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