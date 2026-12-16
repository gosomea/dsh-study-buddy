/** Pure session-tree structure helpers shared by Host and Client. */
import type { StudyNode, StudyTree } from "../contract/types.ts"
import type { SessionId } from "@deepseek-ai/dsh-session/types"

/** Create an empty v2 tree whose only node is the root bound to the main session. */
export function createEmptyTree(mainSessionId: string): StudyTree {
  const now = new Date().toISOString()
  const root: StudyNode = { id: "node_root", sessionId: mainSessionId as SessionId, included: true, createdAt: now, updatedAt: now }
  return { version: 2, mainSessionId: mainSessionId as SessionId, rootNodeId: root.id, nodes: [root], updatedAt: now }
}

/** Find a node by id. */
export function findNode(tree: StudyTree, id: string): StudyNode | undefined {
  return tree.nodes.find(node => node.id === id)
}

/** Direct children of a node, in creation order. */
export function childrenOf(tree: StudyTree, id: string): StudyNode[] {
  return tree.nodes.filter(node => node.parentNodeId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** Depth of a node: root is 0. Cycles stop at the seen set. */
export function depthOf(tree: StudyTree, id: string): number {
  let depth = 0
  let cursor = findNode(tree, id)
  const seen = new Set<string>()
  while (cursor?.parentNodeId !== undefined && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    depth += 1
    cursor = findNode(tree, cursor.parentNodeId)
  }
  return depth
}

/** Ancestor chain from the root to the node (inclusive). */
export function pathTo(tree: StudyTree, id: string): StudyNode[] {
  const path: StudyNode[] = []
  let cursor = findNode(tree, id)
  const seen = new Set<string>()
  while (cursor !== undefined && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    path.unshift(cursor)
    cursor = cursor.parentNodeId === undefined ? undefined : findNode(tree, cursor.parentNodeId)
  }
  return path
}

/** Sibling nodes of a node (same parent), including itself, in creation order. */
export function siblingsOf(tree: StudyTree, id: string): StudyNode[] {
  const node = findNode(tree, id)
  if (node === undefined) return []
  return node.parentNodeId === undefined ? [node] : childrenOf(tree, node.parentNodeId)
}

/** Pre-order traversal of the whole tree (root first, then each subtree in creation order). */
export function preOrder(tree: StudyTree): { node: StudyNode; depth: number }[] {
  const result: { node: StudyNode; depth: number }[] = []
  const visit = (id: string, depth: number): void => {
    const node = findNode(tree, id)
    if (node === undefined) return
    result.push({ node, depth })
    for (const child of childrenOf(tree, id)) visit(child.id, depth + 1)
  }
  visit(tree.rootNodeId, 0)
  return result
}

/** Ids of a node and all its descendants (the subtree). */
export function subtreeIds(tree: StudyTree, id: string): string[] {
  return preOrder({ ...tree, rootNodeId: id }).map(entry => entry.node.id)
}