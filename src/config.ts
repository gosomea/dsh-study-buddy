/** Host plugin configuration. Values come from cordis.patch.yml; defaults are documented. */
import z from '@deepseek-ai/schemastery'

/** Default template directory relative to the workspace root. */
export const DEFAULT_TEMPLATE_DIR = '.study/templates'
/** Default note output directory relative to the workspace root. */
export const DEFAULT_NOTES_DIR = '.study/notes'

/**
 * Resolved study-buddy Host configuration.
 */
export interface StudyBuddyConfig {
  /** Workspace-relative template directory users edit. */
  templateDir: string
  /** Workspace-relative note version directory. */
  notesDir: string
  /** Default context mode for a new side-question card. */
  defaultContextMode: 'fork' | 'summary'
}

export const Config = z.object({
  templateDir: z.string().default(DEFAULT_TEMPLATE_DIR),
  notesDir: z.string().default(DEFAULT_NOTES_DIR),
  defaultContextMode: z.union([z.const('fork'), z.const('summary')]).default('fork'),
})

/**
 * Fill defaults for a partial configuration read from the Loader.
 * @param config - Partial user configuration.
 * @returns Complete configuration.
 */
export function resolveConfig(config: Partial<StudyBuddyConfig> = {}): StudyBuddyConfig {
  return {
    templateDir: config.templateDir ?? DEFAULT_TEMPLATE_DIR,
    notesDir: config.notesDir ?? DEFAULT_NOTES_DIR,
    defaultContextMode: config.defaultContextMode ?? 'fork',
  }
}
