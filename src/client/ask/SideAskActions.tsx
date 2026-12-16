/** Side-ask entry actions on native Chat: assistant-actions and selection-actions. */
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { ISessions } from "@deepseek-ai/dsh-api-session-controller/client"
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
    const summary = list.byId[cursor as import("@deepseek-ai/dsh-session/types").SessionId]
    if (summary === undefined) break
    if (summary.origin !== "side" && summary.origin !== "subagent") return cursor
    if (summary.parentId === undefined) break
    cursor = String(summary.parentId)
  }
  return sessionId
}

/** Find the parent node id within the tree that owns the given session. */
function parentNodeOf(tree: { nodes: { id: string; sessionId: string }[]; rootNodeId: string }, sessionId: string): string {
  const own = tree.nodes.find(n => n.sessionId === sessionId)
  return own?.id ?? tree.rootNodeId
}

async function createSideAsk(shared: BuddyShared, currentSessionId: string, messageId: string | undefined, quote: string | undefined): Promise<void> {
  const rootSession = rootSessionOf(shared.ctx, currentSessionId)
  const tree = await studyApi.readTree(rootSession)
  const parentNodeId = parentNodeOf(tree.tree, currentSessionId)
  const parentSession = tree.tree.nodes.find(n => n.id === parentNodeId)?.sessionId ?? rootSession
  const mainline = await studyApi.mainline(String(parentSession))
  const turn = mainline.turns.at(-1)
  if (turn === undefined) {
    shared.toast.show("还没有已完成的回答可以侧问。")
    return
  }
  const created = await studyApi.createNode(rootSession, {
    parentNodeId,
    anchor: { kind: quote === undefined ? "turn" : "quote", turn: turn.turn, seq: turn.seq, ...(quote === undefined ? {} : { quote }) },
    requestKey: `ask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...(quote === undefined ? {} : { title: quote.slice(0, 60) }),
  })
  void messageId
  shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
  shared.sideAskTarget.set(created.node.id)
  shared.revision.bump()
  shared.toast.show("已创建侧问节点", "success")
}

export function SideAskAction(props: PropsRuntime<"conversation.chat.assistant-actions"> & { shared: BuddyShared }) {
  const { shared } = props
  const sessionId = String(props.sessionId)
  const onClick = async (): Promise<void> => {
    try { await createSideAsk(shared, sessionId, props.messageId, undefined) }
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
    <button className="sb-iconbtn" title="引用并侧问" aria-label="引用并侧问" onClick={() => { void onClick() }}>
      <IconAsk size={14} />
    </button>
  )
}
