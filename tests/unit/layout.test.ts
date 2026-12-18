import { describe, expect, it } from "vitest"
import { layoutTree, edgePath } from "../../src/client/tree/layout.ts"
import { createEmptyTree } from "../../src/core/tree.ts"
import type { StudyNode } from "../../src/contract/types.ts"

function tree(): ReturnType<typeof createEmptyTree> {
  const t = createEmptyTree("session-main")
  const now = new Date().toISOString()
  const add = (id: string, parent: string): void => {
    t.nodes.push({ id, sessionId: `s-${id}` as StudyNode["sessionId"], parentNodeId: parent, included: true, createdAt: now, updatedAt: now })
  }
  add("a", "node_root")
  add("b", "node_root")
  add("a1", "a")
  return t
}

describe("layoutTree", () => {
  it("places depth as columns and stacks siblings", () => {
    const layout = layoutTree(tree(), new Set())
    const root = layout.nodes.find(n => n.node.id === "node_root")
    const a = layout.nodes.find(n => n.node.id === "a")
    const b = layout.nodes.find(n => n.node.id === "b")
    const a1 = layout.nodes.find(n => n.node.id === "a1")
    expect(root?.depth).toBe(0)
    expect(a?.depth).toBe(1)
    expect(a1?.depth).toBe(2)
    expect((a?.x ?? 0)).toBeGreaterThan(root?.x ?? -1)
    expect((a1?.x ?? 0)).toBeGreaterThan(a?.x ?? -1)
    // siblings a and b do not overlap vertically
    expect(a?.y).not.toBe(b?.y)
    expect(layout.edges.length).toBe(3)
  })

  it("collapses a subtree", () => {
    const layout = layoutTree(tree(), new Set(["a"]))
    expect(layout.nodes.find(n => n.node.id === "a1")).toBeUndefined()
    expect(layout.nodes.find(n => n.node.id === "a")).toBeDefined()
  })

  it("applies manual offsets without changing relationships or parent position", () => {
    const baseLayout = layoutTree(tree(), new Set())
    const moved = layoutTree(tree(), new Set(), { a: { x: 120, y: 40 } })
    const baseRoot = baseLayout.nodes.find(n => n.node.id === "node_root")
    const baseA = baseLayout.nodes.find(n => n.node.id === "a")
    const baseA1 = baseLayout.nodes.find(n => n.node.id === "a1")
    const movedA = moved.nodes.find(n => n.node.id === "a")
    const movedRoot = moved.nodes.find(n => n.node.id === "node_root")
    const movedA1 = moved.nodes.find(n => n.node.id === "a1")
    expect((movedA?.x ?? 0)).toBeGreaterThan(baseA?.x ?? 0)
    // root and a1 keep their own automatic layout; only the viewport origin shifts.
    expect((movedRoot?.x ?? 0) - (movedA1?.x ?? 0)).toBe((baseRoot?.x ?? 0) - (baseA1?.x ?? 0))
    expect(moved.edges.length).toBe(3)
    expect(moved.edges.find(e => e.from === "a")?.x1).toBe((movedA?.x ?? 0) + movedA!.width)
  })

  it("produces a smooth edge path", () => {
    const layout = layoutTree(tree(), new Set())
    const path = edgePath(layout.edges[0]!)
    expect(path.startsWith("M ")).toBe(true)
    expect(path).toContain("C ")
  })
})