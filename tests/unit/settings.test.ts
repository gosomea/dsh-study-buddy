import { describe, expect, it, vi, beforeEach } from "vitest"
import { readSettings, writeSettings } from "../../src/core/settings.ts"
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
    expect(s).toEqual({ defaultIncludeAll: false, readOnlyNodes: true, templateDir: ".study/templates", notesDir: ".study/notes" })
    await rm(dir, { recursive: true, force: true })
  })

  it("persists and merges partial updates", async () => {
    const s1 = await writeSettings(dir, { defaultIncludeAll: true, presetPrompt: "custom" })
    expect(s1.defaultIncludeAll).toBe(true)
    expect(s1.presetPrompt).toBe("custom")
    const s2 = await writeSettings(dir, { readOnlyNodes: false })
    expect(s2.defaultIncludeAll).toBe(true)
    expect(s2.presetPrompt).toBe("custom")
    expect(s2.readOnlyNodes).toBe(false)
    const reread = await readSettings(dir)
    expect(reread).toEqual(s2)
    await rm(dir, { recursive: true, force: true })
  })
})