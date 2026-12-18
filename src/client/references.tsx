/** Study reference rendering: parse <study_reference> tags in user messages and jump back to the source. */
import type { Context } from "@deepseek-ai/cordis"
import type { SessionId, SessionSeq } from "@deepseek-ai/dsh-session/types"
import type { UserTextNodeProps, UserTextRule } from "@deepseek-ai/dsh-client-ui-conversation/client"
import type { InputTriggerServiceContract } from "@deepseek-ai/dsh-client-ui-input-trigger/client"
import type {} from "@deepseek-ai/dsh-client-ui-workspace/client"
import { ReferenceChip } from "@deepseek-ai/dsh-client-ui-primitives/client"
import { inputActionsFor } from "./input-bridge.tsx"
import { createSourceHighlighter, installSourceHighlightCss, sourceRange } from "./source-highlight.ts"
import { parseStudyReference, studyReferenceLabel, studyReferenceWire, studyReferenceQuestion, type StudyReference } from "../core/references.ts"
import type { BuddyShared } from "./buddy/BuddyPage.tsx"
import { studyApi } from "./api.ts"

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
  sourceTurn?: number
  quote: string
  textOffset?: number
}): StudyReference {
  return {
    parentSessionId: input.sessionId,
    sourceMessageId: input.messageId,
    sourceSeq: input.sourceSeq,
    ...(input.sourceTurn === undefined ? {} : { sourceTurn: input.sourceTurn }),
    sourceKind: "selection",
    quote: input.quote,
    ...(input.textOffset === undefined ? {} : { textOffset: input.textOffset }),
  }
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

/** Rows of one turn rendered by the main conversation surface (never the embedded study chat). */
function turnRows(anchor: HTMLElement): HTMLElement[] {
  const turn = anchor.dataset.chatTurn
  if (turn === undefined || turn === "") return [anchor]
  const surface = anchor.closest<HTMLElement>("[data-conversation-session]") ?? document
  return [...surface.querySelectorAll<HTMLElement>(`[data-chat-turn="${turn}"]`)]
    .filter(row => row.closest("[data-study-embedded]") === null
      && row.parentElement?.closest<HTMLElement>("[data-chat-turn]")?.dataset.chatTurn !== turn)
}

/** Find the rendered assistant row that owns one durable message (via registered sources). */
function rowForMessage(ctx: Context, reference: StudyReference, surface: ParentNode, shared?: BuddyShared): HTMLElement | undefined {
  const rows = [...surface.querySelectorAll<HTMLElement>('[data-chat-flow-kind="assistant"], [data-chat-flow-kind="assistant-step"]')]
    .filter(row => row.closest("[data-study-embedded]") === null)
  if (shared !== undefined) {
    const hit = rows.find(row => {
      const resolved = shared.assistantSources.resolve(row)
      return resolved !== undefined && resolved.source.messageId === reference.sourceMessageId
    })
    if (hit !== undefined) return hit
  }
  void ctx
  return undefined
}

/** Locate the rendered row + highlight for one reference; resolves after highlight or timeout. */
async function revealInSurface(ctx: Context, reference: StudyReference, sessionId: string, shared?: BuddyShared): Promise<boolean> {
  const highlighter = createSourceHighlighter()
  highlighter.clear()
  const deadline = Date.now() + 10000
  return await new Promise<boolean>(resolve => {
    let timer: ReturnType<typeof setTimeout>
    const observer = new MutationObserver(locate)
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) return
      settled = true
      observer.disconnect()
      clearTimeout(timer)
      resolve(ok)
    }
    function locate(): void {
      const surfaces = [...document.querySelectorAll<HTMLElement>("[data-conversation-session]")]
      const surface = surfaces.find(el => el.dataset.conversationSession === sessionId && el.closest("[data-study-embedded]") === null) ?? document
      const row = rowForMessage(ctx, reference, surface, shared)
      if (reference.sourceKind === "selection") {
        // Prefer the registered assistant source; fall back to the source turn's rendered rows
        // (anchor-derived references carry no durable messageId yet).
        const candidates = row !== undefined
          ? [row]
          : [...surface.querySelectorAll<HTMLElement>(`[data-chat-turn="${String(reference.sourceTurn ?? 1)}"]`)]
            .filter(el => el.closest("[data-study-embedded]") === null
              && (el.dataset.chatFlowKind === "assistant" || el.dataset.chatFlowKind === "assistant-step"))
        let matched = false
        for (const candidate of candidates) {
          const range = sourceRange(candidate, reference.quote, reference.textOffset)
          if (range === undefined) continue
          highlighter.selection(range, candidate)
          matched = true
          break
        }
        if (!matched) return
        finish(true)
        return
      }
      const anchors = [...surface.querySelectorAll<HTMLElement>(`[data-chat-turn="${String(reference.sourceTurn ?? 1)}"]`)]
        .filter(el => el.closest("[data-study-embedded]") === null)
      const anchor = anchors.find(el => el.dataset.chatFlowKind === "user") ?? anchors[0]
      if (anchor === undefined) return
      highlighter.turn(turnRows(anchor))
      finish(true)
    }
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-chat-turn", "data-chat-flow-kind"] })
    timer = setTimeout(() => finish(false), Math.max(0, deadline - Date.now()))
    locate()
  })
}

/** Reveal the source passage/turn of one reference: main conversation, or the side node's embedded chat. */
export async function revealStudySource(ctx: Context, reference: StudyReference, shared?: BuddyShared): Promise<void> {
  const sourceSession = reference.parentSessionId
  const rootSession = rootSessionOf(ctx, sourceSession)
  if (sourceSession !== rootSession) {
    // The source lives in a side-question node rendered only inside the Buddy panel.
    const ref = await readTreeNodeForSession(ctx, sourceSession, rootSession)
    if (ref !== undefined && shared !== undefined) {
      shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
      shared.sideAskTarget.focusNode(ref.nodeId)
      shared.revision.bump()
      await new Promise<void>(resolve => setTimeout(resolve, 400))
      const ok = await revealInSurface(ctx, reference, sourceSession, shared)
      if (!ok) shared.toast.show("未能定位到来源选文，请打开该侧问查看")
      return
    }
  }
  const uiWorkspace = ctx.get("uiWorkspace") as { openSession?: (target: string) => void } | undefined
  uiWorkspace?.openSession?.(rootSession)
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  const ok = await revealInSurface(ctx, reference, rootSession, shared)
  if (!ok) {
    if (shared !== undefined) shared.toast.show(reference.sourceKind === "selection" ? "无法在来源消息中唯一定位这段选文" : "来源回合未显示，请重试")
  }
}

/** Find a tree node whose session is the given side session (best effort via the HTTP tree API). */
async function readTreeNodeForSession(ctx: Context, sideSessionId: string, rootSessionId: string): Promise<{ nodeId: string } | undefined> {
  try {
    const tree = await studyApi.readTree(rootSessionId)
    const node = tree.tree.nodes.find(item => item.sessionId === sideSessionId)
    return node === undefined ? undefined : { nodeId: node.id }
  } catch {
    void ctx
    return undefined
  }
}

/** Register the reference user-text rule, chip renderer, and input-trigger codec. */
export function registerStudyReferences(ctx: Context, shared: BuddyShared): () => void {
  const disposeCss = installSourceHighlightCss()
  const rule = ctx.uiConversation.userText.register(studyReferenceRule)
  const chip = ctx.slots.inject("conversation.user.text.node", () => ctx.slots.register({
    name: "conversation.user.text.node",
    key: STUDY_REF_SOURCE,
  }, function StudyReferenceChip({ node, interactive }: UserTextNodeProps<typeof STUDY_REF_SOURCE>) {
    const data = node.data
    return <ReferenceChip appearance="session" label={studyReferenceLabel(data)} title={data.quote || "回到来源回合"}
      {...(interactive ? { onActivate: () => { void revealStudySource(ctx, data, shared) } } : {})} />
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
      try { void revealStudySource(ctx, parseStudyReference(JSON.parse(ref.ref)), shared) } catch { return false }
      return true
    },
  })
  return () => { disposeCss(); rule(); chip(); disposeTrigger?.() }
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
