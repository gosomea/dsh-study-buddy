/** study_generate_note tool: let the Study preset generate notes from the session tree in the main conversation. */
import type { Context } from "@deepseek-ai/cordis"
import type { Agent } from "@deepseek-ai/dsh-agent"
import type { ToolRunContext } from "@deepseek-ai/dsh-tools"
import type { StudyService } from "./service.ts"

interface ToolArgs {
  mode?: "direct" | "agent"
  includeAll?: boolean
}

/**
 * Register the study_generate_note tool on the Study preset. The tool reads the
 * current session tree and writes a Markdown/HTML note version into the workspace.
 * @param ctx - Preset-scoped Host context.
 * @param service - Study service.
 * @returns Disposer.
 */
export function registerStudyNoteTool(ctx: Context, service: StudyService): () => void {
  return ctx.tools.register({
    name: "study_generate_note",
    description:
      "Generate a study note from the current learning session tree. Use this when the user asks to organize, "
      + "summarize, or export what they learned (including all side-question branches) into a Markdown/HTML note. "
      + "Reads every node of the session tree and writes note.md/note.html into the workspace.",
    parameters: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: ["direct", "agent"],
          description: "direct renders templates without a model (fast, offline); agent also asks the model to organize a lecture first.",
        },
        includeAll: {
          type: "boolean",
          description: "Include every node instead of only the ones marked for inclusion.",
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
      if (input.mode === "agent") {
        return service.generateAgent(String(sessionId), { includeAll })
      }
      return service.generateDirect(String(sessionId), { includeAll })
    },
  } as never)
}
