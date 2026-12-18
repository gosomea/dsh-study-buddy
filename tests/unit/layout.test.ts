import { describe, expect, it } from "vitest"
import { layoutTree, edgePath, NODE_WIDTH, NODE_HEIGHT } from "../../src/client/tree/layout.ts"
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

function anchoredTree(): { tree: ReturnType<typeof createEmptyTree>; turns: Record<string, { turn: number; question: string }[]> } {
  const t = createEmptyTree("session-main")
  const now = new Date().toISOString()
  const add = (id: string, parent: string, turn?: number): void => {
    t.nodes.push({ id, sessionId: `s-${id}` as StudyNode["sessionId"], parentNodeId: parent, included: true, createdAt: now, updatedAt: now, ...(turn === undefined ? {} : { anchor: { kind: "turn" as const, turn, seq: 0 } }) })
  }
  add("a", "node_root", 1)
  add("b", "node_root", 3)
  add("a1", "a", 2)
  add("a2", "a", 2)
  add("loose", "node_root")
  return { tree: t, turns: { node_root: [{ turn: 1, question: "主问题 1" }, { turn: 2, question: "无子回合" }, { turn: 3, question: "主问题 3" }], a: [{ turn: 2, question: "追问 2" }] } }
}

describe("layoutTree turn rows", () => {
  it("shows one row per parent turn that has visible children, with the turn question", () => {
    const { tree, turns } = anchoredTree()
    const layout = layoutTree(tree, new Set(), {}, turns)
    const rootRows = layout.rows.filter(row => row.nodeId === "node_root").map(row => row.turn)
    expect(rootRows).toEqual([1, 3])
    // turn 2 has no root child, so no row
    expect(rootRows).not.toContain(2)
    expect(layout.rows.find(row => row.nodeId === "node_root" && row.turn === 1)?.question).toBe("主问题 1")
    expect(layout.rows.find(row => row.nodeId === "a" && row.turn === 2)?.question).toBe("追问 2")
  })

  it("connects children through their turn row and falls back to the card center without an anchor", () => {
    const { tree, turns } = anchoredTree()
    const layout = layoutTree(tree, new Set(), {}, turns)
    const row = layout.rows.find(entry => entry.nodeId === "node_root" && entry.turn === 1)!
    // card → row connector starts at the parent card right edge
    const link = layout.edges.find(edge => edge.kind === "row" && edge.to === `node_root#1`)!
    expect(link.x2).toBe(row.x)
    expect(link.y1).toBe(layout.nodes.find(n => n.node.id === "node_root")!.y + NODE_HEIGHT / 2)
    // row → child edges start at the row right edge with the child center as target
    const a = layout.nodes.find(n => n.node.id === "a")!
    const toA = layout.edges.find(edge => edge.to === "a" && edge.fromTurn === 1)!
    expect(toA.x1).toBe(row.x + row.width)
    expect(toA.y2).toBe(a.y + NODE_HEIGHT / 2)
    // sibling anchored on the same turn shares the row
    expect(layout.edges.filter(edge => edge.kind === "row" && edge.to === "node_root#1")).toHaveLength(1)
    // a node anchored on the parent turn 2 leaves from a's row, not from the root
    const toA1 = layout.edges.find(edge => edge.to === "a1")!
    expect(toA1.from).toBe("a")
    expect(toA1.fromTurn).toBe(2)
    // an unanchored child falls back to a direct center edge
    const toLoose = layout.edges.find(edge => edge.to === "loose")!
    expect(toLoose.fromTurn).toBeUndefined()
    expect(toLoose.x1).toBe(layout.nodes.find(n => n.node.id === "node_root")!.x + NODE_WIDTH)
  })

  it("hides rows of collapsed parents", () => {
    const { tree, turns } = anchoredTree()
    const layout = layoutTree(tree, new Set(["a"]), {}, turns)
    expect(layout.rows.some(row => row.nodeId === "a")).toBe(false)
    expect(layout.nodes.find(n => n.node.id === "a1")).toBeUndefined()
  })
});
