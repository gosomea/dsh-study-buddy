import { describe, expect, it, beforeEach } from "vitest"
import { readSettings, writeSettings, DEFAULT_SETTINGS } from "../../src/core/settings.ts"
import { LEGACY_STUDY_PROMPT } from "../../src/core/prompts.ts"
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "sb-settings-"))
})

describe("settings", () => {
  it("returns defaults when no settings file exists", async () => {
    const s = await readSettings(dir)
    expect(s).toEqual(DEFAULT_SETTINGS)
    expect(s.presetPrompt).toContain("学习伴侣")
    expect(s.presetPrompt).toContain("study_read_tree")
    expect(s.organizePrompt).toContain("会话树")
    await rm(dir, { recursive: true, force: true })
  })

  it("persists and merges partial updates", async () => {
    const s1 = await writeSettings(dir, { presetPrompt: "custom" })
    expect(s1.presetPrompt).toBe("custom")
    const s2 = await writeSettings(dir, { organizePrompt: "organize custom" })
    expect(s2.presetPrompt).toBe("custom")
    expect(s2.organizePrompt).toBe("organize custom")
    const reread = await readSettings(dir)
    expect(reread).toEqual(s2)
    await rm(dir, { recursive: true, force: true })
  })

  it("drops legacy include/read-only fields from old settings files", async () => {
    await mkdir(join(dir, ".study"), { recursive: true })
    await writeFile(join(dir, ".study", "settings.json"), JSON.stringify({ defaultIncludeAll: true, readOnlyNodes: false, presetPrompt: "legacy" }), "utf8")
    const s = await readSettings(dir)
    expect(s.presetPrompt).toBe("legacy")
    expect(Object.keys(s)).not.toContain("defaultIncludeAll")
    expect(Object.keys(s)).not.toContain("readOnlyNodes")
    await rm(dir, { recursive: true, force: true })
  })

  it("migrates an untouched English preset prompt to the Chinese default", async () => {
    await mkdir(join(dir, ".study"), { recursive: true })
    await writeFile(join(dir, ".study", "settings.json"), JSON.stringify({ presetPrompt: LEGACY_STUDY_PROMPT }), "utf8")
    const s = await readSettings(dir)
    expect(s.presetPrompt).toBe(DEFAULT_SETTINGS.presetPrompt)
    await writeFile(join(dir, ".study", "settings.json"), JSON.stringify({ presetPrompt: "我的自定义提示词" }), "utf8")
    expect((await readSettings(dir)).presetPrompt).toBe("我的自定义提示词")
    await rm(dir, { recursive: true, force: true })
  })
})
