/** Study preset: a learning-oriented composition with a note-generation tool. */
import type { Context } from "@deepseek-ai/cordis"
import type {} from "@deepseek-ai/dsh-agent-preset-registry"
import type {} from "@deepseek-ai/dsh-system-prompt"
import type { StudyService } from "./service.ts"
import { registerStudyNoteTool } from "./tool.ts"

/** Preset id offered when creating a study session. */
export const STUDY_PRESET_ID = "study"

const STUDY_PROMPT =
  "You are a study companion. Help the user learn by answering clearly and encouraging follow-up side questions "
  + "on anything they do not understand. When the user asks to organize, summarize, or export what they learned, "
  + "call the study_generate_note tool to turn the whole session tree (the main conversation and every side-question "
  + "branch) into a Markdown/HTML note in the workspace."

/**
 * Register the Study preset: a learning-oriented system prompt plus the note tool.
 * The preset mounts these only inside sessions that select it.
 * @param ctx - Host context.
 * @param service - Study service the note tool delegates to.
 * @returns Disposer.
 */
export function registerStudyPreset(ctx: Context, service: StudyService): () => void {
  const presets = ctx.get("agentPresets")
  if (presets === undefined) return () => {}
  let disposed = false
  let disposeRegistration: (() => void) | undefined
  void presets.register({
    id: STUDY_PRESET_ID,
    name: "Study",
    description: "Learn with side-question branches and generate notes from the session tree.",
    plugins: [
      {
        name: "study-buddy-preset-content",
        apply(childCtx: Context) {
          childCtx.systemPrompt.section({
            name: "study-buddy",
            order: 500,
            text: STUDY_PROMPT,
          })
          childCtx.effect(() => registerStudyNoteTool(childCtx, service), "study-buddy: note tool")
        },
      },
    ],
  } as never).then(dispose => {
    if (disposed) dispose()
    else disposeRegistration = dispose
  }).catch(() => { /* preset registration is best effort */ })
  return () => {
    disposed = true
    disposeRegistration?.()
  }
}