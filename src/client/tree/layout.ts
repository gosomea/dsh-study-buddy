/** Pure horizontal-tree layout: depth = column, siblings stacked, parent centered on its children; turn rows in the gap. */
import type { StudyNode, StudyNodeTurn, StudyTree } from "../../contract/types.ts"

export interface LayoutNode {
  node: StudyNode
  depth: number
  x: number
  y: number
  width: number
  height: number
}

/** One “第 N 轮” marker between a parent card and the children anchored on that turn. */
export interface TurnRow {
  /** Parent node id. */
  nodeId: string
  /** Turn number of the parent session (inherited counter for side sessions). */
  turn: number
  x: number
  y: number
  width: number
  height: number
  /** First human question of that turn, when known. */
  question: string
  /** Visible children connected to this row. */
  childIds: string[]
}

export interface LayoutEdge {
  from: string
  to: string
  x1: number
  y1: number
  x2: number
  y2: number
  /** Parent turn of the row this edge starts from (absent when the edge leaves the card center). */
  fromTurn?: number
  /** 'row' marks the short card → turn-row connector; absent for card→child or row→child edges. */
  kind?: "row"
}

export interface TreeLayout {
  nodes: LayoutNode[]
  edges: LayoutEdge[]
  /** Turn rows for every parent turn that has at least one visible child anchored on it. */
  rows: TurnRow[]
  width: number
  height: number
}

/** A manual position offset applied on top of the automatic layout. */
export interface NodeOffset {
  x: number
  y: number
}

export const NODE_WIDTH = 208
export const NODE_HEIGHT = 96
export const COL_GAP = 56
export const ROW_GAP = 16
export const PADDING = 24
/** Turn row in the gap between parent card and child column. */
export const TURN_ROW_WIDTH = 48
export const TURN_ROW_HEIGHT = 20
export const TURN_ROW_INSET = 4

interface Cursor { y: number }

/** Group visible children by the parent turn their anchor points at. */
function anchorGroups(children: readonly StudyNode[]): Map<number, StudyNode[]> {
  const groups = new Map<number, StudyNode[]>()
  for (const child of children) {
    const turn = child.anchor?.turn
    if (typeof turn !== "number") continue
    const list = groups.get(turn) ?? []
    list.push(child)
    groups.set(turn, list)
  }
  return groups
}

/**
 * Compute the horizontal tree layout for the visible (non-collapsed) nodes.
 * Manual offsets move a card freely without changing tree relationships or other cards.
 * Children anchored on a parent turn get a turn row in the column gap; only turns with visible children are shown.
 * @param tree - The session tree.
 * @param collapsed - Node ids whose subtree is collapsed.
 * @param offsets - Per-node manual offsets (node id → offset).
 * @param ownTurns - Per-node own turns for the row question tooltips (node id → turns).
 * @returns Positioned nodes, turn rows and parent→child edges.
 */
export function layoutTree(
  tree: StudyTree,
  collapsed: ReadonlySet<string>,
  offsets: Readonly<Record<string, NodeOffset>> = {},
  ownTurns: Readonly<Record<string, readonly StudyNodeTurn[]>> = {},
): TreeLayout {
  const byParent = new Map<string, StudyNode[]>()
  for (const node of tree.nodes) {
    if (node.parentNodeId === undefined) continue
    const list = byParent.get(node.parentNodeId) ?? []
    list.push(node)
    byParent.set(node.parentNodeId, list)
  }
  for (const list of byParent.values()) list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  const nodes: LayoutNode[] = []
  const rows: TurnRow[] = []
  const childIds = new Map<string, string[]>()
  const cursor: Cursor = { y: PADDING }

  const questionOf = (nodeId: string, turn: number): string =>
    ownTurns[nodeId]?.find(entry => entry.turn === turn)?.question ?? ""

  const place = (node: StudyNode, depth: number): LayoutNode => {
    const isCollapsed = collapsed.has(node.id)
    const children = isCollapsed ? [] : (byParent.get(node.id) ?? [])
    const x = PADDING + depth * (NODE_WIDTH + COL_GAP)
    let y: number
    let childLayouts: LayoutNode[] = []
    if (children.length === 0) {
      y = cursor.y
      cursor.y += NODE_HEIGHT + ROW_GAP
    } else {
      childLayouts = children.map(child => place(child, depth + 1))
      const top = childLayouts[0]?.y ?? cursor.y
      const last = childLayouts[childLayouts.length - 1]
      const bottom = (last?.y ?? cursor.y) + NODE_HEIGHT
      y = top + (bottom - top - NODE_HEIGHT) / 2
    }
    const offset = offsets[node.id]
    const placed: LayoutNode = {
      node, depth, x: Math.max(0, x + (offset?.x ?? 0)), y: Math.max(0, y + (offset?.y ?? 0)),
      width: NODE_WIDTH, height: NODE_HEIGHT,
    }
    nodes.push(placed)
    childIds.set(node.id, children.map(child => child.id))
    // Turn rows sit in the column gap, one per anchored turn with visible children, centered on that group.
    const byId = new Map(childLayouts.map(layout => [layout.node.id, layout]))
    for (const [turn, group] of [...anchorGroups(children).entries()].sort((a, b) => a[0] - b[0])) {
      const placedChildren = group.map(child => byId.get(child.id)).filter((entry): entry is LayoutNode => entry !== undefined)
      if (placedChildren.length === 0) continue
      const centers = placedChildren.map(child => child.y + NODE_HEIGHT / 2)
      const center = (Math.min(...centers) + Math.max(...centers)) / 2
      rows.push({
        nodeId: node.id, turn,
        x: placed.x + NODE_WIDTH + TURN_ROW_INSET, y: Math.max(0, center - TURN_ROW_HEIGHT / 2),
        width: TURN_ROW_WIDTH, height: TURN_ROW_HEIGHT,
        question: questionOf(node.id, turn),
        childIds: placedChildren.map(child => child.node.id),
      })
    }
    return placed
  }
  const root = tree.nodes.find(node => node.id === tree.rootNodeId)
  if (root !== undefined) place(root, 0)

  const byId = new Map(nodes.map(n => [n.node.id, n]))
  const rowByParentTurn = new Map(rows.map(row => [`${row.nodeId}#${row.turn}`, row]))
  const edges: LayoutEdge[] = []
  for (const node of nodes) {
    for (const childId of childIds.get(node.node.id) ?? []) {
      const child = byId.get(childId)
      if (child === undefined) continue
      const rawTurn = child.node.anchor?.turn
      const row = typeof rawTurn === "number" ? rowByParentTurn.get(`${node.node.id}#${rawTurn}`) : undefined
      if (row !== undefined && typeof rawTurn === "number") {
        const turn = rawTurn
        if (!row.childIds.includes(childId)) continue
        edges.push({
          from: node.node.id, to: `${node.node.id}#${turn}`, fromTurn: turn, kind: "row",
          x1: node.x + NODE_WIDTH, y1: node.y + NODE_HEIGHT / 2,
          x2: row.x, y2: row.y + TURN_ROW_HEIGHT / 2,
        })
        edges.push({
          from: node.node.id, to: childId, fromTurn: turn,
          x1: row.x + TURN_ROW_WIDTH, y1: row.y + TURN_ROW_HEIGHT / 2,
          x2: child.x, y2: child.y + NODE_HEIGHT / 2,
        })
      } else {
        edges.push({
          from: node.node.id, to: childId,
          x1: node.x + NODE_WIDTH, y1: node.y + NODE_HEIGHT / 2,
          x2: child.x, y2: child.y + NODE_HEIGHT / 2,
        })
      }
    }
  }

  const maxX = Math.max(
    PADDING * 2,
    ...nodes.map(n => n.x + NODE_WIDTH),
    ...rows.map(row => row.x + TURN_ROW_WIDTH),
  )
  const maxY = Math.max(
    PADDING * 2,
    ...nodes.map(n => n.y + NODE_HEIGHT),
    ...rows.map(row => row.y + TURN_ROW_HEIGHT),
  )
  return { nodes, edges, rows, width: maxX + PADDING, height: maxY + PADDING }
}

/** Smooth cubic path for one edge. */
export function edgePath(edge: LayoutEdge): string {
  const dx = Math.max(32, (edge.x2 - edge.x1) / 2)
  return `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1}, ${edge.x2 - dx} ${edge.y2}, ${edge.x2} ${edge.y2}`
}
