/** TreeView: the session-tree sub-view with a zoomable, pannable canvas and freely draggable cards. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { StudyNode, StudyTreeView } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { layoutTree, edgePath, type NodeOffset } from "../tree/layout.ts"
import { collapsedIds, parentIdsOf } from "../tree/collapse.ts"
import { TURN_ROW_HEIGHT, TURN_ROW_WIDTH } from "../tree/layout.ts"
import { centerViewport, clampScale, fitViewport, panViewport, revealViewport, wheelDelta, zoomViewport, type Viewport } from "../tree/viewport.ts"
import { NodeCard } from "../tree/NodeCard.tsx"
import { TurnCard } from "../tree/TurnCard.tsx"
import { revealStudySource } from "../references.tsx"
import type { StudyReference } from "../../core/references.ts"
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

interface TreeUi { viewport?: Viewport; offsets: Record<string, NodeOffset> }

const DRAG_THRESHOLD = 4

function readTreeUi(mainSessionId: string): TreeUi {
  try {
    const raw = localStorage.getItem(`study-buddy.tree.${mainSessionId}`)
    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<TreeUi>
      const viewport = parsed.viewport
      if (viewport !== undefined && Number.isFinite(viewport.x) && Number.isFinite(viewport.y) && Number.isFinite(viewport.scale)) {
        return { viewport: { ...viewport, scale: clampScale(viewport.scale) }, offsets: parsed.offsets ?? {} }
      }
      return { offsets: parsed.offsets ?? {} }
    }
  } catch { /* corrupt viewport falls back to defaults */ }
  return { offsets: {} }
}

type DragState =
  | { kind: "pan"; startX: number; startY: number; originX: number; originY: number; moved: boolean }
  | { kind: "node"; id: string; startX: number; startY: number; originX: number; originY: number; moved: boolean }

export function TreeView({ tree, sessionId, shared, activeNodeId, openNode, expanded, onToggleExpanded }: {
  tree: StudyTreeView
  sessionId: SessionId
  shared: BuddyShared
  activeNodeId?: string | undefined
  openNode: (id: string) => void
  /** Nodes whose children are shown; everything else stays collapsed (D25). */
  expanded: ReadonlySet<string>
  onToggleExpanded: (id: string, expanded: boolean) => void
}) {
  const scroller = useRef<HTMLDivElement | null>(null)
  const initial = useMemo(() => readTreeUi(sessionId), [sessionId])
  const [viewport, setViewport] = useState<Viewport>(initial.viewport ?? { x: 0, y: 0, scale: 1 })
  const [offsets, setOffsets] = useState<Record<string, NodeOffset>>(initial.offsets)
  const [draggingId, setDraggingId] = useState<string | undefined>()
  const dragRef = useRef<DragState | undefined>(undefined)
  const suppressClick = useRef(false)
  const revealRef = useRef<string | undefined>(undefined)
  const fittedFor = useRef<string | null>(initial.viewport === undefined ? null : sessionId)
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const offsetsRef = useRef(offsets)
  offsetsRef.current = offsets

  useEffect(() => {
    const next = readTreeUi(sessionId)
    setViewport(next.viewport ?? { x: 0, y: 0, scale: 1 })
    setOffsets(next.offsets)
    fittedFor.current = next.viewport === undefined ? null : sessionId
  }, [sessionId])

  const shownTree = useMemo(() => visibleTree(tree), [tree])
  const ownTurns = useMemo(() => {
    const turns: Record<string, NonNullable<StudyTreeView["nodes"][string]["ownTurns"]>> = {}
    for (const [id, view] of Object.entries(tree.nodes)) {
      if (view.ownTurns !== undefined) turns[id] = view.ownTurns
    }
    return turns
  }, [tree])
  const parentIds = useMemo(() => parentIdsOf(shownTree), [shownTree])
  const collapsed = useMemo(() => collapsedIds(shownTree, expanded), [shownTree, expanded])
  const layout = useMemo(() => layoutTree(shownTree, collapsed, offsets, ownTurns, expanded), [shownTree, collapsed, offsets, ownTurns, expanded])
  // The mainline root's visible second-level entries are turn nodes (plus any legacy unanchored children).
  const rootEntryCount = useMemo(() => {
    const rootId = tree.tree.rootNodeId
    const turnNumbers = new Set<number>()
    for (const entry of ownTurns[rootId] ?? []) turnNumbers.add(entry.turn)
    let unanchored = 0
    for (const node of shownTree.nodes) {
      if (node.parentNodeId !== rootId) continue
      const turn = node.anchor?.turn
      if (typeof turn === "number") turnNumbers.add(turn)
      else unanchored += 1
    }
    return turnNumbers.size + unanchored
  }, [tree, shownTree, ownTurns])
  const active = activeNodeId ?? tree.tree.rootNodeId
  const activePlaced = useMemo(() => layout.nodes.find(n => n.node.id === active), [layout, active])
  // When the tree opens with a focused node (e.g. after visiting its chat), bring it back into view once.
  const shownActiveFor = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (activePlaced === undefined) return
    const key = `${sessionId}:${activePlaced.node.id}`
    if (shownActiveFor.current === key) return
    const el = scroller.current
    if (el === null) return
    shownActiveFor.current = key
    setViewport(prev => revealViewport(prev, { x: activePlaced.x, y: activePlaced.y, width: activePlaced.width, height: activePlaced.height }, { width: el.clientWidth, height: el.clientHeight }))
  }, [sessionId, activePlaced])
  // After expanding a node, pan minimally so its newly visible subtree fits in the viewport.
  useEffect(() => {
    const id = revealRef.current
    if (id === undefined) return
    revealRef.current = undefined
    const el = scroller.current
    if (el === null) return
    const inside = (nodeId: string): boolean => {
      const hash = nodeId.indexOf("#")
      if (hash > 0) {
        const turn = Number(nodeId.slice(hash + 1))
        const parentId = nodeId.slice(0, hash)
        return shownTree.nodes.some(node => node.parentNodeId === parentId && node.anchor?.turn === turn)
      }
      // Any real node whose nearest root child is anchored on a turn belongs to that virtual turn node.
      let childOfRoot: string | undefined
      let cursor: string | undefined = nodeId
      while (cursor !== undefined) {
        if (cursor === id) return true
        const node = shownTree.nodes.find(n => n.id === cursor)
        if (node?.parentNodeId === tree.tree.rootNodeId) childOfRoot = node.id
        cursor = node?.parentNodeId
      }
      if (childOfRoot === undefined) return false
      const entry = shownTree.nodes.find(n => n.id === childOfRoot)
      const turn = entry?.anchor?.turn
      return typeof turn === "number" && `${tree.tree.rootNodeId}#${turn}` === id
    }
    const rects: { x: number; y: number; width: number; height: number }[] = [
      ...layout.nodes.filter(n => inside(n.node.id)).map(n => ({ x: n.x, y: n.y, width: n.width, height: n.height })),
      ...layout.rows.filter(row => inside(row.nodeId)).map(row => ({ x: row.x, y: row.y, width: row.width, height: row.height })),
      ...layout.turns.filter(turn => inside(turn.nodeId) || turn.childIds.some(childId => inside(childId))).map(turn => ({ x: turn.x, y: turn.y, width: turn.width, height: turn.height })),
    ]
    if (rects.length === 0) return
    const minX = Math.min(...rects.map(r => r.x))
    const minY = Math.min(...rects.map(r => r.y))
    const maxX = Math.max(...rects.map(r => r.x + r.width))
    const maxY = Math.max(...rects.map(r => r.y + r.height))
    const box = { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
    setViewport(prev => revealViewport(prev, box, { width: el.clientWidth, height: el.clientHeight }))
  }, [layout, shownTree, expanded])

  const fitToView = useCallback((): void => {
    const el = scroller.current
    if (el === null || layout.nodes.length === 0) return
    setViewport(fitViewport({ contentWidth: layout.width, contentHeight: layout.height, viewWidth: el.clientWidth, viewHeight: el.clientHeight }))
  }, [layout])

  // First visit of a session: fit the whole tree instead of leaving the default 100% origin.
  useEffect(() => {
    if (fittedFor.current === sessionId) return
    if (scroller.current === null || layout.nodes.length === 0) return
    fittedFor.current = sessionId
    fitToView()
  }, [sessionId, layout, fitToView])

  // Persist the viewport and manual offsets per main session.
  useEffect(() => {
    try { localStorage.setItem(`study-buddy.tree.${sessionId}`, JSON.stringify({ viewport, offsets })) } catch { /* storage full */ }
  }, [sessionId, viewport, offsets])

  const centerOn = useCallback((x: number, y: number, width: number, height: number): void => {
    const el = scroller.current
    if (el === null) return
    setViewport(prev => centerViewport(prev, { x, y, width, height }, { width: el.clientWidth, height: el.clientHeight }))
  }, [])

  const centerOnActive = useCallback((): void => {
    if (activePlaced !== undefined) centerOn(activePlaced.x, activePlaced.y, activePlaced.width, activePlaced.height)
  }, [activePlaced, centerOn])

  const zoomAt = useCallback((delta: number, clientX?: number, clientY?: number): void => {
    const el = scroller.current
    if (el === null) return
    const view = { width: el.clientWidth, height: el.clientHeight }
    const rect = el.getBoundingClientRect()
    const point = clientX === undefined || clientY === undefined ? undefined : { x: clientX - rect.left, y: clientY - rect.top }
    setViewport(prev => zoomViewport(prev, delta, point, view))
  }, [])

  const zoomBy = useCallback((delta: number): void => { zoomAt(delta) }, [zoomAt])

  // Ctrl/Meta + wheel zooms around the pointer; plain wheel pans the canvas.
  useEffect(() => {
    const el = scroller.current
    if (el === null) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) {
        zoomAt(event.deltaY > 0 ? -0.1 : 0.1, event.clientX, event.clientY)
        return
      }
      const { dx, dy } = wheelDelta(event)
      setViewport(prev => panViewport(prev, dx, dy))
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => { el.removeEventListener("wheel", onWheel) }
  }, [zoomAt])

  const onCanvasPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    if ((event.target as HTMLElement).closest(".sb-nodecard") !== null) return
    if ((event.target as HTMLElement).closest(".sb-treerow") !== null) return
    if ((event.target as HTMLElement).closest(".sb-turnnode") !== null) return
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

  const onNodeClick = (id: string): void => {
    if (suppressClick.current) { suppressClick.current = false; return }
    openNode(id)
  }

  const onTurnOpenMain = (turn: number, seq: number | undefined): void => {
    const rootNode = tree.tree.nodes.find(node => node.id === tree.tree.rootNodeId)
    const parentSessionId = String(rootNode?.sessionId ?? sessionId)
    const reference: StudyReference = {
      parentSessionId,
      sourceMessageId: seq === undefined ? `anchor-${turn}` : `turn-${seq}`,
      sourceSeq: seq ?? 0,
      sourceTurn: turn,
      sourceKind: "turn",
      quote: "",
    }
    void revealStudySource(shared.ctx, reference, shared)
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

  /** Restore the automatic layout: drop manual card offsets and fit the tree again. */
  const resetLayout = (): void => {
    setOffsets({})
    requestAnimationFrame(() => { fitToView() })
  }

  const onRenameNode = async (id: string, current: string): Promise<void> => {
    const next = window.prompt("重命名节点", current)
    if (next === null) return
    const title = next.trim()
    if (title === "") return
    try {
      await studyApi.updateNode(sessionId, id, { title })
      shared.revision.bump()
    } catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
  }

  const onToggleIncluded = async (id: string, included: boolean): Promise<void> => {
    try {
      await studyApi.updateNode(sessionId, id, { included: !included })
      shared.revision.bump()
    } catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
  }

  const onDeleteNode = async (id: string): Promise<void> => {
    if (!window.confirm("删除该节点及其子树？底层会话保留。")) return
    try {
      await studyApi.deleteNode(sessionId, id)
      shared.revision.bump()
      if (activeNodeId === id) openNode(tree.tree.rootNodeId)
    } catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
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
        <Tooltip label="恢复默认布局" side="bottom"><Button size="sm" variant="ghost" onClick={resetLayout} aria-label="恢复默认布局">⟲</Button></Tooltip>
        <Button size="sm" variant="ghost" icon={<IconRefresh size={14} />} onClick={() => shared.revision.bump()} aria-label="刷新" title="刷新" />
      </div>
      <div className="sb-tree" ref={scroller}
        onDoubleClick={(event) => { if ((event.target as HTMLElement).closest(".sb-nodecard") === null) fitToView() }}>
        <div className="sb-tree-canvas"
          data-testid="sb-tree-canvas"
          style={{ width: layout.width, height: layout.height, transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})` }}
          onPointerDown={onCanvasPointerDown} onPointerMove={onCanvasPointerMove} onPointerUp={() => { endDrag() }}>
          <svg width={layout.width} height={layout.height} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {layout.edges.map(edge => (
              <path key={`${edge.from}-${edge.to}-${edge.fromTurn ?? ""}-${edge.kind ?? "child"}`} d={edgePath(edge)} fill="none" stroke="var(--dsw-alias-border-l3)" strokeWidth={1.5} />
            ))}
          </svg>
          {layout.turns.map(turn => (
            <TurnCard key={turn.id} turn={turn} open={expanded.has(turn.id)}
              onToggle={() => {
                if (!turn.hasChildren) return
                const next = !expanded.has(turn.id)
                if (next) revealRef.current = turn.id
                onToggleExpanded(turn.id, next)
              }}
              onOpenMain={() => { onTurnOpenMain(turn.turn, turn.seq) }} />
          ))}
          {layout.rows.map(row => (
            <div key={`${row.nodeId}-${row.turn}`} className="sb-treerow" data-study-turn-row={row.turn}
              title={row.question === "" ? `第 ${row.turn} 轮` : `第 ${row.turn} 轮 · ${row.question}`}
              style={{ left: row.x, top: row.y, width: TURN_ROW_WIDTH, height: TURN_ROW_HEIGHT }}>
              <span>第 {row.turn} 轮</span>
            </div>
          ))}
          {layout.nodes.map(placed => {
            const storedView = tree.nodes[placed.node.id]
            const isRoot = placed.node.id === tree.tree.rootNodeId
            const view = isRoot && storedView !== undefined ? { ...storedView, childCount: rootEntryCount } : storedView
            const organize = (view?.kind ?? placed.node.kind) === "organize" || view?.displayTitle === "AI 整理笔记"
            return <NodeCard key={placed.node.id} placed={placed} view={view} active={placed.node.id === active}
              root={isRoot} organize={organize}
              collapsed={!expanded.has(placed.node.id)} hasChildren={parentIds.has(placed.node.id)}
              dragging={draggingId === placed.node.id}
              actions={isRoot ? undefined : {
                onRename: () => { void onRenameNode(placed.node.id, view?.displayTitle ?? "") },
                onToggleIncluded: () => { void onToggleIncluded(placed.node.id, view?.included !== false) },
                onDelete: () => { void onDeleteNode(placed.node.id) },
              }}
              onOpen={() => onNodeClick(placed.node.id)}
              onToggle={() => { const next = !expanded.has(placed.node.id); if (next) revealRef.current = placed.node.id; onToggleExpanded(placed.node.id, next) }}
              onDragStart={startNodeDrag(placed.node.id)} />
          })}
        </div>
      </div>
    </div>
  )
}

export { visibleTree as visibleStudyTree }
export type { StudyNode }
