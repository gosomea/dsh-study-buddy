import { describe, expect, it } from "vitest"
import { clearStudyService, provideStudyService } from "../../src/host/preset.ts"

// The service reference is module state; this covers provide/clear symmetry only.
describe("provideStudyService / clearStudyService", () => {
  it("clearing a different service is a no-op", () => {
    expect(() => { clearStudyService({} as never) }).not.toThrow()
  })
  it("providing then clearing the same service does not throw", () => {
    const service = {} as never
    expect(() => { provideStudyService(service); clearStudyService(service) }).not.toThrow()
  })
})