/** Full Markdown to safe HTML for notes: GFM blocks and inline formatting, raw HTML escaped, unsafe URLs dropped. */
import { Marked, Renderer, type Tokens } from 'marked'

const UNSAFE_URL = /^\s*(?:javascript|vbscript|data|file):/i

/** Escape text for HTML element content and quoted attributes. */
export function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Keep only link targets that are safe to click from a local note. */
export function safeUrl(href: string): string | undefined {
  const value = href.trim()
  if (value === '' || UNSAFE_URL.test(value)) return undefined
  return value
}

/** Renderer that escapes raw HTML and drops unsafe link/image targets. */
function safeRenderer(): Renderer {
  const renderer = new Renderer()
  renderer.html = ({ text }: Tokens.HTML | Tokens.Tag) => escapeHtmlText(text)
  renderer.link = function link(token: Tokens.Link): string {
    const href = safeUrl(token.href)
    const label = this.parser.parseInline(token.tokens)
    if (href === undefined) return label
    const title = token.title === null || token.title === undefined ? '' : ` title="${escapeHtmlText(token.title)}"`
    return `<a href="${escapeHtmlText(href)}"${title}>${label}</a>`
  }
  renderer.image = function image(token: Tokens.Image): string {
    const src = safeUrl(token.href)
    const alt = escapeHtmlText(token.text)
    if (src === undefined) return alt
    const title = token.title === null || token.title === undefined ? '' : ` title="${escapeHtmlText(token.title)}"`
    return `<img src="${escapeHtmlText(src)}" alt="${alt}"${title}>`
  }
  return renderer
}

/** Render Markdown to safe HTML synchronously (GFM tables, task lists, code blocks, quotes, links, lists). */
export function markdownToHtml(markdown: string): string {
  if (markdown.trim() === '') return ''
  const instance = new Marked({ gfm: true, breaks: false, async: false })
  const html = instance.parse(markdown, { async: false, renderer: safeRenderer() })
  return html.trim()
}
