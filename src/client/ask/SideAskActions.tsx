/** Side-ask entry actions on native Chat: assistant-actions and selection-actions. */
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { ISessions } from "@deepseek-ai/dsh-api-session-controller/client"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { BuddyShared } from "../buddy/BuddyPage.tsx"
import { studyApi } from "../api.ts"
import { IconAsk } from "../icons.tsx"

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
function nodeOf(tree: { nodes: { id: string; sessionId: string }[]; rootNodeId: string }, sessionId: string): { id: string; sessionId: string; anchor?: { turn: number; seq: number } } | undefined {
  return tree.nodes.find(n => n.sessionId === sessionId) as { id: string; sessionId: string; anchor?: { turn: number; seq: number } } | undefined
}

/**
 * Resolve the turn number and answer seq for one finalized assistant message in the current
 * Chat snapshot (the turn-tail closing node carries both messageId and seq).
 */
function anchorOf(snapshot: unknown, messageId: string | undefined): { turn: number; seq: number } | undefined {
  if (messageId === undefined || snapshot === null || typeof snapshot !== "object") return undefined
  const nodes = (snapshot as { nodes?: { values?: () => Iterable<unknown> } }).nodes
  if (nodes?.values === undefined) return undefined
  for (const node of nodes.values()) {
    const data = (node as { data?: { turn?: number; closing?: { finalNode?: { messageId?: string; seq?: number } } } }).data
    if (data?.closing?.finalNode?.messageId === messageId && typeof data.closing.finalNode.seq === "number") {
      return { turn: data.turn ?? 1, seq: data.closing.finalNode.seq }
    }
  }
  return undefined
}

async function createSideAsk(
  shared: BuddyShared,
  currentSessionId: string,
  anchor: { turn: number; seq: number } | undefined,
  quote: string | undefined,
): Promise<void> {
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
    resolved = { turn: last.turn, seq: last.seq }
  }
  const created = await studyApi.createNode(rootSession, {
    parentNodeId,
    anchor: { kind: quote === undefined ? "turn" : "quote", turn: resolved.turn, seq: resolved.seq, ...(quote === undefined ? {} : { quote }) },
    requestKey: `ask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...(quote === undefined ? {} : { title: quote.slice(0, 60) }),
  })
  shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
  shared.sideAskTarget.set(created.node.id)
  shared.revision.bump()
  shared.toast.show("已创建侧问节点", "success")
}

/** Extract the seq/turn for one message from the session Chat snapshot via useChat. */
export function useMessageAnchor(useChat: ((selector: (snapshot: unknown) => unknown) => unknown) | undefined, messageId: string | undefined): { turn: number; seq: number } | undefined {
  if (useChat === undefined || messageId === undefined) return undefined
  return useChat(snapshot => anchorOf(snapshot, messageId)) as { turn: number; seq: number } | undefined
}

export function SideAskAction(props: PropsRuntime<"conversation.chat.assistant-actions"> & { shared: BuddyShared }) {
  const { shared } = props
  const sessionId = String(props.sessionId)
  const anchor = useMessageAnchor(props.useChat as never, props.messageId)
  const onClick = async (): Promise<void> => {
    try { await createSideAsk(shared, sessionId, anchor, undefined) }
    catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
  }
  return (
    <button className="sb-iconbtn" title="侧问" aria-label="侧问" onClick={() => { void onClick() }}>
      <IconAsk size={14} />
    </button>
  )
}

export function SelectionAskAction(props: PropsRuntime<"conversation.chat.selection-actions"> & { shared: BuddyShared }) {
  const { shared } = props
  const sessionId = String(props.sessionId)
  const onClick = async (): Promise<void> => {
    const quote = props.readText() ?? ""
    if (quote.trim() === "") return
    try {
      await createSideAsk(shared, sessionId, undefined, quote.trim())
      props.clearSelection()
      props.dismiss()
    } catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
  }
  return (
    <button className="sb-path-item" style={{ border: "1px solid var(--dsw-alias-border-l2)", borderRadius: "var(--dsw-radius-full)", padding: "2px 10px", fontSize: 12, lineHeight: 1.6 }} title="详细追问" aria-label="详细追问" onClick={() => { void onClick() }}>
      详细追问
    </button>
  )
}