/** Study preset tools: read the whole session tree and generate notes from the main conversation. */
import type { Context } from "@deepseek-ai/cordis"
import type { Agent } from "@deepseek-ai/dsh-agent"
import type { ToolRunContext } from "@deepseek-ai/dsh-tools"
import type { StudyService } from "./service.ts"

interface ToolArgs {
  mode?: "direct" | "agent"
  includeAll?: boolean
  content?: string
}

/**
 * Register study_read_tree and study_generate_note on the Study preset.
 * - study_read_tree returns the whole session tree (mainline + every side-question node, own Q&A only).
 * - study_generate_note renders templates directly, or saves model-written content as a note version.
 * @param ctx - Preset-scoped Host context.
 * @param service - Study service.
 * @returns Disposer.
 */
export function registerStudyNoteTool(ctx: Context, service: StudyService): () => void {
  const disposeRead = ctx.tools.register({
    name: "study_read_tree",
    description:
      "Read the complete study session tree for the current conversation: the mainline turns plus every side-question node "
      + "with its own Q&A. Use this before organizing or summarizing what the user has learned, so the note covers every branch.",
    parameters: { type: "object", properties: {} },
    output: {
      schema: { type: "object" },
      render: (_args: unknown, value: unknown) => [{ type: "text" as const, text: JSON.stringify(value) }],
    },
    execute: async (_args: unknown, exec: ToolRunContext) => {
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) throw new Error("study_read_tree requires a session context")
      return service.readTreeCorpus(String(sessionId))
    },
  } as never)
  const disposeNote = ctx.tools.register({
    name: "study_generate_note",
    description:
      "Create a note version for the current learning session tree and write note.md/note.html into the workspace. "
      + "Pass content with the Markdown you wrote to save it as the note; omit content to render directly from templates "
      + "(mode=direct) or ask the default model once (mode=agent).",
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
    output: {
      schema: { type: "object" },
      render: (_args: unknown, value: unknown) => [{ type: "text" as const, text: JSON.stringify(value) }],
    },
    execute: async (args: unknown, exec: ToolRunContext) => {
      const input = (args ?? {}) as ToolArgs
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
  } as never)
  return () => { disposeRead(); disposeNote() }
}