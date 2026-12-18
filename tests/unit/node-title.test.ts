import { describe, expect, it } from "vitest"
import { isSyntheticNodeTitle, needsGeneratedTitle, normalizeGeneratedTitle, ownSessionTitle, resolveNodeTitle } from "../../src/core/node-title.ts"
import type { CorpusEvent } from "../../src/core/corpus.ts"

const ev = (seq: number, type: string, data: unknown): CorpusEvent => ({ seq, type, data })
const user = (seq: number, source: string, text: string): CorpusEvent => ev(seq, "user/message", { content: [{ type: "text", text }], source: { kind: source } })
const title = (seq: number, text: string, source: unknown = { kind: "provider" }, seqs: number[] = []): CorpusEvent => ev(seq, "session/title", { title: text, source, messageSeqs: seqs })

describe("ownSessionTitle", () => {
  it("ignores the fork-inherited prefix and reads the own title", () => {
    const events = [title(0, "父会话标题"), user(1, "user", "父问题"), ev(2, "session/end-seed", { inherited: true }), title(3, "子会话标题")]
    expect(ownSessionTitle(events)).toBe("子会话标题")
  })
  it("rejects legacy synthetic round and quote titles", () => {
    const anchor = { kind: "quote" as const, turn: 2, seq: 5, quote: "一段被引用的原文内容" }
    const events = [ev(0, "session/end-seed", { inherited: true }), title(1, "第 2 轮的侧问"), title(2, "一段被引用的原文内容")]
    expect(ownSessionTitle(events, anchor)).toBeUndefined()
  })
  it("rejects a fallback title derived only from inherited messages", () => {
    const events = [user(1, "user", "父问题"), ev(2, "session/end-seed", { inherited: true }), title(3, "父问题", { kind: "fallback" }, [1])]
    expect(ownSessionTitle(events)).toBeUndefined()
  })
  it("keeps a real provider or user title", () => {
    const events = [ev(0, "session/end-seed", { inherited: true }), title(1, "用户命名", { kind: "user" })]
    expect(ownSessionTitle(events)).toBe("用户命名")
  })
})

describe("resolveNodeTitle", () => {
  const events = [ev(0, "session/end-seed", { inherited: true }), title(1, "生成的标题")]
  it("prefers a manual title over the session title", () => {
    expect(resolveNodeTitle({ node: { title: "手动" }, events, isRoot: false })).toBe("手动")
  })
  it("prefers the own session title over the first question", () => {
    expect(resolveNodeTitle({ node: {}, events, firstQuestion: "第一个问题", isRoot: false })).toBe("生成的标题")
  })
  it("falls back to the first question then a label", () => {
    const none = [ev(0, "session/end-seed", { inherited: true })]
    expect(resolveNodeTitle({ node: {}, events: none, firstQuestion: "第一个问题", isRoot: false })).toBe("第一个问题")
    expect(resolveNodeTitle({ node: {}, events: none, isRoot: true })).toBe("主会话")
    expect(resolveNodeTitle({ node: {}, events: none, isRoot: false })).toBe("侧问")
  })
  it("keeps organize nodes titled AI 整理笔记", () => {
    expect(resolveNodeTitle({ node: { kind: "organize", title: "AI 整理笔记" }, events, isRoot: false })).toBe("AI 整理笔记")
    expect(resolveNodeTitle({ node: { kind: "organize" }, events, isRoot: false })).toBe("AI 整理笔记")
  })
})

describe("needsGeneratedTitle", () => {
  const events = [ev(0, "session/end-seed", { inherited: true }), user(1, "user", "我的问题")]
  it("asks for a title when the node has only a question", () => {
    expect(needsGeneratedTitle({ node: {}, events, firstQuestion: "我的问题", isRoot: false })).toBe(true)
  })
  it("skips root, organize, titled, and already-native-titled nodes", () => {
    expect(needsGeneratedTitle({ node: {}, events, firstQuestion: "我的问题", isRoot: true })).toBe(false)
    expect(needsGeneratedTitle({ node: { kind: "organize" }, events, firstQuestion: "我的问题", isRoot: false })).toBe(false)
    expect(needsGeneratedTitle({ node: { title: "手动标题" }, events, firstQuestion: "我的问题", isRoot: false })).toBe(false)
    expect(needsGeneratedTitle({ node: {}, events: [...events, title(2, "原生标题")], firstQuestion: "我的问题", isRoot: false })).toBe(false)
  })
})

describe("normalizeGeneratedTitle", () => {
  it("strips wrappers, trailing punctuation, and extra whitespace", () => {
    expect(normalizeGeneratedTitle("标题：\"CUDA 与 NPU 的差异。\"\n")).toBe("CUDA 与 NPU 的差异")
  })
  it("caps the length", () => {
    expect(Array.from(normalizeGeneratedTitle("长".repeat(40)))).toHaveLength(24)
  })
})

describe("isSyntheticNodeTitle", () => {
  it("recognizes legacy round and quote titles only", () => {
    expect(isSyntheticNodeTitle("第 3 轮的侧问")).toBe(true)
    expect(isSyntheticNodeTitle("选文片段", { kind: "quote", turn: 1, seq: 1, quote: "选文片段" })).toBe(true)
    expect(isSyntheticNodeTitle("我真正的标题")).toBe(false)
  })
})
