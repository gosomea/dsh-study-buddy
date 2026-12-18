/** Deterministic direct note rendering (no model) and anchor-preserving agent-source rendering. */
import type { StudyCorpus, StudyNodeCorpus, StudyTurn } from '../contract/types.ts'
import { renderAnchors } from './anchors.ts'
import { markdownToHtml } from './markdown.ts'
import { compileTemplate, type TemplateFile } from './templates.ts'

export interface RenderedNote {
  markdown: string
  html: string
  templateHash: string
}

/** A corpus card with its nested follow-ups attached, ready for recursive template rendering. */
interface CardNode extends Omit<StudyNodeCorpus, 'qa'> {
  qa: { question: string; answer: string }[]
  children: CardNode[]
}

function hashTemplates(templates: Record<TemplateFile, string>): string {
  let hash = 0
  for (const value of Object.values(templates)) {
    for (let i = 0; i < value.length; i++) hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** Nest cards by parentNodeId, keeping corpus pre-order for siblings and roots. */
function buildForest(cards: readonly StudyNodeCorpus[]): CardNode[] {
  const nodes = new Map<string, CardNode>()
  for (const card of cards) {
    nodes.set(card.nodeId, { ...card, qa: card.qa.map(pair => ({ ...pair })), children: [] })
  }
  const roots: CardNode[] = []
  for (const card of cards) {
    const node = nodes.get(card.nodeId) as CardNode
    const parent = card.parentNodeId === undefined ? undefined : nodes.get(card.parentNodeId)
    if (parent === undefined) roots.push(node)
    else parent.children.push(node)
  }
  // Heading depth follows the rendered card tree (1 for top-level), not the raw tree depth,
  // so an excluded intermediate node does not skip a heading level.
  const setDepth = (node: CardNode, depth: number): void => {
    node.depth = depth
    for (const child of node.children) setDepth(child, depth + 1)
  }
  for (const root of roots) setDepth(root, 1)
  return roots
}

/** Attach top-level cards to the mainline turn named by anchor.turn; unmatched cards go to the overflow bucket. */
function attachToTurns(turns: StudyTurn[], roots: CardNode[]): { turns: (StudyTurn & { cards: CardNode[] })[]; otherCards: CardNode[] } {
  const remaining = new Set(roots)
  const attached = turns.map(turn => {
    const cards = roots.filter(root => root.anchor?.turn === turn.turn)
    for (const card of cards) remaining.delete(card)
    return { ...turn, cards }
  })
  return { turns: attached, otherCards: roots.filter(root => remaining.has(root)) }
}

/** Recursively render every answer in a card forest through the Markdown renderer for HTML output. */
function renderCardsHtml(cards: CardNode[]): CardNode[] {
  return cards.map(card => ({
    ...card,
    qa: card.qa.map(pair => ({ question: pair.question, answer: markdownToHtml(pair.answer) })),
    children: renderCardsHtml(card.children),
  }))
}

/** Build the Handlebars context for direct templates; html option renders answers to HTML. */
function directContext(corpus: StudyCorpus, html: boolean): Record<string, unknown> {
  const roots = buildForest(corpus.cards)
  const turns = corpus.main.turns.map(turn => ({ ...turn }))
  const attached = attachToTurns(turns, html ? renderCardsHtml(roots) : roots)
  const renderedTurns = attached.turns.map(turn => ({
    ...turn,
    answer: html ? markdownToHtml(turn.answer) : turn.answer,
  }))
  return {
    ...corpus,
    topic: corner(corpus.topic),
    generatedAt: corpus.generatedAt.slice(0, 10),
    main: { ...corpus.main, turns: renderedTurns },
    otherCards: attached.otherCards,
  }
}

/**
 * Render a StudyCorpus through the direct templates. Never calls a model.
 * @param corpus - Learning material.
 * @param templates - Direct template sources.
 * @param options - Target-specific mode.
 * @returns Markdown and HTML documents plus the template hash used.
 */
export function renderDirect(
  corpus: StudyCorpus,
  templates: Record<TemplateFile, string>,
  options: { html?: boolean } = {},
): RenderedNote {
  const markdown = compileTemplate('direct.md.hbs', templates['direct.md.hbs'])(directContext(corpus, false)).trim() + '\n'
  if (options.html === false) {
    return { markdown, html: '', templateHash: hashTemplates(templates) }
  }
  const html = compileTemplate('direct.html.hbs', templates['direct.html.hbs'])(directContext(corpus, true)).trim() + '\n'
  return { markdown, html, templateHash: hashTemplates(templates) }
}

/**
 * Render an agent-written lecture source through the note templates. Anchors become links.
 * @param source - Markdown lecture source with [[turn:n]] / [[card:id]] markers.
 * @param corpus - Corpus for titles and anchors.
 * @param templates - Note templates.
 * @returns Markdown and HTML documents.
 */
/** Drop a leading H1 that repeats the topic: note.md.hbs already renders the title. */
export function stripRepeatedTitle(source: string, topic: string): string {
  const match = /^\s*#\s+(.+?)\s*(?:\n|$)/.exec(source)
  if (match === null) return source
  const heading = (match[1] ?? "").trim()
  const root = topic.trim()
  const suffix = heading.startsWith(root) ? heading.slice(root.length).trim() : undefined
  if (heading !== root && !(suffix !== undefined && suffix !== "" && /^[·\-|：:—]/.test(suffix))) return source
  return source.slice(match[0].length).replace(/^\s+/, "")
}

export function renderAgentSource(
  source: string,
  corpus: StudyCorpus,
  templates: Record<TemplateFile, string>,
): RenderedNote {
  // Notes render no #turn-N/#card-ID targets: drop markers rather than leaving dead links or node ids.
  const body = stripRepeatedTitle(source, corpus.topic)
  const stripped = renderAnchors(body, 'markdown')
  const htmlBody = markdownToHtml(stripped)
  const context = { topic: corner(corpus.topic), generatedAt: corpus.generatedAt.slice(0, 10), source: '', corpus }
  const markdown = compileTemplate('note.md.hbs', templates['note.md.hbs'])({ ...context, source: stripped }).trim() + '\n'
  const html = compileTemplate('note.html.hbs', templates['note.html.hbs'])({ ...context, source: htmlBody }).trim() + '\n'
  return { markdown, html, templateHash: hashTemplates(templates) }
}

function corner(value: string): string {
  return value.replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
