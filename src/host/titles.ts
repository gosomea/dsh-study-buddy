/** Model-generated DSH session titles for side-question nodes (native session/title events). */
import type { Context } from "@deepseek-ai/cordis"
import type { Session, SessionEvent } from "@deepseek-ai/dsh-session"
import type {} from "@deepseek-ai/dsh-llm"
import { BlockAssembler, createUserMessage } from "@deepseek-ai/dsh-llm"
import { normalizeGeneratedTitle } from "../core/node-title.ts"

declare module "@deepseek-ai/dsh-llm/types" {
  interface LlmRequestPurposeMap {
    'study-title': true
  }
}

/** Inputs for one generated node title. */
export interface NodeTitleInput {
  /** First own human question with study-reference tags already stripped. */
  question: string
  /** First own final answer, as a topic hint. */
  answer?: string | undefined
}

/** Build the one-shot title prompt. */
export function buildTitlePrompt(input: NodeTitleInput): string {
  const lines = [
    '请为下面这段学习侧问对话拟一个简短的中文标题，概括它要解决的问题。',
    '要求：不超过 20 个汉字，只输出标题本身，不要引号、序号或解释。',
    '',
    `问题：${input.question.slice(0, 1200)}`,
  ]
  if (input.answer !== undefined && input.answer.trim() !== '') lines.push(`回答摘要：${input.answer.slice(0, 600)}`)
  return lines.join('\n')
}

/** Whether a logged event is an own (post-fork) human prompt that should start title generation. */
export function isOwnHumanPrompt(
  session: Pick<Session, 'inheritedEventCount'>,
  event: Pick<SessionEvent, 'type' | 'seq' | 'data'>,
): boolean {
  if (event.type !== 'user/message') return false
  if (event.seq < session.inheritedEventCount) return false
  const source = (event.data as { source?: { kind?: unknown } } | undefined)?.source
  return source?.kind === 'user'
}

/** Generate one short title with the session's request route (else the default model). */
export async function generateNodeTitle(ctx: Context, session: Session, input: NodeTitleInput): Promise<string | undefined> {
  const llm = ctx.get('llm')
  if (llm === undefined) return undefined
  const route = session.requestHeader()?.config ?? ctx.get('agentDefaultModel')?.currentSelection()
  if (route === undefined) return undefined
  const signal = AbortSignal.timeout(20_000)
  const call = await llm.prepareCall({ provider: route.provider, model: route.model, maxTokens: 96 }, signal)
  const assembler = new BlockAssembler()
  for await (const chunk of call.stream({
    ...call.config,
    messages: [createUserMessage({ content: [{ type: 'text', text: buildTitlePrompt(input) }], source: { kind: 'user' } })],
    signal,
    purpose: 'study-title',
  })) {
    assembler.push(chunk)
  }
  const text = assembler.blocks()
    .filter(block => block.type === 'text')
    .map(block => (block.type === 'text' ? block.text : ''))
    .join('')
  const title = normalizeGeneratedTitle(text)
  return title === '' ? undefined : title
}
