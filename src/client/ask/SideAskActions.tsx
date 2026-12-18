/** Side-ask entry actions on native Chat: the per-turn assistant action menu. */
import { useState } from "react"
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { ISessions } from "@deepseek-ai/dsh-api-session-controller/client"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import { IconNewChatOutlineMedium, Menu, Tooltip } from "@deepseek-ai/dsh-client-ui-primitives/client"
import type { BuddyShared } from "../buddy/BuddyPage.tsx"
import { studyApi } from "../api.ts"
import { captureReference } from "../references.tsx"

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

/** Find the node within the tree that owns the given session. */
function nodeOf(tree: { nodes: { id: string; sessionId: string }[]; rootNodeId: string }, sessionId: string): { id: string; sessionId: string } | undefined {
  return tree.nodes.find(n => n.sessionId === sessionId) as { id: string; sessionId: string } | undefined
}

/**
 * Resolve the turn number and answer seq for one finalized assistant message in the current
 * Chat snapshot (the turn-tail closing node carries both messageId and seq).
 */
function anchorOf(snapshot: unknown, messageId: string | undefined): { turn: number; seq: number; text: string } | undefined {
  if (messageId === undefined || snapshot === null || typeof snapshot !== "object") return undefined
  const nodes = (snapshot as { nodes?: { values?: () => Iterable<unknown> } }).nodes
  if (nodes?.values === undefined) return undefined
  for (const node of nodes.values()) {
    const data = (node as { data?: { turn?: number; closing?: { finalNode?: { messageId?: string; seq?: number; blocks?: readonly { kind?: string; text?: string }[] }; blocks?: readonly { kind?: string; text?: string }[] } } }).data
    const final = data?.closing?.finalNode
    if (final?.messageId === messageId && typeof final.seq === "number") {
      const blocks: readonly { kind?: string; text?: string }[] = final.blocks ?? data?.closing?.blocks ?? []
      const text = blocks.filter(b => b.kind === "text").map(b => b.text ?? "").join("\n")
      return { turn: data?.turn ?? 1, seq: final.seq, text }
    }
  }
  return undefined
}

/** Extract the seq/turn for one message from the session Chat snapshot via useChat. */
export function useMessageAnchor(
  useChat: ((selector: (snapshot: unknown) => unknown) => unknown) | undefined,
  messageId: string | undefined,
): { turn: number; seq: number; text: string } | undefined {
  if (useChat === undefined || messageId === undefined) return undefined
  return useChat(snapshot => anchorOf(snapshot, messageId)) as { turn: number; seq: number; text: string } | undefined
}

interface AskContext {
  shared: BuddyShared
  currentSessionId: string
  anchor: { turn: number; seq: number; text: string } | undefined
  quote: string | undefined
  messageId: string | undefined
}

/** Build the StudyReference for this ask (selection or whole turn). */
function referenceFor(input: AskContext, anchor: { turn: number; seq: number; text: string }): import("../../core/references.ts").StudyReference {
  if (input.quote !== undefined && input.quote.trim() !== "" && input.messageId !== undefined) {
    return captureReference({ sessionId: input.currentSessionId, messageId: input.messageId, sourceSeq: anchor.seq, quote: input.quote.trim() })
  }
  return {
    parentSessionId: input.currentSessionId,
    sourceMessageId: input.messageId ?? `turn-${String(anchor.turn)}`,
    sourceSeq: anchor.seq,
    sourceKind: "turn",
    quote: "",
  }
}

/** Create a new side-question node forked from the current session at the anchor. */
async function createSideAsk(input: AskContext, anchor: { turn: number; seq: number; text: string } | undefined): Promise<void> {
  const { shared, currentSessionId, quote, messageId } = input
  const rootSession = rootSessionOf(shared.ctx, currentSessionId)
  const tree = await studyApi.readTree(rootSession)
  const ownNode = nodeOf(tree.tree, currentSessionId)
  const parentNodeId = ownNode?.id ?? tree.tree.rootNodeId
  let resolved = anchor
  if (resolved === undefined) {
    const parentSession = tree.tree.nodes.find(n => n.id === parentNodeId)?.sessionId ?? rootSession
    const mainline = await studyApi.mainline(String(parentSession))
    const last = mainline.turns.at(-1)
    if (last === undefined) { shared.toast.show("还没有已完成的回答可以侧问。"); return }
    resolved = { turn: last.turn, seq: last.seq, text: last.answer ?? "" }
  }
  const ref = referenceFor(input, resolved)
  const created = await studyApi.createNode(rootSession, {
    parentNodeId,
    anchor: { kind: quote === undefined ? "turn" : "quote", turn: resolved.turn, seq: resolved.seq, ...(quote === undefined ? {} : { quote }) },
    requestKey: `ask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...(quote === undefined ? {} : { title: quote.slice(0, 60) }),
  })
  shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
  shared.sideAskTarget.set(created.node.id, ref)
  shared.revision.bump()
  shared.toast.show("已创建侧问节点", "success")
  void messageId
}

/** Append the selected passage as a reference chip into the active side-question node composer. */
async function appendToActiveNode(input: AskContext, anchor: { turn: number; seq: number; text: string } | undefined): Promise<boolean> {
  const { shared, currentSessionId, quote, messageId } = input
  const rootSession = rootSessionOf(shared.ctx, currentSessionId)
  const tree = await studyApi.readTree(rootSession)
  const active = shared.sideAskTarget.getActiveNode()
  const target = active === undefined ? undefined : tree.nodes[active.nodeId]
  if (target === undefined) { shared.toast.show("右侧没有激活的侧问，先新建一个侧问。"); return false }
  let resolved = anchor
  if (resolved === undefined) {
    const parentSession = tree.tree.nodes.find(n => n.id === (nodeOf(tree.tree, currentSessionId)?.id ?? tree.tree.rootNodeId))?.sessionId ?? rootSession
    const mainline = await studyApi.mainline(String(parentSession))
    const last = mainline.turns.at(-1)
    if (last === undefined) { shared.toast.show("还没有已完成的回答可以追加。"); return false }
    resolved = { turn: last.turn, seq: last.seq, text: last.answer ?? "" }
  }
  const ref = referenceFor({ ...input, messageId: messageId ?? `turn-${String(resolved.turn)}` }, resolved)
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
  const anchor = useMessageAnchor(props.useChat as never, props.messageId)
  const [open, setOpen] = useState(false)
  const active = shared.sideAskTarget.getActiveNode()
  const run = async (action: "new" | "append"): Promise<void> => {
    setOpen(false)
    try {
      const input: AskContext = { shared, currentSessionId: sessionId, anchor, quote: undefined, messageId: String(props.messageId) }
      if (action === "append") await appendToActiveNode(input, anchor)
      else await createSideAsk(input, anchor)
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


