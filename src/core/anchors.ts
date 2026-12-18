/** Anchor markers embedded in agent-written note sources and their safe rendering. */

const TURN_MARKER = /\[\[(turn|card):([A-Za-z0-9_-]+)\]\]/g

export interface AnchorTargets {
  /** Turn number → URL fragment for the rendered document, when the document has one. */
  turns?: ReadonlyMap<number, string>
  /** Card id → URL fragment. */
  cards?: ReadonlyMap<string, string>
}

export interface AnchorRenderOptions {
  /** 'strip' (notes: drop the marker), 'label' (turn/card as readable text), 'link' (fragment links). */
  mode?: 'strip' | 'label' | 'link'
  /** Card id → readable label (normally the node title), used in label mode. */
  cardLabels?: ReadonlyMap<string, string>
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function cardLabel(id: string, options: AnchorRenderOptions): string {
  const title = options.cardLabels?.get(id)?.trim()
  if (title === undefined || title === "") return "追问"
  return `追问：${title.length > 40 ? `${title.slice(0, 40)}…` : title}`
}

/**
 * Replace [[turn:N]] and [[card:ID]] markers.
 * Notes render no #turn-N/#card-ID targets, so the default 'strip' mode drops the
 * marker instead of leaving a dead link (or repeated node ids in the summary).
 * 'label' and 'link' remain for callers that do have targets.
 * Unknown/malformed markers stay verbatim.
 * @param source - Note source text.
 * @param kind - Output flavor; Markdown uses relative fragments, HTML uses escaped href.
 * @param targets - Optional fragment maps for link mode.
 * @param options - Render mode and card labels.
 * @returns Rendered text with markers handled.
 */
export function renderAnchors(source: string, kind: 'markdown' | 'html', targets: AnchorTargets = {}, options: AnchorRenderOptions = {}): string {
  const mode = options.mode ?? 'strip'
  return source.replace(TURN_MARKER, (whole, type: string, id: string) => {
    const isTurn = type === "turn"
    if (isTurn && !/^\d+$/.test(id)) return whole
    if (mode === 'strip') return ''
    const label = isTurn ? `第 ${id} 轮` : cardLabel(id, options)
    if (mode === 'label') return kind === "html" ? escapeHtml(label) : label
    const fallback = isTurn ? `#turn-${id}` : `#card-${id}`
    const fragment = isTurn
      ? targets.turns?.get(Number(id)) ?? fallback
      : targets.cards?.get(id) ?? fallback
    if (kind === "html") {
      const escaped = fragment.replace(/"/g, "&quot;").replace(/</g, "&lt;")
      return `<a class="study-anchor" href="${escaped}">${escapeHtml(label)}</a>`
    }
    return `[${label}](${fragment})`
  }).replace(/[ \t]+([，。；：、）])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '')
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