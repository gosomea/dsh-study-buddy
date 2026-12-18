/** Host adapter over DSH session services: read events/titles and create nested side-question forks. */
import { randomUUID } from "node:crypto"
import type { Context } from "@deepseek-ai/cordis"
import type { SessionId, SessionEvent } from "@deepseek-ai/dsh-session"
import { buildForkSeed, SessionLogOffset } from "@deepseek-ai/dsh-session"
import type { SessionSeq } from "@deepseek-ai/dsh-session"
import { brandString } from "@deepseek-ai/dsh-brand"
import type {} from "@deepseek-ai/dsh-session-query"
import type {} from "@deepseek-ai/dsh-api-session-controller"
import type {} from "@deepseek-ai/dsh-agent"
import type {} from "@deepseek-ai/dsh-agent-default-model"
import type {} from "@deepseek-ai/dsh-workspace"
import type { CorpusEvent } from "../core/corpus.ts"

/** Read a session's complete logical events as plain corpus events. */
export async function readSessionEvents(ctx: Context, sessionId: string): Promise<CorpusEvent[]> {
  const observation = await ctx.sessionQuery.observeSession(sessionId as SessionId)
  try {
    return observation.events.map(event => ({ seq: event.seq, type: event.type, data: event.data }))
  } finally {
    observation[Symbol.dispose]?.()
  }
}

/** Read the display title of a session, best effort. */
export async function readSessionTitle(ctx: Context, sessionId: string): Promise<string> {
  try {
    const snapshot = await ctx.sessionQuery.readTitle(sessionId as SessionId)
    if (snapshot !== undefined && snapshot.title !== "") return snapshot.title
  } catch {
    // title is best effort
  }
  return sessionId
}

/** Whether a session still exists, best effort. */
export async function sessionExists(ctx: Context, sessionId: string): Promise<boolean> {
  try {
    const observation = await ctx.sessionQuery.observeSession(sessionId as SessionId)
    observation[Symbol.dispose]?.()
    return true
  } catch {
    return false
  }
}

/**
 * Resolve the main conversation that owns a side-question node session. Side
 * sessions never nest in DSH (origin:'side' is one level below its main), but
 * the plugin's own nested forks chain parentSession through the tree depth.
 * @param ctx - Host context.
 * @param sessionId - Any conversation session id (main or side).
 * @returns The root (non-side) session id; the input itself when unknown.
 */
export async function resolveMainSessionId(ctx: Context, sessionId: string): Promise<string> {
  let cursor = sessionId
  const seen = new Set<string>()
  while (!seen.has(cursor)) {
    seen.add(cursor)
    try {
      const observation = await ctx.sessionQuery.observeSession(cursor as SessionId)
      try {
        const header = observation.header
        if (header.origin !== "side" || header.parentSession === undefined) return cursor
        cursor = String(header.parentSession)
      } finally {
        observation[Symbol.dispose]?.()
      }
    } catch {
      return cursor
    }
  }
  return cursor
}

/**
 * Create a nested side-question child session by forking its parent at an anchor seq.
 * The public sessionController.fork rejects side sources, so the fork is built
 * directly with agents.create + buildForkSeed, mirroring sidechat's forkSideConversation.
 * @param ctx - Host context.
 * @param input - Parent session, anchor boundary seq, and title for the child.
 * @returns The new child session id.
 */
export async function forkNestedSideSession(ctx: Context, input: {
  parentSessionId: string
  atSeq: number
  /** Explicit node title (organizer); ordinary side questions let DSH title generation fill it later. */
  title?: string
  /** Agent preset id to force instead of inheriting the parent's composition (e.g. 'study'). */
  agentPreset?: string
}): Promise<{ sessionId: string }> {
  const parentId = input.parentSessionId as SessionId
  const observation = await ctx.sessionQuery.observeSession(parentId)
  let childId: SessionId
  let workspaceId: string | undefined
  try {
    const header = observation.header
    const events = observation.events as readonly SessionEvent[]
    const boundary = input.atSeq as SessionSeq
    if (events[boundary]?.seq !== boundary) {
      throw new Error(`anchor event ${String(input.atSeq)} does not exist in session "${input.parentSessionId}"`)
    }
    const seed = buildForkSeed(events, boundary)
    childId = brandString<SessionId>(`session-${randomUUID()}`)
    const defaults = ctx.get("agentDefaultModel")
    const presets = ctx.get("agentPresets")
    // The fork seed carries the parent's permission knob events and model selections,
    // so the child inherits the main conversation's access policy, model, and
    // reasoning effort unless an explicit preset override is requested.
    const parentPreset = (observation.projections?.values as Record<string, string | undefined> | undefined)?.agentPreset
    const agentPreset = presets === undefined
      ? undefined
      : (await presets.resolve(input.agentPreset ?? parentPreset)).id
    await ctx.agents.create({
      sessionId: childId,
      seed,
      inheritedEventCount: SessionLogOffset(boundary + 1),
      parentSource: { sessionId: parentId, endSeq: SessionLogOffset(boundary + 1) },
      meta: {
        ...(header.cwd === undefined ? {} : { cwd: header.cwd }),
        isSeeded: true,
        origin: "side",
        parentSession: parentId,
        ...(agentPreset === undefined ? {} : { agentPreset }),
      },
      ...(defaults === undefined ? {} : {
        agentOptions: {
          get provider() { return defaults.currentSelection().provider },
          get model() { return defaults.currentSelection().model },
          get reasoningEffort() { return defaults.currentSelection().reasoningEffort },
        },
      }),
      setup: async (agentCtx, agent) => {
        agent.inbox.clear()
        if (presets !== undefined && agentPreset !== undefined) await presets.mount(agentCtx, agentPreset)
        const titles = agentCtx.get("sessionTitle")
        if (titles !== undefined && input.title !== undefined && input.title.trim() !== "") {
          try { titles.rename(agent.session, input.title) } catch { /* best effort */ }
        }
      },
    })
    workspaceId = ctx.workspaceRegistry.list().find(w => w.sessionIds.includes(parentId))?.id
  } finally {
    observation[Symbol.dispose]?.()
  }
  if (workspaceId !== undefined) {
    const workspace = ctx.workspaceRegistry.list().find(w => w.id === workspaceId)
    await workspace?.attachSession(childId)
  }
  return { sessionId: String(childId) }
}

/** Send one prompt to a session (used by the note tool / tests). */
export async function promptSession(ctx: Context, sessionId: string, text: string): Promise<void> {
  const controller = new AbortController()
  await ctx.sessionController.prompt({
    requestId: `study-${Date.now()}-${Math.random().toString(36).slice(2)}` as never,
    sessionId: sessionId as SessionId,
    mode: "queue",
    content: [{ type: "text", text }],
  }, controller.signal)
}
