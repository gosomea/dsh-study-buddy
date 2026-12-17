/** Study reference rendering: parse <study_reference> tags in user messages and jump back to the source. */
import type { Context } from "@deepseek-ai/cordis"
import type { SessionId, SessionSeq } from "@deepseek-ai/dsh-session/types"
import type { UserTextNodeProps, UserTextRule } from "@deepseek-ai/dsh-client-ui-conversation/client"
import type { InputTriggerServiceContract } from "@deepseek-ai/dsh-client-ui-input-trigger/client"
import type {} from "@deepseek-ai/dsh-client-ui-workspace/client"
import { ReferenceChip } from "@deepseek-ai/dsh-client-ui-primitives/client"
import { inputActionsFor } from "./input-bridge.tsx"
import { parseStudyReference, studyReferenceLabel, studyReferenceWire, studyReferenceQuestion, type StudyReference } from "../core/references.ts"
import type { BuddyShared } from "./buddy/BuddyPage.tsx"

/** Reference source name shared by the user-text rule, the trigger source, and chips. */
export const STUDY_REF_SOURCE = "study-reference"

declare module "@deepseek-ai/dsh-client-ui-conversation/client" {
  interface UserTextDataMap { "study-reference": StudyReference }
}

/** Parse <study_reference>JSON</study_reference> tags into interactive chips. */
export const studyReferenceRule: UserTextRule<typeof STUDY_REF_SOURCE> = {
  id: STUDY_REF_SOURCE,
  order: -10,
  match(text, from) {
    const pattern = /<study_reference>([\s\S]*?)<\/study_reference>/g
    pattern.lastIndex = from
    for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
      try {
        return { id: STUDY_REF_SOURCE, start: m.index, end: m.index + m[0].length, data: parseStudyReference(JSON.parse(m[1] ?? "")) }
      } catch { /* Damaged tags stay visible as ordinary text. */ }
    }
    return undefined
  },
}

/** Capture one selection as a StudyReference of the message that renders it. */
export function captureReference(input: {
  sessionId: string
  messageId: string
  sourceSeq: number
  quote: string
}): StudyReference {
  return {
    parentSessionId: input.sessionId,
    sourceMessageId: input.messageId,
    sourceSeq: input.sourceSeq,
    sourceKind: "selection",
    quote: input.quote,
  }
}

/** Highlight a set of DOM rows briefly (turn flash). */
function flashRows(rows: readonly HTMLElement[]): void {
  for (const row of rows) {
    row.scrollIntoView({ block: "center", behavior: "smooth" })
    row.animate([{ backgroundColor: "color-mix(in srgb, var(--dsw-alias-border-selected) 35%, transparent)" }, { backgroundColor: "transparent" }], { duration: 1800 })
  }
}

/** Reveal the source turn or quoted passage in the main conversation (same page: opens its panel). */
export async function revealStudySource(ctx: Context, reference: StudyReference, targetSessionId?: string): Promise<void> {
  const rootSession = rootSessionOf(ctx, targetSessionId ?? reference.parentSessionId)
  const uiWorkspace = ctx.get("uiWorkspace") as { openSession?: (target: string) => void } | undefined
  uiWorkspace?.openSession?.(rootSession)
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  const surface = [...document.querySelectorAll<HTMLElement>("[data-conversation-session]")]
    .find(el => el.dataset.conversationSession === rootSession || el.closest("[data-chat-turn]") === null)
  const scope: ParentNode = surface ?? document
  const quote = reference.quote.trim()
  const assistantRows = [...scope.querySelectorAll<HTMLElement>("[data-chat-flow-kind=\"assistant\"], [data-chat-flow-kind=\"assistant-step\"]")]
  let hit: HTMLElement | undefined
  if (reference.sourceKind === "selection" && quote !== "") {
    hit = assistantRows.find(row => (row.innerText ?? "").replace(/\s+/g, " ").includes(quote.replace(/\s+/g, " ")))
  }
  if (hit === undefined) {
    const turnRows = [...scope.querySelectorAll<HTMLElement>(`[data-chat-turn="${String(reference.sourceSeq)}"]`)]
    hit = turnRows[0]
  }
  if (hit === undefined) hit = assistantRows[assistantRows.length - 1]
  if (hit !== undefined) flashRows([hit])
}

/** Resolve the main (non-side) session id from the session list snapshot. */
export function rootSessionOf(ctx: Context, sessionId: string): string {
  const sessions = ctx.get("sessions") as { list?: { getSnapshot?: () => { byId?: Record<string, { origin?: string; parentId?: string }> } } } | undefined
  const list = sessions?.list?.getSnapshot?.()
  let cursor = sessionId
  const seen = new Set<string>()
  while (list?.byId !== undefined && !seen.has(cursor)) {
    seen.add(cursor)
    const summary = list.byId[cursor]
    if (summary === undefined) break
    if (summary.origin !== "side" && summary.origin !== "subagent") return cursor
    if (summary.parentId === undefined) break
    cursor = String(summary.parentId)
  }
  return sessionId
}

/** Register the reference user-text rule, chip renderer, and input-trigger codec. */
export function registerStudyReferences(ctx: Context, shared: BuddyShared): () => void {
  const rule = ctx.uiConversation.userText.register(studyReferenceRule)
  const chip = ctx.slots.inject("conversation.user.text.node", () => ctx.slots.register({
    name: "conversation.user.text.node",
    key: STUDY_REF_SOURCE,
  }, function StudyReferenceChip({ node, interactive }: UserTextNodeProps<typeof STUDY_REF_SOURCE>) {
    const data = node.data
    return <ReferenceChip appearance="session" label={studyReferenceLabel(data)} title={data.quote || "回到来源回合"}
      {...(interactive ? { onActivate: () => { void revealStudySource(ctx, data) } } : {})} />
  }))
  const triggers = ctx.get("inputTriggers") as InputTriggerServiceContract | undefined
  const disposeTrigger = triggers?.registerSource({
    trigger: "@",
    name: STUDY_REF_SOURCE,
    order: 50,
    candidates: async () => [],
    onPick: () => undefined,
    codec: {
      clipboardText: ref => studyReferenceLabel(parseStudyReference(JSON.parse(ref))),
      serialize: async (ref, signal) => { void signal; return studyReferenceWire(parseStudyReference(JSON.parse(ref)), "") },
    },
    openReference: (_session, ref) => {
      try { void revealStudySource(ctx, parseStudyReference(JSON.parse(ref.ref))) } catch { return false }
      return true
    },
  })
  void shared
  return () => { rule(); chip(); disposeTrigger?.() }
}

export { studyReferenceQuestion }
export type { StudyReference }

/** Insert one reference chip into the composer of a session that is currently retained. */
export async function insertReferenceForSession(ctx: Context, sessionId: string, reference: StudyReference): Promise<void> {
  const bindingCtx = await retainedBindingContext(ctx, sessionId)
  if (bindingCtx === undefined) throw new Error("目标会话未打开，无法追加引用")
  const input = ctx.conversation.input.for(bindingCtx)
  const actions = await inputActionsFor(sessionId)
  const span = actions.captureInsertion()
  const label = studyReferenceLabel(reference)
  if (!input.insertReference({ source: STUDY_REF_SOURCE, ref: JSON.stringify(reference), label, appearance: "session", clipboardText: label }, { ...span, start: span.end })) {
    throw new Error("输入框正忙，引用未添加，请重试")
  }
  actions.persistDraft()
  input.focus()
}

/** Retain the target session briefly to resolve its scoped Context for input access. */
async function retainedBindingContext(ctx: Context, sessionId: string): Promise<Context | undefined> {
  const sessions = ctx.get("sessions") as {
    using?: (target: unknown, options: { source: string }, op: (ref: { ready: Promise<{ ctx?: Context }>; release?: () => void }) => Promise<void>) => Promise<void>
  } | undefined
  let result: Context | undefined
  const using = sessions?.using
  if (using === undefined) return undefined
  await using.call(sessions, sessionId, { source: "studyBuddy" }, async ref => {
    const binding = await ref.ready
    result = (binding as { ctx?: Context }).ctx
  })
  return result
}
