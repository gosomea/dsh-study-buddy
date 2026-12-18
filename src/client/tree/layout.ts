/** Pure horizontal-tree layout: depth = column, siblings stacked, parent centered on its children; turn nodes (mainline) and turn rows (nested). */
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

/** A virtual turn node shown in the second column under the mainline root (D26). */
export interface TurnNode {
  /** Virtual id: `${rootNodeId}#${turn}`. */
  id: string
  /** The mainline root node id. */
  nodeId: string
  turn: number
  x: number
  y: number
  width: number
  height: number
  /** First human question of that turn, when known. */
  question: string
  /** Seq of the turn/start event, for jumping back to this turn. */
  seq?: number
  /** Visible children connected to this turn node. */
  childIds: string[]
  /** All children anchored on this turn, including hidden ones. */
  childCount: number
  /** Whether this turn has any anchored children at all. */
  hasChildren: boolean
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
  /** 'row' marks the short card → turn-row connector; 'turn' the mainline card → turn-node connector. */
  kind?: "row" | "turn"
}

export interface TreeLayout {
  nodes: LayoutNode[]
  edges: LayoutEdge[]
  /** Turn rows for nested parents: every parent turn that has at least one visible child anchored on it. */
  rows: TurnRow[]
  /** Mainline virtual turn nodes (one per mainline turn, including turns without children). */
  turns: TurnNode[]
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
/** Turn row in the gap between a nested parent card and its child column. */
export const TURN_ROW_WIDTH = 48
export const TURN_ROW_HEIGHT = 20
export const TURN_ROW_INSET = 4
/** Mainline virtual turn node in the second column. */
export const TURN_NODE_WIDTH = 208
export const TURN_NODE_HEIGHT = 72

/** Virtual turn node id for one mainline turn. */
export function turnNodeId(rootNodeId: string, turn: number): string {
  return `${rootNodeId}#${turn}`
}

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
 * The mainline root turns its direct children into a second column of virtual turn nodes (D26):
 * every mainline turn gets a node, and a turn node shows its children only when its id is in `expanded`.
 * Nested nodes keep the D24 turn rows in the column gap: one row per anchored turn with visible children.
 * @param tree - The session tree.
 * @param collapsed - Node ids whose subtree is collapsed.
 * @param offsets - Per-node manual offsets (node id → offset).
 * @param ownTurns - Per-node own turns for turn-node / row questions (node id → turns).
 * @param expanded - Expanded virtual turn node ids (`${rootNodeId}#${turn}`); turn nodes are collapsed by default.
 * @returns Positioned nodes, turn nodes, turn rows and edges.
 */
export function layoutTree(
  tree: StudyTree,
  collapsed: ReadonlySet<string>,
  offsets: Readonly<Record<string, NodeOffset>> = {},
  ownTurns: Readonly<Record<string, readonly StudyNodeTurn[]>> = {},
  expanded: ReadonlySet<string> = new Set<string>(),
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
  const turns: TurnNode[] = []
  const childIds = new Map<string, string[]>()
  const cursor: Cursor = { y: PADDING }

  const turnOf = (nodeId: string, turn: number): StudyNodeTurn | undefined =>
    ownTurns[nodeId]?.find(entry => entry.turn === turn)

  const px = (depth: number): number => PADDING + depth * (NODE_WIDTH + COL_GAP)

  /** Place the mainline root and its virtual turn-node column. */
  const placeRoot = (node: StudyNode, depth: number): LayoutNode => {
    const rootChildren = collapsed.has(node.id) ? [] : (byParent.get(node.id) ?? [])
    const offset = offsets[node.id]
    const x = Math.max(0, px(depth) + (offset?.x ?? 0))
    const make = (y: number): LayoutNode => {
      const placed: LayoutNode = { node, depth, x, y: Math.max(0, y + (offset?.y ?? 0)), width: NODE_WIDTH, height: NODE_HEIGHT }
      return placed
    }
    if (collapsed.has(node.id)) {
      // A collapsed root card hides its whole second-level turn column too (D25/D26).
      const placed = make(cursor.y)
      cursor.y += NODE_HEIGHT + ROW_GAP
      nodes.push(placed)
      childIds.set(node.id, [])
      return placed
    }
    const turnNumbers = new Set<number>()
    for (const entry of ownTurns[node.id] ?? []) turnNumbers.add(entry.turn)
    for (const child of rootChildren) {
      const turn = child.anchor?.turn
      if (typeof turn === "number") turnNumbers.add(turn)
    }
    const groups = anchorGroups(rootChildren)
    const sortedTurns = [...turnNumbers].sort((a, b) => a - b)
    const topLevel: { y: number; bottom: number }[] = []
    for (const turn of sortedTurns) {
      const id = turnNodeId(node.id, turn)
      const group = groups.get(turn) ?? []
      const open = expanded.has(id)
      const childLayouts = open ? group.map(child => place(child, depth + 2)) : []
      let y: number
      if (childLayouts.length > 0) {
        const centers = childLayouts.map(child => child.y + NODE_HEIGHT / 2)
        const center = (Math.min(...centers) + Math.max(...centers)) / 2
        y = center - TURN_NODE_HEIGHT / 2
      } else {
        y = cursor.y
        cursor.y += TURN_NODE_HEIGHT + ROW_GAP
      }
      const entry = turnOf(node.id, turn)
      const placedTurn: TurnNode = {
        id, nodeId: node.id, turn,
        x: x + NODE_WIDTH + TURN_ROW_INSET,
        y: Math.max(0, y + (offset?.y ?? 0)),
        width: TURN_NODE_WIDTH, height: TURN_NODE_HEIGHT,
        question: entry?.question ?? "",
        ...(entry?.seq === undefined ? {} : { seq: entry.seq }),
        childIds: childLayouts.map(child => child.node.id),
        childCount: group.length,
        hasChildren: group.length > 0,
      }
      turns.push(placedTurn)
      topLevel.push({ y: placedTurn.y, bottom: placedTurn.y + TURN_NODE_HEIGHT })
    }
    // Unanchored (legacy) children stay directly under the root; when no turn nodes exist they keep the next column.
    const direct = rootChildren.filter(child => typeof child.anchor?.turn !== "number")
    const directDepth = sortedTurns.length > 0 ? depth + 2 : depth + 1
    for (const child of direct) {
      const placed = place(child, directDepth)
      topLevel.push({ y: placed.y, bottom: placed.y + NODE_HEIGHT })
    }
    if (topLevel.length === 0) {
      const placed = make(cursor.y)
      cursor.y += NODE_HEIGHT + ROW_GAP
      nodes.push(placed)
      childIds.set(node.id, [])
      return placed
    }
    const top = Math.min(...topLevel.map(item => item.y))
    const bottom = Math.max(...topLevel.map(item => item.bottom))
    const placedRoot = make(top + (bottom - top - NODE_HEIGHT) / 2)
    nodes.push(placedRoot)
    childIds.set(node.id, rootChildren.map(child => child.id))
    return placedRoot
  }

  const place = (node: StudyNode, depth: number): LayoutNode => {
    if (node.id === tree.rootNodeId) return placeRoot(node, depth)
    const isCollapsed = collapsed.has(node.id)
    const children = isCollapsed ? [] : (byParent.get(node.id) ?? [])
    const x = px(depth)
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
        question: turnOf(node.id, turn)?.question ?? "",
        childIds: placedChildren.map(child => child.node.id),
      })
    }
    return placed
  }
  const root = tree.nodes.find(node => node.id === tree.rootNodeId)
  if (root !== undefined) place(root, 0)

  const byId = new Map(nodes.map(n => [n.node.id, n]))
  const rowByParentTurn = new Map(rows.map(row => [`${row.nodeId}#${row.turn}`, row]))
  const rootNode = root === undefined ? undefined : byId.get(root.id)
  const edges: LayoutEdge[] = []
  if (rootNode !== undefined) {
    for (const turn of turns) {
      if (turn.nodeId !== rootNode.node.id) continue
      edges.push({
        from: rootNode.node.id, to: turn.id, fromTurn: turn.turn, kind: "turn",
        x1: rootNode.x + NODE_WIDTH, y1: rootNode.y + NODE_HEIGHT / 2,
        x2: turn.x, y2: turn.y + turn.height / 2,
      })
      for (const childId of turn.childIds) {
        const child = byId.get(childId)
        if (child === undefined) continue
        edges.push({
          from: turn.id, to: childId, fromTurn: turn.turn,
          x1: turn.x + turn.width, y1: turn.y + turn.height / 2,
          x2: child.x, y2: child.y + NODE_HEIGHT / 2,
        })
      }
    }
  }
  for (const node of nodes) {
    const isRoot = node.node.id === rootNode?.node.id
    for (const childId of childIds.get(node.node.id) ?? []) {
      const child = byId.get(childId)
      if (child === undefined) continue
      if (isRoot) {
        // Mainline children with a turn anchor are connected through their turn node above.
        if (typeof child.node.anchor?.turn === "number") continue
        edges.push({
          from: node.node.id, to: childId,
          x1: node.x + NODE_WIDTH, y1: node.y + NODE_HEIGHT / 2,
          x2: child.x, y2: child.y + NODE_HEIGHT / 2,
        })
        continue
      }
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
    ...turns.map(turn => turn.x + TURN_NODE_WIDTH),
  )
  const maxY = Math.max(
    PADDING * 2,
    ...nodes.map(n => n.y + NODE_HEIGHT),
    ...rows.map(row => row.y + TURN_ROW_HEIGHT),
    ...turns.map(turn => turn.y + TURN_NODE_HEIGHT),
  )
  return { nodes, edges, rows, turns, width: maxX + PADDING, height: maxY + PADDING }
}

/** Smooth cubic path for one edge. */
export function edgePath(edge: LayoutEdge): string {
  const dx = Math.max(32, (edge.x2 - edge.x1) / 2)
  return `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1}, ${edge.x2 - dx} ${edge.y2}, ${edge.x2} ${edge.y2}`
}
