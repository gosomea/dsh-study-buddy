/** SourceBar: where this node forked from and how far the parent has moved on. */
import type { StudyNodeView, StudyTreeView } from "../../contract/types.ts"

export function SourceBar({ node, tree }: { node: StudyNodeView; tree: StudyTreeView }) {
  const quote = node.anchor?.quote
  return (
    <div className="sb-source" aria-label="侧问上下文范围">
      {node.forkSourceTurn !== undefined && <span>Fork 自第 {node.forkSourceTurn} 轮</span>}
      {node.lagCount !== undefined && node.lagCount > 0 && <span>·落后 {node.lagCount} 轮</span>}
      {quote !== undefined && quote !== "" && <span className="sb-tag" title={quote}>引用:{quote.slice(0, 40)}</span>}
      {node.lagCount === 0 && <span>·暂无新增回合</span>}
      {tree.tree.nodes.length > 0 && node.status === "running" && <span>·进行中</span>}
    </div>
  )
}