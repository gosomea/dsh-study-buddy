/** PathBar: breadcrumb from root to the current node, with sibling navigation. */
import type { StudyTreeView } from "../../contract/types.ts"
import { pathTo, siblingsOf } from "../../core/tree.ts"

export function PathBar({ tree, activeNodeId, openNode }: {
  tree: StudyTreeView
  activeNodeId: string
  openNode: (id: string) => void
}) {
  const path = pathTo(tree.tree, activeNodeId)
  const siblings = siblingsOf(tree.tree, activeNodeId)
  const index = siblings.findIndex(s => s.id === activeNodeId)
  const prev = index > 0 ? siblings[index - 1] : undefined
  const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : undefined

  // Collapse the middle of long paths: root › … › last two.
  const shown = path.length <= 4 ? path : [path[0], undefined, ...path.slice(-2)]

  return (
    <div className="sb-path" aria-label="侧问路径">
      {shown.map((node, i) => {
        if (node === undefined) return <span key="gap" className="sb-path-sep">…</span>
        const isCurrent = node.id === activeNodeId
        const title = tree.nodes[node.id]?.displayTitle ?? "节点"
        const isRoot = node.id === tree.tree.rootNodeId
        return (
          <span key={node.id} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {i > 0 && <span className="sb-path-sep">›</span>}
            {isRoot
              ? <span className="sb-path-root" title="主会话在中间对话">{title.slice(0, 16)}</span>
              : <button className="sb-path-item" data-current={isCurrent} onClick={() => openNode(node.id)}>{isCurrent ? title : title.slice(0, 16)}</button>}
          </span>
        )
      })}
      {siblings.length > 1 && (
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 2 }}>
          <button className="sb-iconbtn" disabled={prev === undefined} onClick={() => prev !== undefined && openNode(prev.id)}>‹</button>
          <span style={{ fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }}>{index + 1}/{siblings.length}</span>
          <button className="sb-iconbtn" disabled={next === undefined} onClick={() => next !== undefined && openNode(next.id)}>›</button>
        </span>
      )}
    </div>
  )
}
