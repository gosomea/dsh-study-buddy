import { describe, expect, it } from "vitest"
import { selectionMenuHeight, selectionMenuItems } from "../../src/client/selection-menu.ts"

describe("selectionMenuItems", () => {
  it("offers all three actions in the main conversation when a side ask is visible", () => {
    expect(selectionMenuItems({ hasActiveSideAsk: true, embedded: false })).toEqual(["append", "new", "main"])
  })
  it("offers only new when no side ask is visible", () => {
    expect(selectionMenuItems({ hasActiveSideAsk: false, embedded: false })).toEqual(["new", "main"])
  })
  it("never cites to the main conversation from an embedded side chat", () => {
    expect(selectionMenuItems({ hasActiveSideAsk: true, embedded: true })).toEqual(["append", "new"])
    expect(selectionMenuItems({ hasActiveSideAsk: false, embedded: true })).toEqual(["new"])
  })
})

describe("selectionMenuHeight", () => {
  it("grows with the visible item count", () => {
    expect(selectionMenuHeight(3) - selectionMenuHeight(2)).toBe(28)
    expect(selectionMenuHeight(2)).toBe(64)
  })
})
