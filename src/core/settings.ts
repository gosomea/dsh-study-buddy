/** Study Buddy settings storage: workspace .study/settings.json, read/write with defaults. */
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { join } from "node:path"
import type { StudySettings } from "../contract/types.ts"

/** Default template directory relative to the workspace root. */
export const DEFAULT_TEMPLATE_DIR = ".study/templates"
/** Default note output directory relative to the workspace root. */
export const DEFAULT_NOTES_DIR = ".study/notes"

import { DEFAULT_STUDY_PROMPT, DEFAULT_ORGANIZE_PROMPT, LEGACY_ORGANIZE_PROMPT, LEGACY_ORGANIZE_PROMPT_ANCHORS, LEGACY_STUDY_PROMPT } from "./prompts.ts"

export { DEFAULT_STUDY_PROMPT, DEFAULT_ORGANIZE_PROMPT }
/** Built-in defaults filled for missing settings fields. */
export const DEFAULT_SETTINGS: StudySettings = {
  presetPrompt: DEFAULT_STUDY_PROMPT,
  organizePrompt: DEFAULT_ORGANIZE_PROMPT,
  templateDir: DEFAULT_TEMPLATE_DIR,
  notesDir: DEFAULT_NOTES_DIR,
}

/** Absolute settings file for a workspace root. */
export function settingsFile(root: string): string {
  return join(root, ".study", "settings.json")
}

/** Read settings for a workspace root, filling defaults for missing fields. */
export async function readSettings(root: string): Promise<StudySettings> {
  try {
    const raw = await readFile(settingsFile(root), "utf8")
    const parsed = JSON.parse(raw) as Partial<StudySettings> & { defaultIncludeAll?: boolean; readOnlyNodes?: boolean; organizePromptVersion?: number }
    const { defaultIncludeAll: _legacyIncludeAll, readOnlyNodes: _legacyReadOnly, organizePromptVersion: _legacyPromptVersion, ...rest } = parsed
    // The organize prompt changed to a summary-only default. An untouched legacy copy
    // (byte-for-byte the old default) follows the new default; a user-edited prompt stays.
    if (rest.organizePrompt === LEGACY_ORGANIZE_PROMPT || rest.organizePrompt === LEGACY_ORGANIZE_PROMPT_ANCHORS) delete rest.organizePrompt
    // The Study preset default changed from English to Chinese; an untouched legacy copy follows.
    if (rest.presetPrompt === LEGACY_STUDY_PROMPT) delete rest.presetPrompt
    return { ...DEFAULT_SETTINGS, ...rest }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** Merge and persist settings for a workspace root. */
export async function writeSettings(root: string, patch: Partial<StudySettings>): Promise<StudySettings> {
  const next = { ...(await readSettings(root)), ...patch }
  await mkdir(join(root, ".study"), { recursive: true })
  await writeFile(settingsFile(root), JSON.stringify(next, null, 2) + "\n", "utf8")
  return next
}
