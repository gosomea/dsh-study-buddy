/** Study Buddy settings storage: workspace .study/settings.json, read/write with defaults. */
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { join } from "node:path"
import type { StudySettings } from "../contract/types.ts"

const DEFAULTS: StudySettings = {
  defaultIncludeAll: false,
  readOnlyNodes: true,
  templateDir: ".study/templates",
  notesDir: ".study/notes",
}

/** Absolute settings file for a workspace root. */
export function settingsFile(root: string): string {
  return join(root, ".study", "settings.json")
}

/** Read settings for a workspace root, filling defaults for missing fields. */
export async function readSettings(root: string): Promise<StudySettings> {
  try {
    const raw = await readFile(settingsFile(root), "utf8")
    const parsed = JSON.parse(raw) as Partial<StudySettings>
    return { ...DEFAULTS, ...parsed }
  } catch {
    return { ...DEFAULTS }
  }
}

/** Merge and persist settings for a workspace root. */
export async function writeSettings(root: string, patch: Partial<StudySettings>): Promise<StudySettings> {
  const next = { ...(await readSettings(root)), ...patch }
  await mkdir(join(root, ".study"), { recursive: true })
  await writeFile(settingsFile(root), JSON.stringify(next, null, 2) + "\n", "utf8")
  return next
}