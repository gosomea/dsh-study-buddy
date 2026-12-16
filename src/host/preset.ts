/** Study preset content plugin: learning-oriented system prompt + note-generation tool. */
import type { Context } from "@deepseek-ai/cordis"
import type {} from "@deepseek-ai/dsh-system-prompt"
import type {} from "@deepseek-ai/dsh-tools"
import { registerStudyNoteTool } from "./tool.ts"
import type { StudyService } from "./service.ts"

/** Preset id offered when creating a study session. */
export const STUDY_PRESET_ID = "study"

/** Required services for the preset content plugin. */
export const inject = ["tools", "systemPrompt"]

const STUDY_PROMPT =
  "You are a study companion. Help the user learn by answering clearly and encouraging follow-up side questions "
  + "on anything they do not understand. When the user asks to organize, summarize, or export what they learned, "
  + "call the study_generate_note tool to turn the whole session tree (the main conversation and every side-question "
  + "branch) into a Markdown/HTML note in the workspace."

let serviceRef: StudyService | undefined

/** Provide the StudyService the preset note tool delegates to. */
export function provideStudyService(service: StudyService): void {
  serviceRef = service
}

/** Activate the Study preset content: learning system prompt + study_generate_note tool. */
export function apply(ctx: Context): void {
  ctx.systemPrompt.section({
    name: "study-buddy",
    order: 500,
    text: STUDY_PROMPT,
  })
  ctx.effect(() => {
    if (serviceRef === undefined) return () => {}
    return registerStudyNoteTool(ctx, serviceRef)
  }, "study-buddy: note tool")
}