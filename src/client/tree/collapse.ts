/** Pure expansion state for a default-collapsed session tree. */
import type { StudyTree } from "../../contract/types.ts"
import { pathTo } from "../../core/tree.ts"
import { turnNodeId } from "./layout.ts"

/** Ids of nodes that have at least one direct child in the given tree. */
export function parentIdsOf(tree: StudyTree): Set<string> {
  const parents = new Set<string>()
  for (const node of tree.nodes) {
    if (node.parentNodeId !== undefined) parents.add(node.parentNodeId)
  }
  return parents
}

/** Collapsed ids for a default-collapsed tree: every parent that is not explicitly expanded. */
export function collapsedIds(tree: StudyTree, expanded: ReadonlySet<string>): Set<string> {
  const collapsed = new Set<string>()
  for (const id of parentIdsOf(tree)) {
    if (!expanded.has(id)) collapsed.add(id)
  }
  return collapsed
}

/** Ancestor ids of a node (root first, the node itself excluded). */
export function ancestorIds(tree: StudyTree, id: string): string[] {
  return pathTo(tree, id).slice(0, -1).map(node => node.id)
}

/** Expanded ids after revealing one node: its ancestors (plus the mainline turn nodes on the path) and the manual expansions already present. */
export function revealInTree(tree: StudyTree, expanded: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(expanded)
  const path = pathTo(tree, id)
  for (const ancestor of path.slice(0, -1)) {
    next.add(ancestor.id)
    // The direct child of the root is shown through its virtual mainline turn node (D26).
    if (ancestor.id === tree.rootNodeId) {
      const turn = path[1]?.anchor?.turn
      if (typeof turn === "number") next.add(turnNodeId(ancestor.id, turn))
    }
  }
  return next
}

/** Toggle one node's expansion state and return a new set. */
export function toggleExpanded(expanded: ReadonlySet<string>, id: string, open: boolean): Set<string> {
  const next = new Set(expanded)
  if (open) next.add(id)
  else next.delete(id)
  return next
}
