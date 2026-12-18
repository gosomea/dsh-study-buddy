import { describe, expect, it } from "vitest"
import { collapsedIds, ancestorIds, parentIdsOf, revealInTree, toggleExpanded } from "../../src/client/tree/collapse.ts"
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
  add("a1x", "a1")
  return t
}

describe("default-collapsed tree state", () => {
  it("starts collapsed for every node that has children", () => {
    const t = tree()
    expect([...parentIdsOf(t)].sort()).toEqual(["a", "a1", "node_root"])
    expect([...collapsedIds(t, new Set())].sort()).toEqual(["a", "a1", "node_root"])
    // leaves never need expansion, but keeping them in a set is harmless
    expect([...collapsedIds(t, new Set(["node_root"]))].sort()).toEqual(["a", "a1"])
  })

  it("reveals the ancestor path of the focused node", () => {
    const t = tree()
    expect(ancestorIds(t, "a1x")).toEqual(["node_root", "a", "a1"])
    const revealed = revealInTree(t, new Set(), "a1x")
    expect([...revealed].sort()).toEqual(["a", "a1", "node_root"])
    // the focused node itself is not expanded by revealing its path
    expect(revealed.has("a1x")).toBe(false)
  })

  it("toggles one node without touching others", () => {
    const first = toggleExpanded(new Set(), "node_root", true)
    expect([...first]).toEqual(["node_root"])
    const second = toggleExpanded(first, "a", true)
    expect([...second].sort()).toEqual(["a", "node_root"])
    expect([...toggleExpanded(second, "node_root", false)]).toEqual(["a"])
  })
})
