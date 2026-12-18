/** Study reference: a source pointer carried inside the native user message, never a second chat log. */
export interface StudyReference {
  /** The session that owns the quoted turn (main session or a side node session). */
  parentSessionId: string
  sourceMessageId: string
  sourceSeq: number
  /** Turn number of the source message (for anchor creation; optional on old references). */
  sourceTurn?: number
  sourceKind: "selection" | "turn"
  quote: string
  textOffset?: number
}

export const STUDY_REFERENCE_TAG = "study_reference"

/** Validate a wire value into a StudyReference. */
export function parseStudyReference(value: unknown): StudyReference {
  if (typeof value !== "object" || value === null) throw new Error("无效的引用来源")
  const r = value as Partial<StudyReference>
  if (typeof r.parentSessionId !== "string" || r.parentSessionId === "") throw new Error("无效的引用来源")
  if (typeof r.sourceMessageId !== "string" || r.sourceMessageId === "") throw new Error("无效的引用来源")
  if (!Number.isSafeInteger(r.sourceSeq) || (r.sourceSeq ?? -1) < 0) throw new Error("无效的引用来源")
  if (r.sourceTurn !== undefined && (!Number.isSafeInteger(r.sourceTurn) || r.sourceTurn < 1)) throw new Error("无效的引用来源")
  if (r.sourceKind !== "selection" && r.sourceKind !== "turn") throw new Error("无效的引用来源")
  if (typeof r.quote !== "string" || r.quote.length > 4000) throw new Error("无效的引用来源")
  if (r.textOffset !== undefined && (!Number.isSafeInteger(r.textOffset) || r.textOffset < 0)) throw new Error("无效的引用位置")
  return {
    parentSessionId: r.parentSessionId,
    sourceMessageId: r.sourceMessageId,
    sourceSeq: r.sourceSeq as number,
    ...(r.sourceTurn === undefined ? {} : { sourceTurn: r.sourceTurn }),
    sourceKind: r.sourceKind,
    quote: r.quote,
    ...(r.textOffset === undefined ? {} : { textOffset: r.textOffset }),
  }
}

/** Readable chip label for one reference. */
export function studyReferenceLabel(r: StudyReference): string {
  return r.sourceKind === "turn" ? "整个回合" : `选文 · ${r.quote.replace(/\s+/g, " ").slice(0, 32)}`
}

/** Model-facing serialization embedded in the user message. */
export function studyReferenceWire(r: StudyReference, text: string): string {
  return `<${STUDY_REFERENCE_TAG}>${JSON.stringify({ ...r, text }).replace(/</g, "\\u003c")}</${STUDY_REFERENCE_TAG}>`
}

/** Strip reference tags from a user message, leaving the typed question. */
export function studyReferenceQuestion(text: string): string {
  return text.replace(/<study_reference>[\s\S]*?<\/study_reference>\s*/g, "").trim()
}
