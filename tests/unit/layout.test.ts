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

function anchoredTree(): { tree: ReturnType<typeof createEmptyTree>; turns: Record<string, { turn: number; question: string; seq?: number }[]> } {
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
  return { tree: t, turns: { node_root: [{ turn: 1, seq: 5, question: "主问题 1" }, { turn: 2, seq: 9, question: "无子回合" }, { turn: 3, seq: 13, question: "主问题 3" }], a: [{ turn: 2, seq: 21, question: "追问 2" }] } }
}

describe("layoutTree mainline turn nodes (D26)", () => {
  it("creates one turn node per mainline turn, including turns without children", () => {
    const { tree, turns } = anchoredTree()
    const layout = layoutTree(tree, new Set(), {}, turns)
    expect(layout.turns.filter(turn => turn.nodeId === "node_root").map(turn => turn.turn)).toEqual([1, 2, 3])
    const turn2 = layout.turns.find(turn => turn.id === "node_root#2")!
    expect(turn2.hasChildren).toBe(false)
    expect(turn2.childCount).toBe(0)
    expect(turn2.question).toBe("无子回合")
    expect(turn2.seq).toBe(9)
    // mainline turn nodes stand in the second column, one column right of the root
    const root = layout.nodes.find(n => n.node.id === "node_root")!
    expect(turn2.x).toBeGreaterThan(root.x + NODE_WIDTH)
    expect(layout.rows.some(row => row.nodeId === "node_root")).toBe(false)
  })

  it("keeps turn nodes collapsed until their id is expanded, then links the children through them", () => {
    const { tree, turns } = anchoredTree()
    const collapsedLayout = layoutTree(tree, new Set(), {}, turns)
    expect(collapsedLayout.nodes.find(n => n.node.id === "a")).toBeUndefined()
    expect(collapsedLayout.edges.some(edge => edge.kind === "turn")).toBe(true)
    const expandedLayout = layoutTree(tree, new Set(), {}, turns, new Set(["node_root#1"]))
    const turn = expandedLayout.turns.find(entry => entry.id === "node_root#1")!
    const a = expandedLayout.nodes.find(n => n.node.id === "a")!
    expect(turn.childIds).toEqual(["a"])
    expect(a.depth).toBe(2)
    // the mainline card connects to the turn node, then the turn node to the side-question child
    const link = expandedLayout.edges.find(edge => edge.kind === "turn" && edge.to === "node_root#1")!
    expect(link.x1).toBe(expandedLayout.nodes.find(n => n.node.id === "node_root")!.x + NODE_WIDTH)
    expect(link.x2).toBe(turn.x)
    const toA = expandedLayout.edges.find(edge => edge.to === "a")!
    expect(toA.from).toBe("node_root#1")
    expect(toA.x1).toBe(turn.x + turn.width)
    expect(toA.y2).toBe(a.y + NODE_HEIGHT / 2)
    // unexpanded turn 3 stays a leaf turn node
    expect(expandedLayout.nodes.find(n => n.node.id === "b")).toBeUndefined()
  })

  it("keeps D24 turn rows for nested side-question nodes, and falls back to a direct edge without an anchor", () => {
    const { tree, turns } = anchoredTree()
    const layout = layoutTree(tree, new Set(), {}, turns, new Set(["node_root#1"]))
    const row = layout.rows.find(entry => entry.nodeId === "a" && entry.turn === 2)!
    expect(row.question).toBe("追问 2")
    const link = layout.edges.find(edge => edge.kind === "row" && edge.to === "a#2")!
    expect(link.x2).toBe(row.x)
    const toA1 = layout.edges.find(edge => edge.to === "a1")!
    expect(toA1.from).toBe("a")
    expect(toA1.fromTurn).toBe(2)
    expect(toA1.x1).toBe(row.x + row.width)
    expect(layout.nodes.find(n => n.node.id === "a")!.depth).toBe(2)
    expect(layout.nodes.find(n => n.node.id === "a1")!.depth).toBe(3)
    // unanchored root child falls back to a direct center edge from the root card
    const toLoose = layout.edges.find(edge => edge.to === "loose")!
    expect(toLoose.fromTurn).toBeUndefined()
    expect(toLoose.x1).toBe(layout.nodes.find(n => n.node.id === "node_root")!.x + NODE_WIDTH)
  })

  it("hides a root's turn nodes when the root card is collapsed and nested rows when the parent is collapsed", () => {
    const { tree, turns } = anchoredTree()
    const rootCollapsed = layoutTree(tree, new Set(["node_root"]), {}, turns, new Set(["node_root#1"]))
    expect(rootCollapsed.turns).toEqual([])
    expect(rootCollapsed.edges.filter(edge => edge.from === "node_root")).toEqual([])
    const parentCollapsed = layoutTree(tree, new Set(["a"]), {}, turns, new Set(["node_root#1"]))
    expect(parentCollapsed.rows.some(row => row.nodeId === "a")).toBe(false)
    expect(parentCollapsed.nodes.find(n => n.node.id === "a1")).toBeUndefined()
  })
})
