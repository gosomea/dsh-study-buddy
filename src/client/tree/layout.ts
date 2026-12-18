/** Pure horizontal-tree layout: depth = column, siblings stacked, parent centered on its children. */
import type { StudyNode, StudyTree } from "../../contract/types.ts"

export interface LayoutNode {
  node: StudyNode
  depth: number
  x: number
  y: number
  width: number
  height: number
}

export interface LayoutEdge {
  from: string
  to: string
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface TreeLayout {
  nodes: LayoutNode[]
  edges: LayoutEdge[]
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

interface Cursor { y: number }

/**
 * Compute the horizontal tree layout for the visible (non-collapsed) nodes.
 * Manual offsets move a card freely without changing tree relationships or other cards.
 * @param tree - The session tree.
 * @param collapsed - Node ids whose subtree is collapsed.
 * @param offsets - Per-node manual offsets (node id → offset).
 * @returns Positioned nodes and parent→child edges.
 */
export function layoutTree(
  tree: StudyTree,
  collapsed: ReadonlySet<string>,
  offsets: Readonly<Record<string, NodeOffset>> = {},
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
  const childIds = new Map<string, string[]>()
  const cursor: Cursor = { y: PADDING }

  const place = (node: StudyNode, depth: number): LayoutNode => {
    const isCollapsed = collapsed.has(node.id)
    const children = isCollapsed ? [] : (byParent.get(node.id) ?? [])
    const x = PADDING + depth * (NODE_WIDTH + COL_GAP)
    let y: number
    if (children.length === 0) {
      y = cursor.y
      cursor.y += NODE_HEIGHT + ROW_GAP
    } else {
      const childLayouts = children.map(child => place(child, depth + 1))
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
    return placed
  }
  const root = tree.nodes.find(node => node.id === tree.rootNodeId)
  if (root !== undefined) place(root, 0)

  const byId = new Map(nodes.map(n => [n.node.id, n]))
  const edges: LayoutEdge[] = []
  for (const node of nodes) {
    for (const childId of childIds.get(node.node.id) ?? []) {
      const child = byId.get(childId)
      if (child === undefined) continue
      edges.push({
        from: node.node.id, to: childId,
        x1: node.x + NODE_WIDTH, y1: node.y + NODE_HEIGHT / 2,
        x2: child.x, y2: child.y + NODE_HEIGHT / 2,
      })
    }
  }

  const maxX = nodes.reduce((max, n) => Math.max(max, n.x + NODE_WIDTH), PADDING * 2)
  const maxY = nodes.reduce((max, n) => Math.max(max, n.y + NODE_HEIGHT), PADDING * 2)
  return { nodes, edges, width: maxX + PADDING, height: maxY + PADDING }
}

/** Smooth cubic path for one edge. */
export function edgePath(edge: LayoutEdge): string {
  const dx = Math.max(32, (edge.x2 - edge.x1) / 2)
  return `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1}, ${edge.x2 - dx} ${edge.y2}, ${edge.x2} ${edge.y2}`
}