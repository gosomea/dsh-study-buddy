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

export const NODE_WIDTH = 220
export const NODE_HEIGHT = 96
export const COL_GAP = 64
export const ROW_GAP = 20

interface Cursor { y: number }

/**
 * Compute the horizontal tree layout for the visible (non-collapsed) nodes.
 * @param tree - The session tree.
 * @param collapsed - Node ids whose subtree is collapsed.
 * @returns Positioned nodes and parent→child edges.
 */
export function layoutTree(tree: StudyTree, collapsed: ReadonlySet<string>): TreeLayout {
  const byParent = new Map<string, StudyNode[]>()
  for (const node of tree.nodes) {
    if (node.parentNodeId === undefined) continue
    const list = byParent.get(node.parentNodeId) ?? []
    list.push(node)
    byParent.set(node.parentNodeId, list)
  }
  for (const list of byParent.values()) list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  const nodes: LayoutNode[] = []
  const edges: LayoutEdge[] = []
  const byId = new Map<string, LayoutNode>()
  const cursor: Cursor = { y: 0 }

  const place = (node: StudyNode, depth: number): LayoutNode => {
    const isCollapsed = collapsed.has(node.id)
    const children = isCollapsed ? [] : (byParent.get(node.id) ?? [])
    const x = depth * (NODE_WIDTH + COL_GAP)
    let placed: LayoutNode
    if (children.length === 0) {
      placed = { node, depth, x, y: cursor.y, width: NODE_WIDTH, height: NODE_HEIGHT }
      cursor.y += NODE_HEIGHT + ROW_GAP
    } else {
      const childLayouts = children.map(child => place(child, depth + 1))
      const top = childLayouts[0]?.y ?? cursor.y
      const last = childLayouts[childLayouts.length - 1]
      const bottom = (last?.y ?? cursor.y) + NODE_HEIGHT
      const y = top + (bottom - top - NODE_HEIGHT) / 2
      placed = { node, depth, x, y, width: NODE_WIDTH, height: NODE_HEIGHT }
      for (const child of childLayouts) {
        edges.push({ from: node.id, to: child.node.id, x1: x + NODE_WIDTH, y1: y + NODE_HEIGHT / 2, x2: child.x, y2: child.y + NODE_HEIGHT / 2 })
      }
    }
    nodes.push(placed)
    byId.set(node.id, placed)
    return placed
  }

  const root = tree.nodes.find(node => node.id === tree.rootNodeId)
  if (root !== undefined) place(root, 0)

  const maxX = nodes.reduce((max, n) => Math.max(max, n.x + NODE_WIDTH), 0)
  return { nodes, edges, width: maxX, height: cursor.y }
}

/** Smooth cubic path for one edge. */
export function edgePath(edge: LayoutEdge): string {
  const dx = Math.max(32, (edge.x2 - edge.x1) / 2)
  return `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1}, ${edge.x2 - dx} ${edge.y2}, ${edge.x2} ${edge.y2}`
}