/** Handlebars template compilation with file/line diagnostics and default template set. */
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import Handlebars from 'handlebars'
import { BUILTIN_TEMPLATES } from './builtin-templates.ts'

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
/** Built-in comparison helper used by the default templates. */
Handlebars.registerHelper('eq', (left: unknown, right: unknown) => left === right)
Handlebars.registerHelper('json', (value: unknown) => escapeHtml(JSON.stringify(value, null, 2)))

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}