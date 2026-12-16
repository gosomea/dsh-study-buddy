/** Workspace root resolution for Host routes. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-workspace'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-session-query'

/**
 * Resolve the workspace root for a Session from the Session Controller snapshot.
 * @param ctx - Host context.
 * @param sessionId - Main conversation identity.
 * @returns Absolute workspace root, or undefined when unknown.
 */
export async function workspaceRootOfSession(ctx: Context, sessionId: string): Promise<string | undefined> {
  try {
    const observation = await ctx.sessionQuery.observeSession(sessionId as never)
    try {
      const cwd = (observation.header as { cwd?: string }).cwd
      if (typeof cwd === 'string' && cwd !== '') return cwd
    } finally {
      observation[Symbol.dispose]?.()
    }
  } catch {
    // fall through to the workspace registry
  }
  const list = ctx.workspaceRegistry.list()
  const owner = list.find(workspace => workspace.sessionIds.includes(sessionId as never))
  return owner?.path
}

/**
 * Resolve an explicit workspace root from the registry by directory path.
 * @param ctx - Host context.
 * @param path - Absolute directory path.
 * @returns Matching workspace directory, or undefined.
 */
export function workspaceRootOfPath(ctx: Context, path: string): string | undefined {
  return ctx.workspaceRegistry.list().find(workspace => workspace.path === path)?.path
}