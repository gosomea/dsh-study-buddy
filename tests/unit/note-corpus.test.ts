import { describe, expect, it } from "vitest"
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { StudyService } from "../../src/host/service.ts"
import { loadTemplates, LEGACY_PROMPT_MD } from "../../src/core/templates.ts"

const ev = (seq: number, type: string, data: unknown): { seq: number; type: string; data: unknown } => ({ seq, type, data })
const user = (seq: number, text: string) => ev(seq, "user/message", { content: [{ type: "text", text }], source: { kind: "user" } })
const assistant = (seq: number, text: string) => ev(seq, "assistant/message", { content: [{ type: "text", text }] })

function serviceFor(dir: string, events: Record<string, unknown[]>): StudyService {
  const ctx = {
    sessionQuery: {
      observeSession: async (id: string) => ({
        header: { id },
        events: events[id] ?? [],
        [Symbol.dispose]: () => {},
      }),
      readTitle: async () => undefined,
    },
  } as never
  return new StudyService(ctx, { templateDir: ".study/templates", notesDir: ".study/notes", defaultContextMode: "fork" } as never, async () => dir)
}

describe("note corpus excludes meta and empty nodes", () => {
  it("drops organize nodes and nodes without a human question even with includeAll", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-corpus-"))
    await mkdir(join(dir, ".study/trees"), { recursive: true })
    const now = new Date().toISOString()
    const tree = {
      version: 2, mainSessionId: "session-main", rootNodeId: "node_root", updatedAt: now,
      nodes: [
        { id: "node_root", sessionId: "session-main", included: true, createdAt: now, updatedAt: now },
        { id: "node_side", sessionId: "session-side", parentNodeId: "node_root", anchor: { kind: "turn", turn: 1, seq: 0 }, title: "侧问", included: true, createdAt: now, updatedAt: now },
        { id: "node_organize", sessionId: "session-organize", parentNodeId: "node_root", anchor: { kind: "turn", turn: 1, seq: 0 }, title: "AI 整理笔记", kind: "organize", included: true, createdAt: now, updatedAt: now },
        { id: "node_empty", sessionId: "session-empty", parentNodeId: "node_root", anchor: { kind: "turn", turn: 1, seq: 0 }, title: "草稿侧问", included: true, createdAt: now, updatedAt: now },
      ],
    }
    await writeFile(join(dir, ".study/trees/session-main.json"), JSON.stringify(tree), "utf8")
    const service = serviceFor(dir, {
      "session-main": [ev(0, "turn/start", { turn: 1 }), user(1, "主问题"), assistant(2, "主回答")],
      "session-side": [user(10, "侧问问题"), assistant(11, "侧问回答")],
      "session-organize": [user(20, "请整理"), assistant(21, "已整理")],
      "session-empty": [],
    })
    const corpus = await service.buildCorpusFor("session-main", { includeAll: true })
    expect(corpus.main.turns).toHaveLength(1)
    expect(corpus.cards.map(card => card.nodeId)).toEqual(["node_side"])
    expect(corpus.cards[0]?.qa[0]?.question).toBe("侧问问题")
    await rm(dir, { recursive: true, force: true })
  })
})

describe("prompt.md template migration", () => {
  it("replaces an untouched legacy prompt.md with the summary-only built-in", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-prompt-tpl-"))
    await mkdir(join(dir, ".study/templates"), { recursive: true })
    await writeFile(join(dir, ".study/templates/prompt.md"), LEGACY_PROMPT_MD, "utf8")
    const templates = await loadTemplates(join(dir, ".study/templates"), true)
    expect(templates["prompt.md"]).not.toContain("[[turn:N]]")
    expect(await readFile(join(dir, ".study/templates/prompt.md"), "utf8")).toBe(templates["prompt.md"])
    await rm(dir, { recursive: true, force: true })
  })
  it("keeps a user-edited prompt.md", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-prompt-tpl-custom-"))
    await mkdir(join(dir, ".study/templates"), { recursive: true })
    await writeFile(join(dir, ".study/templates/prompt.md"), "my custom prompt {{corpus}}", "utf8")
    const templates = await loadTemplates(join(dir, ".study/templates"), true)
    expect(templates["prompt.md"]).toBe("my custom prompt {{corpus}}")
    await rm(dir, { recursive: true, force: true })
  })
})

describe("corpus hierarchy attaches to the nearest included ancestor", () => {
  it("sets parentNodeId/parentTitle for nested cards and skips excluded ancestors", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-corpus-nest-"))
    await mkdir(join(dir, ".study/trees"), { recursive: true })
    const now = new Date().toISOString()
    const tree = {
      version: 2, mainSessionId: "session-main", rootNodeId: "node_root", updatedAt: now,
      nodes: [
        { id: "node_root", sessionId: "session-main", included: true, createdAt: now, updatedAt: now },
        { id: "node_a", sessionId: "session-a", parentNodeId: "node_root", anchor: { kind: "turn", turn: 1, seq: 0 }, title: "A", included: true, createdAt: now, updatedAt: now },
        { id: "node_b", sessionId: "session-b", parentNodeId: "node_a", anchor: { kind: "turn", turn: 2, seq: 5 }, title: "B", included: true, createdAt: now, updatedAt: now },
        { id: "node_c", sessionId: "session-c", parentNodeId: "node_b", anchor: { kind: "turn", turn: 2, seq: 5 }, title: "C", included: false, createdAt: now, updatedAt: now },
        { id: "node_d", sessionId: "session-d", parentNodeId: "node_c", anchor: { kind: "turn", turn: 1, seq: 0 }, title: "D", included: true, createdAt: now, updatedAt: now },
      ],
    }
    await writeFile(join(dir, ".study/trees/session-main.json"), JSON.stringify(tree), "utf8")
    const service = serviceFor(dir, {
      "session-main": [ev(0, "turn/start", { turn: 1 }), user(1, "主问题"), assistant(2, "主回答")],
      "session-a": [user(10, "A 问题"), assistant(11, "A 回答")],
      "session-b": [user(20, "B 问题"), assistant(21, "B 回答")],
      "session-c": [user(30, "C 问题"), assistant(31, "C 回答")],
      "session-d": [user(40, "D 问题"), assistant(41, "D 回答")],
    })
    const corpus = await service.buildCorpusFor("session-main", { includeAll: false })
    expect(corpus.cards.map(card => card.nodeId)).toEqual(["node_a", "node_b", "node_d"])
    expect(corpus.cards[0]?.parentNodeId).toBeUndefined()
    expect(corpus.cards[1]?.parentNodeId).toBe("node_a")
    expect(corpus.cards[1]?.parentTitle).toBe("A")
    // node_c is excluded, so D attaches to its nearest included ancestor B
    expect(corpus.cards[2]?.parentNodeId).toBe("node_b")
    expect(corpus.cards[2]?.parentTitle).toBe("B")
    await rm(dir, { recursive: true, force: true })
  })
})
