import { describe, expect, it } from "vitest"
import { createSideAskTargetStore } from "../../src/client/store.ts"

describe("sideAskTarget active node", () => {
  it("notifies subscribers when the visible active node changes", () => {
    const store = createSideAskTargetStore()
    let calls = 0
    const off = store.subscribeActive(() => { calls++ })
    expect(store.getActiveNode()).toBeUndefined()
    store.markActive("node_a", "session-main")
    expect(store.getActiveNode()).toEqual({ nodeId: "node_a", mainSessionId: "session-main" })
    expect(calls).toBe(1)
    // Same value again: no notification.
    store.markActive("node_a", "session-main")
    expect(calls).toBe(1)
    store.markActive(undefined)
    expect(store.getActiveNode()).toBeUndefined()
    expect(calls).toBe(2)
    off()
  })
})