/** Selection-driven ask actions shared by the native pill and the overlay menu. */
import type { BuddyShared } from "../buddy/BuddyPage.tsx"
import { captureReference, insertReferenceForSession } from "../references.tsx"
import type { StudyReference } from "../../core/references.ts"
import { studyApi } from "../api.ts"
import type { ISessions } from "@deepseek-ai/dsh-api-session-controller/client"

export type SelectionAction = "new" | "append" | "main"

/** Insert a reference into the currently focused composer (main conversation). */
export async function addReferenceToMain(shared: BuddyShared, rootSession: string, reference: StudyReference): Promise<void> {
  await insertReferenceForSession(shared.ctx, rootSession, reference)
  shared.toast.show("已把引用插入主会话输入框", "success")
}

/** Resolve the main (non-side) session id from the session list snapshot. */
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

/** One selection-ask action from the main conversation. */
export async function createSideAskForSelection(shared: BuddyShared, sessionId: string, quote: string, action: SelectionAction): Promise<void> {
  const rootSession = rootSessionOf(shared.ctx, sessionId)
  const tree = await studyApi.readTree(rootSession)
  const own = tree.tree.nodes.find(n => n.sessionId === sessionId)
  const parentNodeId = own?.id ?? tree.tree.rootNodeId
  if (action === "main") {
    const mainline = await studyApi.mainline(sessionId)
    const last = mainline.turns.at(-1)
    const ref = captureReference({ sessionId, messageId: last === undefined ? "selection" : "anchor-" + String(last.seq), sourceSeq: last?.seq ?? 0, quote })
    await addReferenceToMain(shared, rootSession, ref)
    return
  }
  if (action === "append") {
    const active = shared.sideAskTarget.getActiveNode()
    const target = active === undefined ? undefined : tree.nodes[active.nodeId]
    if (target === undefined) { shared.toast.show("右侧没有激活的侧问，先新建一个侧问。"); return }
    const mainline = await studyApi.mainline(sessionId)
    const last = mainline.turns.at(-1)
    const ref = captureReference({ sessionId, messageId: last === undefined ? "selection" : "anchor-" + String(last.seq), sourceSeq: last?.seq ?? 0, quote })
    shared.pendingReference.set({ nodeId: target.id, sessionId: String(target.sessionId), reference: ref })
    shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
    shared.sideAskTarget.focusNode(target.id)
    shared.revision.bump()
    shared.toast.show("已追加引用到当前侧问", "success")
    return
  }
  // New node: fork the current session at its latest completed turn.
  const mainline = await studyApi.mainline(sessionId)
  const last = mainline.turns.at(-1)
  if (last === undefined) { shared.toast.show("还没有已完成的回答可以侧问。"); return }
  const created = await studyApi.createNode(rootSession, {
    parentNodeId,
    anchor: { kind: "quote", turn: last.turn, seq: last.seq, quote },
    requestKey: `ask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: quote.slice(0, 60),
  })
  const ref = captureReference({ sessionId, messageId: "anchor-" + String(last.seq), sourceSeq: last.seq, quote })
  shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
  shared.sideAskTarget.set(created.node.id, ref)
  shared.revision.bump()
  shared.toast.show("已创建侧问节点", "success")
}