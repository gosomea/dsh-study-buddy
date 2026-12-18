/** dsh-study-buddy Host plugin: session trees, nested side-question forks, template notes, study preset + note tool. */
import type { Context } from "@deepseek-ai/cordis"
import type {} from "@deepseek-ai/dsh-host-webserver"
import type {} from "@deepseek-ai/dsh-api-session-controller"
import type {} from "@deepseek-ai/dsh-session-query"
import type {} from "@deepseek-ai/dsh-workspace"
import type {} from "@deepseek-ai/dsh-agent"
import type {} from "@deepseek-ai/dsh-tools"
import type {} from "@deepseek-ai/dsh-system-prompt"
import { resolveConfig } from "./config.ts"
import type { StudyBuddyConfig } from "./config.ts"
import { registerStudyRoutes } from "./host/routes.ts"
import { StudyService } from "./host/service.ts"
import { provideStudyService, clearStudyService } from "./host/preset.ts"
import { workspaceRootOfPath, workspaceRootOfSession } from "./host/workspace.ts"

export { Config } from "./config.ts"
export type { StudyBuddyConfig } from "./config.ts"
export { StudyService } from "./host/service.ts"
export type { StudyAnchor, StudyNode, StudyTree, StudyTreeView, StudyNodeView, StudyCorpus } from "./contract/types.ts"

export const name = "study-buddy"

/** Required Host services. Optional services are read with ctx.get(). */
export const inject = ["webServer", "sessionController", "sessionQuery", "workspaceRegistry", "agents", "tools", "systemPrompt"]

/**
 * Activate the Host plugin.
 * @param ctx - Host context.
 * @param config - User configuration.
 */
export function apply(ctx: Context, config: Partial<Record<keyof StudyBuddyConfig, unknown>> = {}): void {
  const resolved = resolveConfig(config as Partial<StudyBuddyConfig>)
  const service = new StudyService(ctx, resolved, async (sessionId) => {
    return workspaceRootOfSession(ctx, sessionId)
  })
  ctx.effect(() => registerStudyRoutes(ctx.webServer, service), "study-buddy: routes")
  // Generate a native DSH session title when a side node receives its own first prompt.
  ctx.effect(() => ctx.on("session/event", (session, event) => { service.onSessionEvent(session, event) }), "study-buddy: node titles")
  // Provide the service to the declaratively-registered Study preset content plugin.
  provideStudyService(service)
  ctx.effect(() => () => { clearStudyService(service) }, "study-buddy: reset service")
  void workspaceRootOfPath
}
