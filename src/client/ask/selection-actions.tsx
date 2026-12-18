/** Selection-driven ask actions shared by the selection overlay menu. */
import type { BuddyShared } from "../buddy/BuddyPage.tsx"
import { insertReferenceForSession } from "../references.tsx"
import type { StudyReference } from "../../core/references.ts"
import { studyApi } from "../api.ts"
import type { ISessions } from "@deepseek-ai/dsh-api-session-controller/client"

export type SelectionAction = "new" | "append" | "main"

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

/** One selection-ask action from a rendered assistant row. */
export async function createSideAskForSelection(shared: BuddyShared, reference: StudyReference, action: SelectionAction): Promise<void> {
  const sessionId = reference.parentSessionId
  const rootSession = rootSessionOf(shared.ctx, sessionId)
  const tree = await studyApi.readTree(rootSession)
  const own = tree.tree.nodes.find(n => n.sessionId === sessionId)
  const parentNodeId = own?.id ?? tree.tree.rootNodeId
  if (action === "main") {
    await insertReferenceForSession(shared.ctx, rootSession, reference)
    shared.toast.show("已把引用插入主会话输入框", "success")
    return
  }
  if (action === "append") {
    const active = shared.sideAskTarget.getActiveNode()
    const target = active === undefined ? undefined : tree.nodes[active.nodeId]
    if (target === undefined) { shared.toast.show("右侧没有激活的侧问，先新建一个侧问。"); return }
    shared.pendingReference.set({ nodeId: target.id, sessionId: String(target.sessionId), reference })
    shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
    shared.sideAskTarget.focusNode(target.id)
    shared.revision.bump()
    shared.toast.show("已追加引用到当前侧问", "success")
    return
  }
  // New node: fork the current session at the exact source message seq.
  const created = await studyApi.createNode(rootSession, {
    parentNodeId,
    anchor: { kind: "quote", turn: rowTurnOf(reference), seq: reference.sourceSeq, quote: reference.quote },
    requestKey: `ask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: reference.quote.slice(0, 60),
  })
  shared.ctx.sidebarRight.openTabIn(rootSession as never, "study-buddy")
  shared.sideAskTarget.set(created.node.id, reference)
  shared.revision.bump()
  shared.toast.show("已创建侧问节点", "success")
}

/** The anchor turn for a selection reference: derived from the durable source turn stored by capture (fallback 1). */
function rowTurnOf(reference: StudyReference): number {
  return reference.sourceTurn ?? 1
}