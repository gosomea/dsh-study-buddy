import { describe, expect, it } from "vitest"
import { renderAnchors } from "../../src/core/anchors.ts"
import { stripRepeatedTitle } from "../../src/core/note.ts"
import { readSettings } from "../../src/core/settings.ts"
import { LEGACY_ORGANIZE_PROMPT, DEFAULT_ORGANIZE_PROMPT } from "../../src/core/prompts.ts"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

describe("note anchor markers", () => {
  it("strips markers from notes by default so no dead links or node ids remain", () => {
    expect(renderAnchors("见 [[turn:2]] 与 [[card:node_a]]。", "markdown")).toBe("见 与。")
    expect(renderAnchors("正文。 [[card:node_a]]", "markdown")).toBe("正文。")
  })

  it("renders readable labels in label mode and links in link mode", () => {
    const labels = new Map([["node_a", "什么是 KV Cache"]])
    expect(renderAnchors("见 [[turn:2]] 与 [[card:node_a]]", "markdown", {}, { mode: "label", cardLabels: labels }))
      .toBe("见 第 2 轮 与 追问：什么是 KV Cache")
    expect(renderAnchors("[[turn:1]]", "markdown", {}, { mode: "link" })).toBe("[第 1 轮](#turn-1)")
    expect(renderAnchors("[[card:node_missing]]", "markdown", {}, { mode: "label" })).toBe("追问")
  })

  it("preserves malformed markers", () => {
    expect(renderAnchors("[[turn:x]] [[card:]]", "markdown")).toBe("[[turn:x]] [[card:]]")
  })
})

describe("stripRepeatedTitle", () => {
  it("drops an H1 that repeats the topic alone or with a suffix", () => {
    expect(stripRepeatedTitle("# KV Cache\n\n## 1. 定义", "KV Cache")).toBe("## 1. 定义")
    expect(stripRepeatedTitle("# KV Cache · 可复习笔记\n正文", "KV Cache")).toBe("正文")
  })
  it("keeps an unrelated leading heading", () => {
    expect(stripRepeatedTitle("# 其他标题\n正文", "KV Cache")).toBe("# 其他标题\n正文")
  })
})

describe("legacy organize prompt migration", () => {
  it("follows the new default when the stored prompt is the untouched legacy default", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-legacy-prompt-"))
    await mkdir(join(dir, ".study"), { recursive: true })
    await writeFile(join(dir, ".study", "settings.json"), JSON.stringify({ organizePrompt: LEGACY_ORGANIZE_PROMPT }), "utf8")
    expect((await readSettings(dir)).organizePrompt).toBe(DEFAULT_ORGANIZE_PROMPT)
    await rm(dir, { recursive: true, force: true })
  })
  it("keeps a user-edited organize prompt untouched", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-custom-prompt-"))
    await mkdir(join(dir, ".study"), { recursive: true })
    await writeFile(join(dir, ".study", "settings.json"), JSON.stringify({ organizePrompt: "custom organize" }), "utf8")
    expect((await readSettings(dir)).organizePrompt).toBe("custom organize")
    await rm(dir, { recursive: true, force: true })
  })
})