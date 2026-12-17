import { describe, expect, it } from "vitest"
import { parseStudyReference, studyReferenceLabel, studyReferenceQuestion, studyReferenceWire } from "../../src/core/references.ts"

const ref = { parentSessionId: "session-main", sourceMessageId: "m1", sourceSeq: 5, sourceKind: "selection" as const, quote: "Cube 单元" }

describe("study references", () => {
  it("wraps and parses a selection reference", () => {
    const wire = studyReferenceWire(ref, "why?")
    expect(wire).toContain("<study_reference>")
    const inner = wire.slice(wire.indexOf(">") + 1, wire.lastIndexOf("</study_reference>"))
    const parsed = parseStudyReference(JSON.parse(inner))
    expect(parsed.quote).toBe("Cube 单元")
    expect(parsed.sourceSeq).toBe(5)
  })

  it("strips reference tags from the typed question", () => {
    const wire = studyReferenceWire(ref, "")
    expect(studyReferenceQuestion(`${wire} 为什么能加速`)).toBe("为什么能加速")
  })

  it("labels turn and selection references", () => {
    expect(studyReferenceLabel({ ...ref, sourceKind: "turn", quote: "" })).toBe("整个回合")
    expect(studyReferenceLabel(ref)).toContain("选文")
  })

  it("rejects malformed references", () => {
    expect(() => parseStudyReference({})).toThrow()
    expect(() => parseStudyReference({ ...ref, sourceSeq: -1 })).toThrow()
    expect(() => parseStudyReference({ ...ref, sourceKind: "other" })).toThrow()
  })
})