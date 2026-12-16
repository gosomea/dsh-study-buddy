/** Study preset content plugin: learning-oriented system prompt + note-generation tool. */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { Context } from "@deepseek-ai/cordis"
import type {} from "@deepseek-ai/dsh-system-prompt"
import type {} from "@deepseek-ai/dsh-tools"
import { registerStudyNoteTool } from "./tool.ts"
import type { StudyService } from "./service.ts"

/** Preset id offered when creating a study session. */
export const STUDY_PRESET_ID = "study"

/** Required services for the preset content plugin. */
export const inject = ["tools", "systemPrompt"]

/** Default learning-oriented prompt when the user has not customized it. */
export const DEFAULT_STUDY_PROMPT =
  "You are a study companion. Help the user learn by answering clearly and encouraging follow-up side questions "
  + "on anything they do not understand. When the user asks to organize, summarize, or export what they learned, "
  + "call the study_generate_note tool to turn the whole session tree (the main conversation and every side-question "
  + "branch) into a Markdown/HTML note in the workspace."

let serviceRef: StudyService | undefined
/** Preset scopes that have applied but whose tool registration is waiting for StudyService. */
const waiting = new Set<Context>()
const registered = new WeakSet<Context>()

/** Register the note tool in one preset scope when the service is available. */
function registerToolIfReady(ctx: Context): void {
  if (serviceRef === undefined || registered.has(ctx)) return
  registered.add(ctx)
  ctx.effect(() => registerStudyNoteTool(ctx, serviceRef as StudyService), "study-buddy: note tool")
}

/**
 * Provide the StudyService the preset note tool delegates to.
 * The preset content plugin can activate before the host plugin (the preset is mounted
 * from the profile composition); any waiting preset scope registers its tool now.
 */
export function provideStudyService(service: StudyService): void {
  serviceRef = service
  for (const ctx of [...waiting]) {
    waiting.delete(ctx)
    registerToolIfReady(ctx)
  }
}

/** Drop the service when the host plugin unloads; a later mount re-provides it. */
export function clearStudyService(service: StudyService): void {
  if (serviceRef === service) serviceRef = undefined
}

/**
 * Read the user-editable Study preset prompt from the session workspace settings.
 * Settings are small and prompt assembly is infrequent, so a synchronous read keeps
 * the section provider simple and always current.
 * @param cwd - Session working directory.
 * @returns The configured prompt, or the default.
 */
export function readPresetPrompt(cwd: string | undefined): string {
  if (cwd === undefined) return DEFAULT_STUDY_PROMPT
  try {
    const raw = readFileSync(join(cwd, ".study", "settings.json"), "utf8")
    const parsed = JSON.parse(raw) as { presetPrompt?: string }
    if (typeof parsed.presetPrompt === "string" && parsed.presetPrompt.trim() !== "") return parsed.presetPrompt
  } catch { /* fall back to the default prompt */ }
  return DEFAULT_STUDY_PROMPT
}

/** Activate the Study preset content: learning system prompt + study_generate_note tool. */
export function apply(ctx: Context): void {
  ctx.systemPrompt.section({
    name: "study-buddy",
    order: 500,
    text: (context) => readPresetPrompt(context.session?.header.cwd),
  })
  if (serviceRef !== undefined) {
    registerToolIfReady(ctx)
  } else {
    waiting.add(ctx)
    ctx.effect(() => () => { waiting.delete(ctx) }, "study-buddy: pending tool")
  }
}
