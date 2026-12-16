/** Host adapter over DSH session services: read events, fork/create side-question threads, prompt them. */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type { CorpusEvent } from '../core/corpus.ts'

/**
 * Read a session's complete logical events as plain corpus events.
 * @param ctx - Host context exposing sessionQuery.
 * @param sessionId - Session identity.
 * @returns Ordered events with their seq and type.
 */
export async function readSessionEvents(ctx: Context, sessionId: string): Promise<CorpusEvent[]> {
  const observation = await ctx.sessionQuery.observeSession(sessionId as SessionId)
  try {
    const events = observation.events
    return events.map(event => ({ seq: event.seq, type: event.type, data: event.data }))
  } finally {
    observation[Symbol.dispose]?.()
  }
}

/** Read the display title of a session, best effort. */
export async function readSessionTitle(ctx: Context, sessionId: string): Promise<string> {
  try {
    const snapshot = await ctx.sessionQuery.readTitle(sessionId as SessionId)
    if (snapshot !== undefined && snapshot.title !== '') return snapshot.title
  } catch {
    // title is best effort
  }
  return sessionId
}

/**
 * Create a side-question thread.
 * - fork: fork the main session at the anchor event seq.
 * - summary/reference: create an independent session in the same cwd and seed it with a context message.
 * @param ctx - Host context.
 * @param input - Main session, anchor seq, mode, and first question.
 * @returns New session identity.
 */
export async function createSideThread(ctx: Context, input: {
  mainSessionId: string
  atSeq?: number
  mode: 'fork' | 'summary' | 'reference'
  cwd?: string
  question: string
  contextText?: string
}): Promise<{ sessionId: string }> {
  if (input.mode === 'fork' && input.atSeq !== undefined) {
    const value = await ctx.sessionController.fork({
      sessionId: input.mainSessionId as SessionId,
      atSeq: input.atSeq,
      origin: 'side',
    })
    const sessionId = String(value.sessionId)
    await promptSession(ctx, sessionId, input.question)
    return { sessionId }
  }
  const created = await ctx.sessionController.create(
    input.cwd === undefined ? {} : { cwd: input.cwd },
  )
  const sessionId = String(created.sessionId)
  const text = input.contextText === undefined ? input.question : `${input.contextText}\n\n${input.question}`
  await promptSession(ctx, sessionId, text)
  return { sessionId }
}

/**
 * Send one prompt to a session.
 * @param ctx - Host context.
 * @param sessionId - Session identity.
 * @param text - Prompt text.
 */
export async function promptSession(ctx: Context, sessionId: string, text: string): Promise<void> {
  const controller = new AbortController()
  await ctx.sessionController.prompt({
    requestId: `study-${Date.now()}-${Math.random().toString(36).slice(2)}` as never,
    sessionId: sessionId as SessionId,
    mode: 'queue',
    content: [{ type: 'text', text }],
  }, controller.signal)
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