import { describe, expect, it, beforeEach } from "vitest"
import { readSettings, writeSettings, DEFAULT_SETTINGS } from "../../src/core/settings.ts"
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
    expect(s.presetPrompt).toContain("study companion")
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
})