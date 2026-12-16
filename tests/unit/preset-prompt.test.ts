import { describe, expect, it } from "vitest"
import { readPresetPrompt, DEFAULT_STUDY_PROMPT } from "../../src/host/preset.ts"
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

describe("readPresetPrompt", () => {
  it("returns the default when cwd is undefined", () => {
    expect(readPresetPrompt(undefined)).toBe(DEFAULT_STUDY_PROMPT)
  })

  it("returns the default without a settings file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-prompt-"))
    expect(readPresetPrompt(dir)).toBe(DEFAULT_STUDY_PROMPT)
    await rm(dir, { recursive: true, force: true })
  })

  it("reads the configured presetPrompt from .study/settings.json", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-prompt-"))
    await mkdir(join(dir, ".study"), { recursive: true })
    await writeFile(join(dir, ".study", "settings.json"), JSON.stringify({ presetPrompt: "CUSTOM" }), "utf8")
    expect(readPresetPrompt(dir)).toBe("CUSTOM")
    await rm(dir, { recursive: true, force: true })
  })
})