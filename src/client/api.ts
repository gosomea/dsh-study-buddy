/** Thin fetch client for the study-buddy Host HTTP routes. */
import { STUDY_API } from "../contract/protocol.ts"
import type {
  CreateNodeRequest, StudyGenerateNoteResult, StudyNode, StudyNoteVersionMeta, StudySettings, StudyTemplateFile, StudyTreeView,
} from "../contract/types.ts"
import type { ExtractedTurn } from "../core/corpus.ts"

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  })
  const text = await response.text()
  let body: unknown
  try { body = text === "" ? undefined : JSON.parse(text) } catch { body = undefined }
  if (!response.ok) {
    const message = (body as { error?: string } | undefined)?.error ?? `HTTP ${response.status}`
    throw new Error(message)
  }
  return body as T
}

export const studyApi = {
  health: () => request<{ ok: boolean }>(STUDY_API.health),
  readTree: (sessionId: string) => request<StudyTreeView>(STUDY_API.tree(sessionId)),
  createNode: (sessionId: string, body: CreateNodeRequest) =>
    request<{ node: StudyNode }>(STUDY_API.nodes(sessionId), { method: "POST", body: JSON.stringify(body) }),
  /** Create the Study organize side-question (Study preset, organize prompt pre-filled). */
  organizeNode: (sessionId: string) =>
    request<{ node: StudyNode; prompt: string }>(STUDY_API.organize(sessionId), { method: "POST", body: JSON.stringify({}) }),
  updateNode: (sessionId: string, nodeId: string, patch: { title?: string; included?: boolean }) =>
    request<{ node: StudyNode }>(STUDY_API.node(sessionId, nodeId), { method: "PATCH", body: JSON.stringify(patch) }),
  deleteNode: (sessionId: string, nodeId: string) =>
    request<{ ok: true }>(STUDY_API.node(sessionId, nodeId), { method: "DELETE" }),
  mainline: (sessionId: string) => request<{ turns: ExtractedTurn[]; title: string }>(STUDY_API.mainline(sessionId)),
  listNotes: (sessionId: string) => request<{ versions: StudyNoteVersionMeta[] }>(STUDY_API.notes(sessionId)),
  generateNote: (sessionId: string, options: { includeAll?: boolean } = {}) =>
    request<StudyGenerateNoteResult>(STUDY_API.notes(sessionId), { method: "POST", body: JSON.stringify({ action: "direct", ...options }) }),
  generateAgentNote: (sessionId: string, options: { includeAll?: boolean } = {}) =>
    request<StudyGenerateNoteResult & { warnings?: string[] }>(STUDY_API.notes(sessionId), { method: "POST", body: JSON.stringify({ action: "agent", ...options }) }),
  readNote: (sessionId: string, versionId: string) =>
    request<{ meta: StudyNoteVersionMeta; markdown: string; html: string; notePath: string; htmlPath: string }>(STUDY_API.note(sessionId, versionId)),
  /** Read workspace settings for the session's workspace. */
  readSettings: (sessionId: string) => request<{ settings: StudySettings }>(STUDY_API.settings(sessionId)),
  /** Merge and persist workspace settings. */
  updateSettings: (sessionId: string, patch: Partial<StudySettings>) =>
    request<{ settings: StudySettings }>(STUDY_API.settings(sessionId), { method: "PATCH", body: JSON.stringify(patch) }),
  /** List template files with their current or built-in content. */
  listTemplates: (sessionId: string) => request<{ files: StudyTemplateFile[] }>(STUDY_API.templates(sessionId)),
  /** Save one template file. */
  saveTemplate: (sessionId: string, name: string, content: string) =>
    request<{ file: StudyTemplateFile }>(STUDY_API.template(sessionId, name), { method: "PUT", body: JSON.stringify({ content }) }),
  /** Restore one template file to the built-in source. */
  resetTemplate: (sessionId: string, name: string) =>
    request<{ file: StudyTemplateFile }>(`${STUDY_API.template(sessionId, name)}/reset`, { method: "POST", body: JSON.stringify({}) }),
}

export type { StudyAnchor } from "../contract/types.ts"
