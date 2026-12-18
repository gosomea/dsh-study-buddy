/** Study Buddy settings storage: workspace .study/settings.json, read/write with defaults. */
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { join } from "node:path"
import type { StudySettings } from "../contract/types.ts"

/** Default template directory relative to the workspace root. */
export const DEFAULT_TEMPLATE_DIR = ".study/templates"
/** Default note output directory relative to the workspace root. */
export const DEFAULT_NOTES_DIR = ".study/notes"

/** Default Study preset system prompt (learning companion). */
export const DEFAULT_STUDY_PROMPT =
  "You are a study companion. Help the user learn by answering clearly and encouraging follow-up side questions "
  + "on anything they do not understand. When the user asks to organize, summarize, or export what they learned, "
  + "call the study_generate_note tool to turn the whole session tree (the main conversation and every side-question "
  + "branch) into a Markdown/HTML note in the workspace."

/** Default prompt pre-filled for an AI-organized Study side question. */
export const DEFAULT_ORGANIZE_PROMPT =
  "请通读这棵会话树里的所有问答（包括全部侧问追问），按主题重新组织成一份可复习的笔记。要求：\n"
  + "- 保留关键结论、公式、数字与反例，不确定的内容标注“待核实”；\n"
  + "- 用 [[turn:N]] 引用主线第 N 轮，用 [[card:ID]] 引用某个侧问节点；\n"
  + "- 输出 Markdown 正文；完成后调用 study_generate_note 工具，把你的整理结果保存为笔记版本。"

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
    const parsed = JSON.parse(raw) as Partial<StudySettings> & { defaultIncludeAll?: boolean; readOnlyNodes?: boolean }
    const { defaultIncludeAll: _legacyIncludeAll, readOnlyNodes: _legacyReadOnly, ...rest } = parsed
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