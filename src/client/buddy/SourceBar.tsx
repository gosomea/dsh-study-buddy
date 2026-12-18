/** SourceBar: where this node forked from and how far the parent has moved on. */
import type { StudyNodeView, StudyTreeView } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { revealStudySource } from "../references.tsx"
import type { StudyReference } from "../../core/references.ts"

export function SourceBar({ node, tree, shared }: { node: StudyNodeView; tree: StudyTreeView; shared: BuddyShared }) {
  const quote = node.anchor?.quote
  const parent = tree.tree.nodes.find(n => n.id === node.parentNodeId)
  const parentSession = parent?.sessionId
  const jump = (): void => {
    if (parentSession === undefined || node.anchor === undefined) return
    const ref: StudyReference = {
      parentSessionId: String(parentSession),
      sourceMessageId: "anchor-" + String(node.anchor.seq),
      sourceSeq: node.anchor.seq,
      sourceTurn: node.anchor.turn,
      sourceKind: node.anchor.kind === "quote" ? "selection" : "turn",
      quote: node.anchor.quote ?? "",
    }
    void revealStudySource(shared.ctx, ref, shared)
  }
  return (
    <div className="sb-source" aria-label="侧问上下文范围">
      {node.forkSourceTurn !== undefined && (
        <button type="button" className="sb-source-link" title="跳回来源回合" onClick={jump}>
          Fork 自第 {node.forkSourceTurn} 轮 ↗
        </button>
      )}
      {node.lagCount !== undefined && node.lagCount > 0 && <span className="sb-source-lag">落后 {node.lagCount} 轮</span>}
      {quote !== undefined && quote !== "" && <span className="sb-tag" title={quote}>引用:{quote.slice(0, 40)}</span>}
      {node.lagCount === 0 && <span>暂无新增回合</span>}
      {node.status === "running" && <span>进行中</span>}
    </div>
  )
}