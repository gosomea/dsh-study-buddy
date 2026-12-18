// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { renderedText, sourceRange, captureSourceSelection } from "../../src/client/source-highlight.ts"

function row(html: string): HTMLElement {
  const el = document.createElement("div")
  el.innerHTML = html
  document.body.appendChild(el)
  return el
}

describe("source-highlight projection", () => {
  it("projects visible text ignoring buttons and layout whitespace", () => {
    const el = row(`<div><p>hello <button>copy</button>world</p><p>second</p></div>`)
    const { text } = renderedText(el)
    expect(text).toBe("hello world second")
    document.body.innerHTML = ""
  })

  it("resolves a quote to a DOM range by textOffset and rejects ambiguous matches", () => {
    const el = row(`<p>alpha beta gamma alpha beta gamma</p>`)
    const range = sourceRange(el, "alpha beta", 17)
    expect(range).toBeDefined()
    expect(range?.toString()).toBe("alpha beta")
    expect(sourceRange(el, "alpha beta", undefined)).toBeUndefined()
    document.body.innerHTML = ""
  })

  it("captures a selection with its source offset", () => {
    const el = row(`<p>one two three</p>`)
    const text = el.querySelector("p")!.firstChild!
    const range = document.createRange()
    range.setStart(text, 4)
    range.setEnd(text, 7)
    const selected = window.getSelection()!
    selected.removeAllRanges()
    selected.addRange(range)
    const captured = captureSourceSelection(el, range)
    expect(captured?.quote).toBe("two")
    expect(typeof captured?.sourceOffset).toBe("number")
    document.body.innerHTML = ""
  })
})