/** TreeView: the session-tree sub-view with a zoomable, pannable canvas and freely draggable cards. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { StudyNode, StudyTreeView } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { layoutTree, edgePath, type NodeOffset } from "../tree/layout.ts"
import { NodeCard } from "../tree/NodeCard.tsx"
import { IconExpand, IconPlus, IconRefresh } from "../icons.tsx"
import { studyApi } from "../api.ts"
import { Button, Tooltip } from "@deepseek-ai/dsh-client-ui-primitives/client"

/** Hide draft (not-yet-asked) nodes from the tree so an empty side-ask never shows a node.
 * This includes the AI organizer node created by “用 AI 整理”: it lives in the chat view until
 * its first prompt is actually sent, then appears in the tree like any other side question. */
function visibleTree(tree: StudyTreeView): StudyTreeView["tree"] {
  const draftIds = new Set(Object.values(tree.nodes).filter(n => n.status === "draft").map(n => n.id))
  if (draftIds.size === 0) return tree.tree
  return { ...tree.tree, nodes: tree.tree.nodes.filter(n => !draftIds.has(n.id)) }
}

interface Viewport { x: number; y: number; scale: number }
interface TreeUi { viewport: Viewport; offsets: Record<string, NodeOffset> }

const MIN_SCALE = 0.25
const MAX_SCALE = 2
const DRAG_THRESHOLD = 4

function readTreeUi(mainSessionId: string): TreeUi {
  try {
    const raw = localStorage.getItem(`study-buddy.tree.${mainSessionId}`)
    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<TreeUi>
      const viewport = parsed.viewport
      if (viewport !== undefined && Number.isFinite(viewport.x) && Number.isFinite(viewport.y) && Number.isFinite(viewport.scale)) {
        return { viewport, offsets: parsed.offsets ?? {} }
      }
    }
  } catch { /* corrupt viewport falls back to defaults */ }
  return { viewport: { x: 0, y: 0, scale: 1 }, offsets: {} }
}

type DragState =
  | { kind: "pan"; startX: number; startY: number; originX: number; originY: number; moved: boolean }
  | { kind: "node"; id: string; startX: number; startY: number; originX: number; originY: number; moved: boolean }

export function TreeView({ tree, sessionId, shared, activeNodeId, openNode, collapsed, onToggleCollapsed }: {
  tree: StudyTreeView
  sessionId: SessionId
  shared: BuddyShared
  activeNodeId?: string | undefined
  openNode: (id: string) => void
  collapsed: ReadonlySet<string>
  onToggleCollapsed: (id: string, collapsed: boolean) => void
  onExpandAll?: () => void
  onCollapseAll?: () => void
}) {
  const scroller = useRef<HTMLDivElement | null>(null)
  const initial = useMemo(() => readTreeUi(sessionId), [sessionId])
  const [viewport, setViewport] = useState<Viewport>(initial.viewport)
  const [offsets, setOffsets] = useState<Record<string, NodeOffset>>(initial.offsets)
  const [draggingId, setDraggingId] = useState<string | undefined>()
  const dragRef = useRef<DragState | undefined>(undefined)
  const suppressClick = useRef(false)

  useEffect(() => {
    const next = readTreeUi(sessionId)
    setViewport(next.viewport)
    setOffsets(next.offsets)
  }, [sessionId])

  const shownTree = useMemo(() => visibleTree(tree), [tree])
  const layout = useMemo(() => layoutTree(shownTree, collapsed, offsets), [shownTree, collapsed, offsets])
  const active = activeNodeId ?? tree.tree.rootNodeId
  const activePlaced = useMemo(() => layout.nodes.find(n => n.node.id === active), [layout, active])

  // Persist the viewport and manual offsets per main session.
  useEffect(() => {
    try { localStorage.setItem(`study-buddy.tree.${sessionId}`, JSON.stringify({ viewport, offsets })) } catch { /* storage full */ }
  }, [sessionId, viewport, offsets])

  const fitToView = useCallback((): void => {
    const el = scroller.current
    if (el === null || layout.nodes.length === 0) return
    const scale = Math.min(1, Math.max(MIN_SCALE, Math.min((el.clientWidth - 48) / layout.width, (el.clientHeight - 48) / layout.height)))
    setViewport({ x: Math.max(12, (el.clientWidth - layout.width * scale) / 2), y: Math.max(12, (el.clientHeight - layout.height * scale) / 2), scale })
  }, [layout])

  const centerOn = useCallback((x: number, y: number, width: number, height: number): void => {
    const el = scroller.current
    if (el === null) return
    setViewport(prev => ({ scale: prev.scale, x: el.clientWidth / 2 - (x + width / 2) * prev.scale, y: el.clientHeight / 2 - (y + height / 2) * prev.scale }))
  }, [])

  const centerOnActive = useCallback((): void => {
    if (activePlaced !== undefined) centerOn(activePlaced.x, activePlaced.y, activePlaced.width, activePlaced.height)
  }, [activePlaced, centerOn])

  const zoomBy = useCallback((delta: number): void => {
    const el = scroller.current
    setViewport(prev => {
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round((prev.scale + delta) * 100) / 100))
      if (el === null) return { ...prev, scale: next }
      const cx = el.clientWidth / 2
      const cy = el.clientHeight / 2
      const ratio = next / prev.scale
      return { scale: next, x: cx - (cx - prev.x) * ratio, y: cy - (cy - prev.y) * ratio }
    })
  }, [])

  // Ctrl/Meta + wheel zooms around the viewport center; plain wheel pans the canvas via native scroll.
  useEffect(() => {
    const el = scroller.current
    if (el === null) return
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      zoomBy(event.deltaY > 0 ? -0.1 : 0.1)
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => { el.removeEventListener("wheel", onWheel) }
  }, [zoomBy])

  const onCanvasPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    if ((event.target as HTMLElement).closest(".sb-nodecard") !== null) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { kind: "pan", startX: event.clientX, startY: event.clientY, originX: viewport.x, originY: viewport.y, moved: false }
  }

  const onCanvasPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (drag === undefined) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    drag.moved = true
    if (drag.kind === "pan") {
      setViewport(prev => ({ ...prev, x: drag.originX + dx, y: drag.originY + dy }))
      return
    }
    setDraggingId(drag.id)
    setOffsets(prev => ({ ...prev, [drag.id]: { x: drag.originX + dx / viewportRef.current.scale, y: drag.originY + dy / viewportRef.current.scale } }))
  }

  const viewportRef = useRef(viewport)
  viewportRef.current = viewport

  const endDrag = (): void => {
    const drag = dragRef.current
    dragRef.current = undefined
    if (drag?.moved === true) suppressClick.current = true
    setDraggingId(undefined)
  }

  const startNodeDrag = (id: string) => (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    if ((event.target as HTMLElement).closest("button") !== null) return
    event.stopPropagation()
    const prevOffset = offsetsRef.current[id] ?? { x: 0, y: 0 }
    dragRef.current = { kind: "node", id, startX: event.clientX, startY: event.clientY, originX: prevOffset.x, originY: prevOffset.y, moved: false }
    const onMove = (moveEvent: PointerEvent): void => { onCanvasPointerMove(moveEvent as unknown as React.PointerEvent<HTMLDivElement>) }
    const onUp = (): void => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      endDrag()
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp, { once: true })
  }

  const offsetsRef = useRef(offsets)
  offsetsRef.current = offsets

  const onNodeClick = (id: string): void => {
    if (suppressClick.current) { suppressClick.current = false; return }
    openNode(id)
  }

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
        <div>在主会话回答旁点“侧问”，或选中一句话“新建侧边追问”。</div>
        <Button size="sm" variant="ghost" icon={<IconPlus size={14} />} onClick={() => { void onSideAskRoot() }}>侧问</Button>
      </div>
    )
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div className="sb-toolbar sb-tree-toolbar">
        <Button size="sm" variant="ghost" icon={<IconPlus size={14} />} onClick={() => { void onSideAskRoot() }}>侧问</Button>
        <div className="sb-spacer" />
        <Tooltip label="缩小" side="bottom"><Button size="sm" variant="ghost" onClick={() => zoomBy(-0.1)} aria-label="缩小">−</Button></Tooltip>
        <span className="sb-zoom-label">{Math.round(viewport.scale * 100)}%</span>
        <Tooltip label="放大" side="bottom"><Button size="sm" variant="ghost" onClick={() => zoomBy(0.1)} aria-label="放大">＋</Button></Tooltip>
        <Tooltip label="适应窗口" side="bottom"><Button size="sm" variant="ghost" icon={<IconExpand size={14} />} onClick={fitToView} aria-label="适应窗口" /></Tooltip>
        <Tooltip label="居中当前节点" side="bottom"><Button size="sm" variant="ghost" onClick={centerOnActive} aria-label="居中当前节点">◎</Button></Tooltip>
        <Button size="sm" variant="ghost" icon={<IconRefresh size={14} />} onClick={() => shared.revision.bump()} aria-label="刷新" title="刷新" />
      </div>
      <div className="sb-tree" ref={scroller}
        onDoubleClick={(event) => { if ((event.target as HTMLElement).closest(".sb-nodecard") === null) fitToView() }}>
        <div className="sb-tree-canvas"
          onPointerDown={onCanvasPointerDown} onPointerMove={onCanvasPointerMove} onPointerUp={() => { endDrag() }}>
          <svg width={layout.width} height={layout.height} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {layout.edges.map(edge => (
              <path key={`${edge.from}-${edge.to}`} d={edgePath(edge)} fill="none" stroke="var(--dsw-alias-border-l3)" strokeWidth={1.5} />
            ))}
          </svg>
          {layout.nodes.map(placed => (
            <NodeCard key={placed.node.id} placed={placed} view={tree.nodes[placed.node.id]} active={placed.node.id === active}
              root={placed.node.id === tree.tree.rootNodeId}
              collapsed={collapsed.has(placed.node.id)} hasChildren={shownTree.nodes.some(n => n.parentNodeId === placed.node.id)}
              dragging={draggingId === placed.node.id}
              onOpen={() => onNodeClick(placed.node.id)}
              onToggle={() => onToggleCollapsed(placed.node.id, !collapsed.has(placed.node.id))}
              onDragStart={startNodeDrag(placed.node.id)} />
          ))}
        </div>
      </div>
    </div>
  )
}

export { visibleTree as visibleStudyTree }
export type { StudyNode }
