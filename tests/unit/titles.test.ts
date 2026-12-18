import { describe, expect, it } from "vitest"
import { buildTitlePrompt, isOwnHumanPrompt } from "../../src/host/titles.ts"

const event = (seq: number, type = "user/message", source: unknown = { kind: "user" }) => ({ seq, type, data: { source } })

describe("isOwnHumanPrompt", () => {
  it("only accepts own human prompts", () => {
    expect(isOwnHumanPrompt({ inheritedEventCount: 3 as never }, event(3) as never)).toBe(true)
    expect(isOwnHumanPrompt({ inheritedEventCount: 3 as never }, event(2) as never)).toBe(false)
    expect(isOwnHumanPrompt({ inheritedEventCount: 3 as never }, event(3, "assistant/message") as never)).toBe(false)
    expect(isOwnHumanPrompt({ inheritedEventCount: 3 as never }, event(3, "user/message", { kind: "system" }) as never)).toBe(false)
  })
})

describe("buildTitlePrompt", () => {
  it("embeds the question and optional answer", () => {
    const prompt = buildTitlePrompt({ question: "为什么 NPU 待积压？", answer: "因为算子生态。" })
    expect(prompt).toContain("为什么 NPU 待积压？")
    expect(prompt).toContain("回答摘要：因为算子生态。")
    expect(buildTitlePrompt({ question: "问" })).not.toContain("回答摘要")
  })
})
