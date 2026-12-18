/** Handlebars template compilation with file/line diagnostics and default template set. */
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import Handlebars from 'handlebars'
import { BUILTIN_TEMPLATES, LEGACY_DIRECT_HTML, LEGACY_DIRECT_MD, LEGACY_NOTE_HTML } from './builtin-templates.ts'

export const TEMPLATE_FILES = ['direct.md.hbs', 'direct.html.hbs', 'note.md.hbs', 'note.html.hbs', 'prompt.md'] as const
export type TemplateFile = typeof TEMPLATE_FILES[number]

export class TemplateError extends Error {
  constructor(message: string, readonly file: string, readonly line?: number) {
    super(message)
    this.name = 'TemplateError'
  }
}

/**
 * Compile one Handlebars template with no prototype access.
 * @param name - File name for diagnostics.
 * @param source - Template text.
 * @returns Compiled render function.
 */
export function compileTemplate(name: string, source: string): HandlebarsTemplateDelegate {
  try {
    // Syntax errors are reported only when compiling, not when invoking the lazy renderer.
    Handlebars.precompile(source)
    return Handlebars.compile(source, { noEscape: name.endsWith('.md.hbs'), strict: false, assumeObjects: false })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    const line = /line (\d+)/.exec(message)?.[1]
    throw new TemplateError(`${name}: ${message}`, name, line === undefined ? undefined : Number(line))
  }
}

export type HandlebarsTemplateDelegate = ReturnType<typeof Handlebars.compile>

/**
 * Load the template set from a directory, seeding it with built-ins when missing.
 * @param dir - Absolute template directory.
 * @param seed - Copy built-in templates into the directory when the directory is new.
 * @returns Map of file name to source.
 */
export async function loadTemplates(dir: string, seed: boolean): Promise<Record<TemplateFile, string>> {
  const result = {} as Record<TemplateFile, string>
  let seeded = seed
  for (const file of TEMPLATE_FILES) {
    let source: string
    try {
      source = await readFile(join(dir, file), 'utf8')
      // Previously seeded built-ins that still match the retired default follow the new
      // default; a user-edited template stays untouched.
      if (isRetiredBuiltin(file, source)) {
        source = BUILTIN_TEMPLATES[file]
        await writeFile(join(dir, file), source, 'utf8')
      }
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      if (!seeded) throw new TemplateError(`missing template ${file}`, file)
      source = BUILTIN_TEMPLATES[file]
      await mkdir(dir, { recursive: true })
      await writeFile(join(dir, file), source, 'utf8')
    }
    result[file] = source
  }
  return result
}

/** The prompt.md built-in shipped before the summary-only default; used to migrate untouched workspaces. */
export const LEGACY_PROMPT_MD = `你是一位严谨的技术讲义整理者。下面是一个学习会话的素材（主线问答与所有追问）。请把整个学习过程整理成一份可复习的讲义。

要求：
- 按主题重新组织章节，不要照抄问答顺序。
- 保留所有关键结论、公式、数字与反例；不确定的内容明确标注“待核实”。
- 用 [[turn:N]] 引用主线第 N 轮，用 [[card:ID]] 引用某张追问卡片。
- 只输出 Markdown 正文，不要输出 HTML 骨架，不要包含工具调用。
- 语言与素材保持一致（中文素材输出中文）。

素材：
{{corpus}}
`
/** Retired built-in sources (previous defaults) that current built-ins replace when untouched. */
const RETIRED_BUILTINS: Partial<Record<TemplateFile, readonly string[]>> = {
  'prompt.md': [LEGACY_PROMPT_MD],
  'direct.md.hbs': [LEGACY_DIRECT_MD],
  'direct.html.hbs': [LEGACY_DIRECT_HTML],
  'note.html.hbs': [LEGACY_NOTE_HTML],
}

function isRetiredBuiltin(file: TemplateFile, source: string): boolean {
  return RETIRED_BUILTINS[file]?.some(retired => source.trim() === retired.trim()) === true
}


/** Built-in comparison helper used by the default templates. */
Handlebars.registerHelper('eq', (left: unknown, right: unknown) => left === right)
Handlebars.registerHelper('json', (value: unknown) => escapeHtml(JSON.stringify(value, null, 2)))
// Markdown card depth: top-level follow-ups are h4, each nesting level adds one until h6.
Handlebars.registerHelper('mdHeading', (depth: unknown) => '#'.repeat(Math.min(6, 3 + (typeof depth === 'number' && Number.isFinite(depth) ? Math.max(1, Math.floor(depth)) : 1))))

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
