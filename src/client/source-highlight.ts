/** Text-only DOM projection shared by selection capture, reference offsets, and exact source highlighting. */

const HIGHLIGHT_NAME = "study-buddy-reference"
const DURATION = 3000

interface RenderedText {
  nodes: Text[]
  text: string
  /** Offset of each text character inside the row DOM (UTF-16 positions). */
  positions: number[]
}

/** Project the visible message text of one assistant row, ignoring buttons, hidden nodes, and Markdown layout whitespace. */
export function renderedText(row: HTMLElement): RenderedText {
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  const positions: number[] = []
  let text = ""
  let offsetInDom = 0
  let previousBlock: Element | null = null
  const visible = new WeakMap<Element, boolean>()
  const isVisible = (element: Element | null): boolean => {
    if (element === null || element === row) return true
    const cached = visible.get(element)
    if (cached !== undefined) return cached
    const style = getComputedStyle(element)
    const result = !element.matches('button, [role="button"], script, style, svg, [aria-hidden="true"], [hidden]')
      && style.display !== "none" && style.visibility !== "hidden" && isVisible(element.parentElement)
    visible.set(element, result)
    return result
  }
  const append = (char: string, offset: number): void => {
    if (/\s/.test(char)) {
      if (!text.endsWith(" ")) { text += " "; positions.push(offset) }
    } else { text += char; positions.push(offset) }
  }
  for (const node of nodes) {
    const parent = node.parentElement
    if (isVisible(parent)) {
      const block = parent?.closest("p, div, pre, li, dt, dd, td, th, h1, h2, h3, h4, h5, h6, blockquote") ?? null
      if (text !== "" && block !== previousBlock) append(" ", offsetInDom)
      for (let i = 0; i < node.length; i++) append(node.data[i] ?? "", offsetInDom + i)
      previousBlock = block
    }
    offsetInDom += node.length
  }
  return { nodes, text, positions }
}

/** Capture only selected message text (never renderer chrome) plus its offset in the row projection. */
export function captureSourceSelection(row: HTMLElement, range: Range): { quote: string; sourceOffset: number } | undefined {
  const before = range.cloneRange()
  before.selectNodeContents(row)
  before.setEnd(range.startContainer, range.startOffset)
  const start = before.toString().length
  const end = start + range.toString().length
  const { text, positions } = renderedText(row)
  const from = positions.findIndex(offset => offset >= start)
  if (from < 0) return undefined
  let to = from
  while (to < positions.length && (positions[to] ?? 0) < end) to++
  const selected = text.slice(from, to)
  const quote = selected.trim()
  if (quote === "") return undefined
  return { quote, sourceOffset: positions[from + selected.length - selected.trimStart().length] ?? 0 }
}

/** Resolve a rendered quote to a DOM Range without confusing repeated text or Markdown layout whitespace. */
export function sourceRange(row: HTMLElement, quote: string, textOffset?: number): Range | undefined {
  if (quote.trim() === "") return undefined
  const { nodes, text, positions } = renderedText(row)
  const needle = quote.replace(/\s+/g, " ").trim()
  const matches: { start: number; end: number }[] = []
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
    matches.push({ start: positions[at] ?? 0, end: (positions[at + needle.length - 1] ?? 0) + 1 })
  }
  const match = matches.find(item => item.start === textOffset) ?? (matches.length === 1 ? matches[0] : undefined)
  if (match === undefined) return undefined
  const range = document.createRange()
  let offset = 0
  let began = false
  for (const node of nodes) {
    if (!began && offset + node.length > match.start) { range.setStart(node, match.start - offset); began = true }
    if (began && offset + node.length >= match.end) { range.setEnd(node, match.end - offset); return range }
    offset += node.length
  }
  return undefined
}

/** One replaceable visual jump; it never takes the editor selection or changes message content. */
export function createSourceHighlighter() {
  let dispose: (() => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const clear = (): void => {
    if (timer !== undefined) clearTimeout(timer)
    dispose?.()
    dispose = undefined
  }
  const hold = (cleanup: () => void): void => {
    dispose = cleanup
    timer = setTimeout(clear, DURATION)
  }
  return {
    clear,
    /** Highlight one DOM range (selection) and scroll it into the center of its conversation. */
    selection(range: Range, row: HTMLElement): void {
      clear()
      range.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: "instant" })
      const first = range.getClientRects?.()[0]
      const scroller = row.closest<HTMLElement>("[data-conversation-scroll]")
      if (first !== undefined && scroller !== null) {
        scroller.scrollBy({ top: first.top - scroller.getBoundingClientRect().top - scroller.clientHeight / 2, behavior: "instant" })
      }
      if (typeof CSS !== "undefined" && CSS.highlights !== undefined && typeof Highlight !== "undefined") {
        const highlight = new Highlight(range)
        CSS.highlights.set(HIGHLIGHT_NAME, highlight)
        hold(() => { if (CSS.highlights.get(HIGHLIGHT_NAME) === highlight) CSS.highlights.delete(HIGHLIGHT_NAME) })
      } else {
        // Geometry-only fallback for browsers without CSS Highlights; the message DOM stays owned by DSH.
        const overlay = document.createElement("div")
        overlay.className = "sb-reference-highlight-overlay"
        overlay.setAttribute("aria-hidden", "true")
        const paint = (): void => {
          overlay.replaceChildren(...Array.from(range.getClientRects()).map(rect => {
            const mark = document.createElement("span")
            Object.assign(mark.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
            return mark
          }))
        }
        document.body.append(overlay)
        paint()
        window.addEventListener("scroll", paint, true)
        window.addEventListener("resize", paint)
        hold(() => {
          overlay.remove()
          window.removeEventListener("scroll", paint, true)
          window.removeEventListener("resize", paint)
        })
      }
    },
    /** Flash every rendered row of one turn (whole-turn references). */
    turn(rows: readonly HTMLElement[]): void {
      clear()
      rows[0]?.scrollIntoView({ block: "center", behavior: "instant" })
      const animations = rows.map(row => row.animate([{ backgroundColor: "color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent)" }, { backgroundColor: "transparent" }], { duration: DURATION }))
      hold(() => { for (const animation of animations) animation.cancel() })
    },
  }
}

export type SourceHighlighter = ReturnType<typeof createSourceHighlighter>

/** CSS for the exact-selection highlight (injected once into the document head). */
export const SOURCE_HIGHLIGHT_CSS = "::highlight(study-buddy-reference){background-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 40%,transparent);color:var(--dsw-alias-label-primary)}.sb-reference-highlight-overlay{position:fixed;inset:0;z-index:1000;pointer-events:none}.sb-reference-highlight-overlay span{position:absolute;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 35%,transparent);border-radius:2px}"

/** Install the highlight stylesheet into the document head; returns the remover. */
export function installSourceHighlightCss(): () => void {
  const id = "study-buddy-source-highlight-style"
  let style = document.getElementById(id) as HTMLStyleElement | null
  if (style === null) {
    style = document.createElement("style")
    style.id = id
    style.textContent = SOURCE_HIGHLIGHT_CSS
    document.head.appendChild(style)
  }
  return () => { style?.remove() }
}