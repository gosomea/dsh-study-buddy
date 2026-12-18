import { describe, expect, it } from "vitest"
import { mkdtemp, rm, readFile, mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { StudyService } from "../../src/host/service.ts"
import { loadTemplates, TEMPLATE_FILES } from "../../src/core/templates.ts"

function serviceFor(dir: string): StudyService {
  const ctx = { sessionQuery: { observeSession: async () => ({ events: [], header: {}, projections: undefined, [Symbol.dispose]: () => {} }) } } as never
  return new StudyService(ctx, { templateDir: ".study/templates", notesDir: ".study/notes", defaultContextMode: "fork" } as never, async () => dir)
}

describe("template management", () => {
  it("lists built-in templates before seeding and reports them as builtin", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-tpl-"))
    const service = serviceFor(dir)
    const files = await service.listTemplatesFor("session-main")
    expect(files.map(f => f.name)).toEqual([...TEMPLATE_FILES])
    expect(files.every(f => f.builtin)).toBe(true)
    expect(files.find(f => f.name === "prompt.md")?.content).toContain("{{corpus}}")
    await rm(dir, { recursive: true, force: true })
  })

  it("saves a template, rejects broken handlebars, and resets to built-in", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-tpl-"))
    const service = serviceFor(dir)
    const saved = await service.saveTemplateFor("session-main", "direct.md.hbs", "# custom {{topic}}")
    expect(saved.builtin).toBe(false)
    expect(await readFile(join(dir, ".study/templates/direct.md.hbs"), "utf8")).toBe("# custom {{topic}}")
    await expect(service.saveTemplateFor("session-main", "direct.md.hbs", "{{#if}}")).rejects.toThrow()
    const reset = await service.resetTemplateFor("session-main", "direct.md.hbs")
    expect(reset.content).toBe(await readFile(join(dir, ".study/templates/direct.md.hbs"), "utf8"))
    await rm(dir, { recursive: true, force: true })
  })
})

describe("organize prompt", () => {
  it("loadTemplates seeds the builtin set into the workspace", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-tpl-"))
    await mkdir(join(dir, ".study"), { recursive: true })
    await writeFile(join(dir, ".study", "settings.json"), "{}", "utf8")
    const templates = await loadTemplates(join(dir, ".study/templates"), true)
    expect(Object.keys(templates).sort()).toEqual([...TEMPLATE_FILES].sort())
    await rm(dir, { recursive: true, force: true })
  })
})