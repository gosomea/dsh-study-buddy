import { describe, expect, it } from "vitest"
import { childrenOf, createEmptyTree, depthOf, findNode, pathTo, preOrder, siblingsOf, subtreeIds } from "../../src/core/tree.ts"
import type { StudyNode } from "../../src/contract/types.ts"

function makeTree(): ReturnType<typeof createEmptyTree> {
  const tree = createEmptyTree("session-main")
  const now = new Date().toISOString()
  const add = (id: string, parentNodeId: string): void => {
    tree.nodes.push({ id, sessionId: `session-${id}` as StudyNode["sessionId"], parentNodeId, included: true, createdAt: now, updatedAt: now })
  }
  add("a", "node_root")
  add("b", "node_root")
  add("a1", "a")
  add("a2", "a")
  add("a1x", "a1")
  return tree
}

describe("session tree", () => {
  it("creates an empty tree with a single included root bound to the main session", () => {
    const tree = createEmptyTree("session-main")
    expect(tree.version).toBe(2)
    expect(tree.rootNodeId).toBe("node_root")
    expect(tree.nodes).toHaveLength(1)
    expect(tree.nodes[0]?.sessionId).toBe("session-main")
    expect(tree.nodes[0]?.included).toBe(true)
  })

  it("finds nodes and computes depth", () => {
    const tree = makeTree()
    expect(findNode(tree, "a1x")?.id).toBe("a1x")
    expect(depthOf(tree, "node_root")).toBe(0)
    expect(depthOf(tree, "a")).toBe(1)
    expect(depthOf(tree, "a1x")).toBe(3)
    expect(depthOf(tree, "nope")).toBe(0)
  })

  it("lists children in creation order and siblings including self", () => {
    const tree = makeTree()
    expect(childrenOf(tree, "node_root").map(n => n.id)).toEqual(["a", "b"])
    expect(childrenOf(tree, "a").map(n => n.id)).toEqual(["a1", "a2"])
    expect(siblingsOf(tree, "a1").map(n => n.id)).toEqual(["a1", "a2"])
    expect(siblingsOf(tree, "node_root").map(n => n.id)).toEqual(["node_root"])
  })

  it("computes the ancestor path from root", () => {
    const tree = makeTree()
    expect(pathTo(tree, "a1x").map(n => n.id)).toEqual(["node_root", "a", "a1", "a1x"])
    expect(pathTo(tree, "node_root").map(n => n.id)).toEqual(["node_root"])
  })

  it("traverses pre-order (root first, depth recorded)", () => {
    const tree = makeTree()
    const order = preOrder(tree)
    expect(order.map(e => e.node.id)).toEqual(["node_root", "a", "a1", "a1x", "a2", "b"])
    expect(order.map(e => e.depth)).toEqual([0, 1, 2, 3, 2, 1])
  })

  it("collects subtree ids", () => {
    const tree = makeTree()
    expect(subtreeIds(tree, "a").sort()).toEqual(["a", "a1", "a1x", "a2"])
    expect(subtreeIds(tree, "b")).toEqual(["b"])
  })

  it("survives a parent cycle without infinite recursion", () => {
    const tree = makeTree()
    const a = findNode(tree, "a")
    if (a !== undefined) a.parentNodeId = "a1x"
    expect(depthOf(tree, "a")).toBeLessThan(10)
  })
})