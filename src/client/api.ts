/** Thin fetch client for the study-buddy Host HTTP routes. */
import { STUDY_API } from '../contract/protocol.ts'
import type {
  CreateProjectRequest, StudyCard, StudyCardThread, StudyMainline, StudyMapDetail, StudyNoteVersionMeta,
  StudyProject, StudyTreeDirectory,
} from '../contract/types.ts'

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
  const text = await response.text()
  let body: unknown
  try { body = text === '' ? undefined : JSON.parse(text) } catch { body = undefined }
  if (!response.ok) {
    const message = (body as { error?: string } | undefined)?.error ?? `HTTP ${response.status}`
    throw new Error(message)
  }
  return body as T
}

const withWorkspace = (url: string, workspace: string): string =>
  `${url}${url.includes('?') ? '&' : '?'}workspace=${encodeURIComponent(workspace)}`

export const studyApi = {
  health: () => request<{ ok: boolean }>(STUDY_API.health),
  listProjects: (workspace: string) =>
    request<{ projects: StudyProject[] }>(withWorkspace(STUDY_API.projects, workspace)),
  createProject: (workspace: string, body: CreateProjectRequest) =>
    request<{ project: StudyProject }>(withWorkspace(STUDY_API.projects, workspace), { method: 'POST', body: JSON.stringify(body) }),
  updateProject: (workspace: string, id: string, patch: Partial<StudyProject>) =>
    request<{ project: StudyProject }>(withWorkspace(STUDY_API.project(id), workspace), { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteProject: (workspace: string, id: string) =>
    request<{ ok: true }>(withWorkspace(STUDY_API.project(id), workspace), { method: 'DELETE' }),
  bindProjectSession: (workspace: string, id: string, sessionId: string) =>
    request<{ project: StudyProject }>(withWorkspace(STUDY_API.projectSession(id), workspace), { method: 'POST', body: JSON.stringify({ sessionId }) }),
  tree: (workspace: string, depth = 3) =>
    request<{ tree: StudyTreeDirectory }>(`${STUDY_API.tree(workspace)}&depth=${depth}`),
  readMapDetail: (sessionId: string) =>
    request<StudyMapDetail>(STUDY_API.map(sessionId)),
  createCard: (sessionId: string, body: { title?: string; anchor: StudyCard['anchor']; contextMode?: StudyCard['contextMode']; included?: boolean; parentCardId?: string }) =>
    request<{ card: StudyCard }>(STUDY_API.map(sessionId), { method: 'POST', body: JSON.stringify(body) }),
  cardThread: (sessionId: string, cardId: string) =>
    request<StudyCardThread>(STUDY_API.cardThread(sessionId, cardId)),
  askCard: (sessionId: string, cardId: string, text: string) =>
    request<{ card: StudyCard }>(STUDY_API.card(sessionId, cardId), { method: 'PATCH', body: JSON.stringify({ action: 'ask', text }) }),
  followUp: (sessionId: string, cardId: string, text: string) =>
    request<{ ok: true }>(STUDY_API.card(sessionId, cardId), { method: 'PATCH', body: JSON.stringify({ action: 'followUp', text }) }),
  updateCard: (sessionId: string, cardId: string, patch: Partial<StudyCard>) =>
    request<{ card: StudyCard }>(STUDY_API.card(sessionId, cardId), { method: 'PATCH', body: JSON.stringify({ patch }) }),
  deleteCard: (sessionId: string, cardId: string) =>
    request<{ ok: true }>(STUDY_API.card(sessionId, cardId), { method: 'DELETE' }),
  mainline: (sessionId: string) => request<StudyMainline>(STUDY_API.mainline(sessionId)),
  listNotes: (sessionId: string) => request<{ versions: StudyNoteVersionMeta[] }>(STUDY_API.notes(sessionId)),
  generateNote: (sessionId: string, options: { includeAll?: boolean } = {}) =>
    request<{ versionId: string }>(STUDY_API.notes(sessionId), { method: 'POST', body: JSON.stringify({ action: 'direct', ...options }) }),
  generateAgentNote: (sessionId: string, options: { includeAll?: boolean } = {}) =>
    request<{ versionId: string; warnings?: string[] }>(STUDY_API.notes(sessionId), { method: 'POST', body: JSON.stringify({ action: 'agent', ...options }) }),
  readNote: (sessionId: string, versionId: string) =>
    request<{ meta: StudyNoteVersionMeta; markdown: string; html: string }>(STUDY_API.note(sessionId, versionId)),
}
