/** Anchor markers embedded in agent-written note sources and their safe rendering. */

const TURN_MARKER = /\[\[(turn|card):([A-Za-z0-9_-]+)\]\]/g

export interface AnchorTargets {
  /** Turn number → URL fragment for the rendered document, when the document has one. */
  turns?: ReadonlyMap<number, string>
  /** Card id → URL fragment. */
  cards?: ReadonlyMap<string, string>
}

/**
 * Replace [[turn:N]] and [[card:ID]] markers with HTML or Markdown links.
 * Unknown markers are kept verbatim so a typo stays visible instead of vanishing.
 * @param source - Note source text.
 * @param kind - Output flavor; Markdown uses relative fragments, HTML uses escaped href.
 * @param targets - Optional fragment maps; absent fragments use #turn-N / #card-ID.
 * @returns Rendered text with links in place of known markers.
 */
export function renderAnchors(source: string, kind: 'markdown' | 'html', targets: AnchorTargets = {}): string {
  return source.replace(TURN_MARKER, (whole, type: string, id: string) => {
    const isTurn = type === 'turn'
    const fallback = isTurn ? `#turn-${id}` : `#card-${id}`
    const fragment = isTurn
      ? targets.turns?.get(Number(id)) ?? (Number.isFinite(Number(id)) ? fallback : undefined)
      : targets.cards?.get(id) ?? fallback
    if (fragment === undefined) return whole
    const label = isTurn ? `第 ${id} 轮` : `追问 ${id}`
    if (kind === 'html') {
      const escaped = fragment.replace(/"/g, '&quot;').replace(/</g, '&lt;')
      return `<a class="study-anchor" href="${escaped}">${label}</a>`
    }
    return `[${label}](${fragment})`
  })
}

/**
 * Collect the anchor markers present in a note source.
 * @param source - Note source text.
 * @returns Turn numbers and card ids referenced by markers.
 */
export function collectAnchors(source: string): { turns: number[]; cards: string[] } {
  const turns = new Set<number>()
  const cards = new Set<string>()
  for (const match of source.matchAll(TURN_MARKER)) {
    const [, type, id] = match
    if (type === 'turn' && /^\d+$/.test(id ?? '')) turns.add(Number(id))
    else if (type === 'card' && id !== undefined) cards.add(id)
  }
  return { turns: [...turns].sort((a, b) => a - b), cards: [...cards] }
}
