import { describe, expect, it } from "vitest"
import { resolveMainSessionId } from "../../src/host/sessions.ts"

/** A tiny session query stub returning the header for each seeded session id. */
function ctxWith(headers: Record<string, { origin?: string; parentSession?: string }>): { sessionQuery: { observeSession: (id: string) => Promise<unknown> } } {
  return {
    sessionQuery: {
      observeSession: async (id: string) => {
        const header = headers[id]
        if (header === undefined) throw new Error("not found")
        return { header: { id, ...header }, events: [], [Symbol.dispose]: () => {} }
      },
    },
  }
}

describe("resolveMainSessionId", () => {
  it("returns the session itself when it is not a side conversation", async () => {
    const ctx = ctxWith({ "session-main": {} })
    expect(await resolveMainSessionId(ctx as never, "session-main")).toBe("session-main")
  })

  it("follows parentSession through nested side forks to the main conversation", async () => {
    const ctx = ctxWith({
      "session-main": {},
      "session-side1": { origin: "side", parentSession: "session-main" },
      "session-side2": { origin: "side", parentSession: "session-side1" },
    })
    expect(await resolveMainSessionId(ctx as never, "session-side2")).toBe("session-main")
  })

  it("falls back to the input when the session cannot be observed", async () => {
    const ctx = ctxWith({})
    expect(await resolveMainSessionId(ctx as never, "session-gone")).toBe("session-gone")
  })
})