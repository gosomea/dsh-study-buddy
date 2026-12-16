/** Agent note path: render the prompt template, call the configured default model once, validate anchor markers, and return lecture markdown. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-agent-default-model'

declare module '@deepseek-ai/dsh-llm/types' {
  interface LlmRequestPurposeMap {
    'study-note': true
  }
}
import { BlockAssembler, createUserMessage } from '@deepseek-ai/dsh-llm'
import type { StudyCorpus } from '../contract/types.ts'
import { collectAnchors } from '../core/anchors.ts'
import { compileTemplate } from '../core/templates.ts'

export interface AgentNoteResult {
  source: string
  warnings: string[]
  model: { provider: string; model: string }
}

/**
 * Ask the default model to turn a corpus into lecture markdown using the user-editable prompt template.
 * The model route is the profile's default selection; the call is an auxiliary one-shot request.
 * @param ctx - Host context; llm and agentDefaultModel are optional services.
 * @param corpus - Learning material.
 * @param promptTemplate - prompt.md template source.
 * @param signal - Cancellation.
 * @returns Markdown source with anchor markers and warnings for unknown markers.
 */
export async function generateAgentSource(
  ctx: Context,
  corpus: StudyCorpus,
  promptTemplate: string,
  signal?: AbortSignal,
): Promise<AgentNoteResult> {
  const llm = ctx.get('llm')
  const defaultModel = ctx.get('agentDefaultModel')
  if (llm === undefined || defaultModel === undefined) {
    throw new Error('agent note path needs the llm and agent-default-model services')
  }
  const { provider, model } = defaultModel.currentSelection()
  const input = compileTemplate('prompt.md', promptTemplate)({ corpus: JSON.stringify(corpus, null, 2), topic: corpus.topic })
  const call = await llm.prepareCall({ provider, model, maxTokens: 4096 }, signal)
  const assembler = new BlockAssembler()
  for await (const chunk of call.stream({
    ...call.config,
    messages: [createUserMessage({ content: [{ type: 'text', text: input }], source: { kind: 'user' } })],
    signal: signal ?? new AbortController().signal,
    purpose: 'study-note',
  })) {
    assembler.push(chunk)
  }
  const text = assembler.blocks()
    .filter(block => block.type === 'text')
    .map(block => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim()
  if (text === '') throw new Error('agent returned no text')
  const anchors = collectAnchors(text)
  const warnings: string[] = []
  const turnNumbers = new Set(corpus.main.turns.map(turn => turn.turn))
  const cardIds = new Set(corpus.cards.map(card => card.nodeId))
  for (const turn of anchors.turns) if (!turnNumbers.has(turn)) warnings.push(`unknown turn anchor: ${turn}`)
  for (const card of anchors.cards) if (!cardIds.has(card)) warnings.push(`unknown card anchor: ${card}`)
  return { source: text, warnings, model: { provider, model } }
}
