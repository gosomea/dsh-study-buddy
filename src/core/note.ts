/** Deterministic direct note rendering (no model) and anchor-preserving agent-source rendering. */
import type { StudyCorpus } from '../contract/types.ts'
import { renderAnchors } from './anchors.ts'
import { compileTemplate, type TemplateFile } from './templates.ts'

export interface RenderedNote {
  markdown: string
  html: string
  templateHash: string
}

function hashTemplates(templates: Record<TemplateFile, string>): string {
  let hash = 0
  for (const value of Object.values(templates)) {
    for (let i = 0; i < value.length; i++) hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function inlineMarkdownToHtml(md: string): string {
  const escaped = escapeHtml(md)
  return escaped
    .replace(/^### (.*)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>')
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
  const context = {
    ...corpus,
    topic: corner(corpus.topic),
    generatedAt: corpus.generatedAt.slice(0, 10),
  }
  const mdSource = templates['direct.md.hbs']
  const htmlSource = templates['direct.html.hbs']
  const markdown = compileTemplate('direct.md.hbs', mdSource)(context).trim() + '\n'
  if (options.html === false) {
    return { markdown, html: '', templateHash: hashTemplates(templates) }
  }
  const html = compileTemplate('direct.html.hbs', htmlSource)({
    ...context,
    main: { ...corpus.main, turns: corpus.main.turns.map(turn => ({ ...turn, answer: inlineMarkdownToHtml(turn.answer) })) },
  }).trim() + '\n'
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
  const markdownSource = renderAnchors(body, 'markdown')
  const htmlBody = renderAnchors(inlineMarkdownToHtml(body), 'html')
  const context = { topic: corner(corpus.topic), generatedAt: corpus.generatedAt.slice(0, 10), source: '', corpus }
  const markdown = compileTemplate('note.md.hbs', templates['note.md.hbs'])({ ...context, source: markdownSource }).trim() + '\n'
  const html = compileTemplate('note.html.hbs', templates['note.html.hbs'])({ ...context, source: htmlBody }).trim() + '\n'
  return { markdown, html, templateHash: hashTemplates(templates) }
}

function corner(value: string): string {
  return value.replace(/</g, '&lt;').replace(/>/g, '&gt;')
}