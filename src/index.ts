/** dsh-study-buddy Host plugin: study projects, learning maps, and template-based note generation. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-workspace'
import { resolveConfig } from './config.ts'
import type { StudyBuddyConfig } from './config.ts'
import { registerStudyRoutes } from './host/routes.ts'
import { StudyService } from './host/service.ts'
import { workspaceRootOfPath, workspaceRootOfSession } from './host/workspace.ts'

export { Config } from './config.ts'
export type { StudyBuddyConfig } from './config.ts'
export { StudyService } from './host/service.ts'
export type { StudyAnchor, StudyCard, StudyCorpus, StudyMap, StudyProject, StudyTreeDirectory } from './contract/types.ts'

export const name = 'study-buddy'

/** Required Host services. Optional services are read with ctx.get(). */
export const inject = ['webServer', 'sessionController', 'sessionQuery', 'workspaceRegistry']

/**
 * Activate the Host plugin.
 * @param ctx - Host context.
 * @param config - User configuration.
 */
export function apply(ctx: Context, config: Partial<Record<keyof StudyBuddyConfig, unknown>> = {}): void {
  const resolved = resolveConfig(config as Partial<StudyBuddyConfig>)
  const service = new StudyService(ctx, resolved, async (sessionId) => {
    const root = await workspaceRootOfSession(ctx, sessionId)
    return root
  })
  ctx.effect(() => registerStudyRoutes(ctx.webServer, service, async (workspace, sessionId) => {
    if (workspace !== undefined && workspace !== '') {
      const bySession = sessionId === undefined ? undefined : await workspaceRootOfSession(ctx, sessionId)
      if (bySession !== undefined) return bySession
      return workspaceRootOfPath(ctx, workspace)
    }
    if (sessionId !== undefined) return workspaceRootOfSession(ctx, sessionId)
    return undefined
  }), 'study-buddy: routes')
  ctx.effect(() => () => {
    // dispose any open service state; stores are file-backed and stateless
  }, 'study-buddy: state')
}