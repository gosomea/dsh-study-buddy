/** Side-ask entry actions on native Chat: the per-turn assistant action menu. */
import { useEffect, useState, useSyncExternalStore } from "react"
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { ISessions } from "@deepseek-ai/dsh-api-session-controller/client"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import { IconNewChatOutlineMedium, Menu, Tooltip } from "@deepseek-ai/dsh-client-ui-primitives/client"
import type { BuddyShared } from "../buddy/BuddyPage.tsx"
import { studyApi } from "../api.ts"
import { captureReference } from "../references.tsx"
import { findAssistantSource, resolverFromSnapshot, type AssistantSource } from "../assistant-sources.ts"

/** Resolve the current main (non-side) session id from the session list snapshot. */
function rootSessionOf(ctx: BuddyShared["ctx"], sessionId: string): string {
  const list = (ctx.sessions as unknown as ISessions).list.getSnapshot()
  let cursor: string = sessionId
  const seen = new Set<string>()
  while (!seen.has(cursor)) {
    seen.add(cursor)
    const summary = list.byId[cursor as SessionId]
    if (summary === undefined) break
    if (summary.origin !== "side" && summary.origin !== "subagent") return cursor
    if (summary.parentId === undefined) break
    cursor = String(summary.parentId)
  }
  return sessionId
}

/** Extract the turn number for one message from the session Chat snapshot via useChat. */
export function useMessageTurn(
  useChat: ((selector: (snapshot: unknown) => unknown) => unknown) | undefined,
  messageId: string | undefined,
): { turn: number; source: AssistantSource } | undefined {
  if (useChat === undefined || messageId === undefined) return undefined
  return useChat(snapshot => {
    const source = findAssistantSource(snapshot, messageId)
    if (source === undefined) return undefined
    let turn: number | undefined
    const nodes = (snapshot as { nodes?: { values?: () => Iterable<unknown> } }).nodes
    if (nodes?.values !== undefined) {
      for (const node of nodes.values()) {
        const data = (node as { data?: { finalNode?: { messageId?: string }; turn?: number } }).data
        if (data?.finalNode?.messageId === messageId && typeof data.turn === "number") { turn = data.turn; break }
      }
    }
    return { turn: turn ?? 1, source }
  }) as { turn: number; source: AssistantSource } | undefined
}

/** Create a new side-question node forked from the current session at the anchor. */
async function createSideAsk(
  shared: BuddyShared,
  currentSessionId: string,
  anchor: { turn: number; source: AssistantSource } | undefined,
): Promise<void> {
  const rootSession = rootSessionOf(shared.ctx, currentSessionId)
  const tree = await studyApi.readTree(rootSession)
  const ownNode = tree.tree.nodes.find(n => n.sessionId === currentSessionId)
  const parentNodeId = ownNode?.id ?? tree.tree.rootNodeId
  let resolved = anchor
  if (resolved === undefined) {
    const mainline = await studyApi.mainline(currentSessionId)
    const last = mainline.turns.at(-1)
    if (last === undefined) { shared.toast.show("还没有已完成的回答可以侧问。"); return }
    resolved = { turn: last.turn, source: { messageId: "turn-" + String(last.turn), sourceSeq: last.seq, text: last.answer ?? "" } }
  }
  const ref = captureReference({ sessionId: currentSessionId, messageId: resolved.source.messageId, sourceSeq: resolved.source.sourceSeq, quote: resolved.source.text.slice(0, 200) })
  const created = await studyApi.createNode(rootSession, {
    parentNodeId,
    anchor: { kind: "turn", turn: resolved.turn, seq: resolved.source.sourceSeq },
    requestKey: `ask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  })
  shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
  shared.sideAskTarget.set(created.node.id, ref)
  shared.revision.bump()
  shared.toast.show("已创建侧问节点", "success")
}

/** Append the whole turn as a reference chip into the active side-question node composer. */
async function appendTurnToActiveNode(
  shared: BuddyShared,
  currentSessionId: string,
  anchor: { turn: number; source: AssistantSource } | undefined,
): Promise<boolean> {
  const rootSession = rootSessionOf(shared.ctx, currentSessionId)
  const tree = await studyApi.readTree(rootSession)
  const active = shared.sideAskTarget.getActiveNode()
  const target = active === undefined ? undefined : tree.nodes[active.nodeId]
  if (target === undefined) { shared.toast.show("右侧没有激活的侧问，先新建一个侧问。"); return false }
  let resolved = anchor
  if (resolved === undefined) {
    const mainline = await studyApi.mainline(currentSessionId)
    const last = mainline.turns.at(-1)
    if (last === undefined) { shared.toast.show("还没有已完成的回答可以追加。"); return false }
    resolved = { turn: last.turn, source: { messageId: "turn-" + String(last.turn), sourceSeq: last.seq, text: last.answer ?? "" } }
  }
  const ref = {
    parentSessionId: currentSessionId,
    sourceMessageId: resolved.source.messageId,
    sourceSeq: resolved.source.sourceSeq,
    sourceKind: "turn" as const,
    quote: "",
  }
  shared.pendingReference.set({ nodeId: target.id, sessionId: String(target.sessionId), reference: ref })
  shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
  shared.sideAskTarget.focusNode(target.id)
  shared.revision.bump()
  shared.toast.show("已追加引用到当前侧问", "success")
  return true
}

export function SideAskAction(props: PropsRuntime<"conversation.chat.assistant-actions"> & { shared: BuddyShared }) {
  const { shared } = props
  const sessionId = String(props.sessionId)
  const anchor = useMessageTurn(props.useChat as never, props.messageId)
  const [open, setOpen] = useState(false)
  const active = useSyncExternalStore(shared.sideAskTarget.subscribeActive, shared.sideAskTarget.getActiveNode)

  // Register this message's durable source so the selection overlay can map a rendered
  // assistant row back to its messageId/seq without a second Chat subscription.
  const snapshot = (props.useChat as never as ((selector: (s: unknown) => unknown) => unknown))?.(value => value)
  useEffect(() => {
    if (anchor === undefined) return
    return shared.assistantSources.add({
      sessionId,
      candidate: anchor.source,
      resolveRow: resolverFromSnapshot(snapshot),
    })
  }, [shared, sessionId, props.messageId, anchor?.source.sourceSeq, snapshot])

  const run = async (action: "new" | "append"): Promise<void> => {
    setOpen(false)
    try {
      if (action === "append") await appendTurnToActiveNode(shared, sessionId, anchor)
      else await createSideAsk(shared, sessionId, anchor)
    } catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
  }
  const trigger = (
    <Tooltip label="侧问这个回合" side="bottom">
      <button
        type="button"
        aria-label="侧问这个回合"
        aria-haspopup="menu"
        aria-expanded={open}
        // Match the native action row's icon button: 28px, transparent, tertiary glyph.
        style={{ display: "inline-flex", width: 28, height: 28, alignItems: "center", justifyContent: "center", padding: 6, border: 0, borderRadius: 28, color: "var(--dsw-alias-label-tertiary)", background: "transparent", cursor: "pointer" }}
        onPointerDown={event => { event.stopPropagation() }}
        onClick={event => { event.stopPropagation(); setOpen(value => !value) }}
      >
        <IconNewChatOutlineMedium />
      </button>
    </Tooltip>
  )
  return <Menu open={open} anchor={trigger} items={[
    ...(active === undefined ? [] : [{ id: "append", label: "追加到当前侧问" }]),
    { id: "new", label: "从此回合新建侧问" },
  ]} onClose={() => setOpen(false)} onSelect={(id) => { void run(id === "append" ? "append" : "new") }} compact side="top" portal />
}
