/** Study preset tools: read the whole session tree, manage plugin settings, and generate notes. */
import type { Context } from "@deepseek-ai/cordis"
import type { ToolRunContext } from "@deepseek-ai/dsh-tools"
import type { StudyService } from "./service.ts"
import type { StudySettings } from "../contract/types.ts"

interface NoteArgs {
  mode?: "direct" | "agent"
  includeAll?: boolean
  content?: string
}

interface SettingsArgs {
  presetPrompt?: string
  organizePrompt?: string
  templateDir?: string
  notesDir?: string
}

interface TemplateArgs {
  name?: string
  content?: string
}

const SETTINGS_KEYS = ["presetPrompt", "organizePrompt", "templateDir", "notesDir"] as const

/** Pick only the writable settings fields present in one tool call. */
function settingsPatch(input: Record<string, unknown>): Partial<StudySettings> {
  const patch: Partial<StudySettings> = {}
  for (const key of SETTINGS_KEYS) {
    const value = input[key]
    if (typeof value === "string") patch[key] = value
  }
  return patch
}

/**
 * Register the Study preset tools on one preset scope:
 * - study_read_tree: the whole session tree (mainline + every side-question node, own Q&A only).
 * - study_read_settings / study_update_settings: read every plugin setting and change it.
 * - study_read_template / study_update_template / study_reset_template: manage the five note templates.
 * - study_generate_note: save model-written Markdown or render from templates.
 * @param ctx - Preset-scoped Host context.
 * @param service - Study service.
 * @returns Disposer.
 */
export function registerStudyNoteTool(ctx: Context, service: StudyService): () => void {
  const disposers: (() => void)[] = []
  const render = (_args: unknown, value: unknown) => [{ type: "text" as const, text: JSON.stringify(value) }]
  const output = { schema: { type: "object" }, render }

  disposers.push(ctx.tools.register({
    name: "study_read_tree",
    description:
      "Read the study session tree for the current conversation: the mainline turns plus every side-question node "
      + "with its own Q&A (AI-organize meta nodes and nodes without a question are omitted). "
      + "Cards are in tree pre-order and carry parentNodeId/parentTitle for the tree hierarchy; "
      + "corpus.warnings explains any truncation. Call this before study_generate_note or summarizing what the user learned.",
    parameters: { type: "object", properties: {} },
    output,
    execute: async (_args: unknown, exec: ToolRunContext) => {
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_read_tree requires a session context")
      return service.readTreeCorpus(String(sessionId))
    },
  } as never))

  disposers.push(ctx.tools.register({
    name: "study_read_settings",
    description:
      "Read every Study Buddy setting of the current workspace (presetPrompt, organizePrompt, templateDir, notesDir) "
      + "plus the note template file list. Use before changing settings or templates.",
    parameters: { type: "object", properties: {} },
    output,
    execute: async (_args: unknown, exec: ToolRunContext) => {
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_read_settings requires a session context")
      const settings = await service.readSettingsFor(String(sessionId))
      const files = await service.listTemplatesFor(String(sessionId))
      return {
        settings,
        templates: files.map(file => ({ name: file.name, purpose: file.purpose, builtin: file.builtin })),
        note: "模板正文用 study_read_template 读取；修改用 study_update_template（保存）或 study_reset_template（恢复内置）。",
      }
    },
  } as never))

  disposers.push(ctx.tools.register({
    name: "study_update_settings",
    description:
      "Change Study Buddy settings for the current workspace. Only the provided fields are updated: "
      + "presetPrompt (Study preset system prompt), organizePrompt (prompt pre-filled for AI note organizing), "
      + "templateDir (workspace-relative template directory), notesDir (workspace-relative note output directory).",
    parameters: {
      type: "object",
      properties: {
        presetPrompt: { type: "string", description: "Study preset system prompt." },
        organizePrompt: { type: "string", description: "Prompt pre-filled into the Study organize side question." },
        templateDir: { type: "string", description: "Workspace-relative template directory." },
        notesDir: { type: "string", description: "Workspace-relative note output directory." },
      },
    },
    output,
    execute: async (args: unknown, exec: ToolRunContext) => {
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_update_settings requires a session context")
      const patch = settingsPatch((args ?? {}) as Record<string, unknown>)
      const settings = await service.updateSettingsFor(String(sessionId), patch)
      return { settings, updated: Object.keys(patch) }
    },
  } as never))

  disposers.push(ctx.tools.register({
    name: "study_read_template",
    description: "Read one note template file (direct.md.hbs, direct.html.hbs, note.md.hbs, note.html.hbs, prompt.md).",
    parameters: {
      type: "object",
      properties: { name: { type: "string", description: "Template file name." } },
      required: ["name"],
    },
    output,
    execute: async (args: unknown, exec: ToolRunContext) => {
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_read_template requires a session context")
      const name = ((args ?? {}) as TemplateArgs).name
      if (typeof name !== "string") throw new Error("template name is required")
      const files = await service.listTemplatesFor(String(sessionId))
      const file = files.find(item => item.name === name)
      if (file === undefined) throw new Error(`unknown template "${name}"`)
      return file
    },
  } as never))

  disposers.push(ctx.tools.register({
    name: "study_update_template",
    description:
      "Save one note template file into the workspace. Handlebars templates are syntax-checked before saving. "
      + "Read the current file with study_read_template first and change only what is needed.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Template file name." },
        content: { type: "string", description: "Complete new template content." },
      },
      required: ["name", "content"],
    },
    output,
    execute: async (args: unknown, exec: ToolRunContext) => {
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_update_template requires a session context")
      const input = (args ?? {}) as TemplateArgs
      if (typeof input.name !== "string" || typeof input.content !== "string") throw new Error("name and content are required")
      return service.saveTemplateFor(String(sessionId), input.name, input.content)
    },
  } as never))

  disposers.push(ctx.tools.register({
    name: "study_reset_template",
    description: "Restore one note template file to the built-in source.",
    parameters: {
      type: "object",
      properties: { name: { type: "string", description: "Template file name." } },
      required: ["name"],
    },
    output,
    execute: async (args: unknown, exec: ToolRunContext) => {
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_reset_template requires a session context")
      const name = ((args ?? {}) as TemplateArgs).name
      if (typeof name !== "string") throw new Error("template name is required")
      return service.resetTemplateFor(String(sessionId), name)
    },
  } as never))

  disposers.push(ctx.tools.register({
    name: "study_generate_note",
    description:
      "Create a note version for the current learning session tree and write note.md/note.html into the workspace. "
      + "Pass content with the Markdown you wrote to save it as the note; omit content to render directly from templates "
      + "(mode=direct) or ask the default model once (mode=agent). "
      + "The note content should be a self-contained summary of what was learned: do not add a node inventory/node map, "
      + "raw node ids, or [[turn:N]]/[[card:ID]] anchor markers. "
      + "Read the whole tree with study_read_tree first; the returned warnings flag any corpus truncation.",
    parameters: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: ["direct", "agent"],
          description: "direct renders templates without a model (fast, offline); agent asks the model to organize a lecture first.",
        },
        includeAll: {
          type: "boolean",
          description: "Include every node instead of only the ones marked for inclusion.",
        },
        content: {
          type: "string",
          description: "Markdown note content written by you; when present it is saved directly as the note version.",
        },
      },
    },
    output,
    execute: async (args: unknown, exec: ToolRunContext) => {
      const input = (args ?? {}) as NoteArgs
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_generate_note requires a session context")
      const includeAll = input.includeAll === true
      if (typeof input.content === "string" && input.content.trim() !== "") {
        return service.saveNoteContent(String(sessionId), input.content, { includeAll })
      }
      if (input.mode === "agent") {
        return service.generateAgent(String(sessionId), { includeAll })
      }
      return service.generateDirect(String(sessionId), { includeAll })
    },
  } as never))

  return () => { for (const dispose of disposers) dispose() }
}
