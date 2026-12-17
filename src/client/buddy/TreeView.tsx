/** TreeView: the session-tree sub-view with a horizontal SVG-connected tree. */
import { useEffect, useMemo, useRef } from "react"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { StudyNode, StudyTreeView } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { layoutTree, edgePath } from "../tree/layout.ts"
import { NodeCard } from "../tree/NodeCard.tsx"
import { IconPlus, IconRefresh } from "../icons.tsx"
import { studyApi } from "../api.ts"
import { Button } from "@deepseek-ai/dsh-client-ui-primitives/client"

/** Hide draft (not-yet-asked) nodes from the tree so an empty side-ask never shows a node. */
function visibleTree(tree: StudyTreeView): StudyTreeView["tree"] {
  const draftIds = new Set(Object.values(tree.nodes).filter(n => n.status === "draft").map(n => n.id))
  if (draftIds.size === 0) return tree.tree
  return { ...tree.tree, nodes: tree.tree.nodes.filter(n => !draftIds.has(n.id)) }
}

export function TreeView({ tree, sessionId, shared, activeNodeId, openNode, collapsed, onToggleCollapsed, onCollapseAll, onExpandAll }: {
  tree: StudyTreeView
  sessionId: SessionId
  shared: BuddyShared
  activeNodeId?: string | undefined
  openNode: (id: string) => void
  collapsed: ReadonlySet<string>
  onToggleCollapsed: (id: string, collapsed: boolean) => void
  onCollapseAll: () => void
  onExpandAll: () => void
}) {
  const scroller = useRef<HTMLDivElement | null>(null)
  const shownTree = useMemo(() => visibleTree(tree), [tree])
  const layout = useMemo(() => layoutTree(shownTree, collapsed), [shownTree, collapsed])
  const active = activeNodeId ?? tree.tree.rootNodeId
  const activePlaced = useMemo(() => layout.nodes.find(n => n.node.id === active), [layout, active])

  // Bring the active node into view when the focus or layout changes.
  useEffect(() => {
    const el = scroller.current
    if (el === null || activePlaced === undefined) return
    const left = activePlaced.x - el.clientWidth / 2 + activePlaced.width / 2
    const top = activePlaced.y - el.clientHeight / 2 + activePlaced.height / 2
    el.scrollTo({ left: Math.max(0, left), top: Math.max(0, top), behavior: "smooth" })
  }, [activePlaced, active])

  const onSideAskRoot = async (): Promise<void> => {
    const mainline = await studyApi.mainline(sessionId)
    const last = mainline.turns.at(-1)
    if (last === undefined) { shared.toast.show("主会话还没有问答，先在主会话里问一个问题。"); return }
    const created = await studyApi.createNode(sessionId, {
      parentNodeId: tree.tree.rootNodeId,
      anchor: { kind: "turn", turn: last.turn, seq: last.seq },
      requestKey: `tree-${Date.now()}`,
    })
    shared.revision.bump()
    openNode(created.node.id)
  }

  if (shownTree.nodes.length <= 1) {
    return (
      <div className="sb-center">
        <div>还没有侧问。</div>
        <div>在主会话回答旁点“侧问”，或选中一句话“详细追问”。</div>
        <Button size="sm" variant="ghost" icon={<IconPlus size={14} />} onClick={() => { void onSideAskRoot() }}>侧问</Button>
      </div>
    )
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div className="sb-toolbar">
        <Button size="sm" variant="ghost" onClick={onExpandAll}>全部展开</Button>
        <Button size="sm" variant="ghost" onClick={onCollapseAll}>全部折叠</Button>
        <div className="sb-spacer" />
        <Button size="sm" variant="ghost" icon={<IconRefresh size={14} />} onClick={() => shared.revision.bump()} aria-label="刷新" title="刷新" />
      </div>
      <div className="sb-tree" ref={scroller}>
        <div className="sb-tree-inner" style={{ width: layout.width, height: layout.height }}>
          <svg width={layout.width} height={layout.height} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {layout.edges.map(edge => (
              <path key={`${edge.from}-${edge.to}`} d={edgePath(edge)} fill="none" stroke="var(--dsw-alias-border-l3)" strokeWidth={1.5} />
            ))}
          </svg>
          {layout.nodes.map(placed => (
            <NodeCard key={placed.node.id} placed={placed} view={tree.nodes[placed.node.id]} active={placed.node.id === active}
              collapsed={collapsed.has(placed.node.id)} hasChildren={shownTree.nodes.some(n => n.parentNodeId === placed.node.id)}
              onOpen={() => openNode(placed.node.id)} onToggle={() => onToggleCollapsed(placed.node.id, !collapsed.has(placed.node.id))} />
          ))}
        </div>
      </div>
    </div>
  )
}

export { visibleTree as visibleStudyTree }
export type { StudyNode }
