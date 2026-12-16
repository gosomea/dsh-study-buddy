/** HTTP API constants shared by Host routes and the browser client. */

export const STUDY_API_PREFIX = '/study-buddy/v1'

export const STUDY_API = {
  projects: `${STUDY_API_PREFIX}/projects`,
  project: (id: string) => `${STUDY_API_PREFIX}/projects/${encodeURIComponent(id)}`,
  projectSession: (id: string) => `${STUDY_API_PREFIX}/projects/${encodeURIComponent(id)}/session`,
  tree: (workspace: string) => `${STUDY_API_PREFIX}/tree?workspace=${encodeURIComponent(workspace)}`,
  map: (sessionId: string) => `${STUDY_API_PREFIX}/maps/${encodeURIComponent(sessionId)}`,
  card: (sessionId: string, cardId: string) => `${STUDY_API_PREFIX}/maps/${encodeURIComponent(sessionId)}/cards/${encodeURIComponent(cardId)}`,
  cardThread: (sessionId: string, cardId: string) => `${STUDY_API_PREFIX}/maps/${encodeURIComponent(sessionId)}/cards/${encodeURIComponent(cardId)}/thread`,
  mainline: (sessionId: string) => `${STUDY_API_PREFIX}/mainline/${encodeURIComponent(sessionId)}`,
  notes: (sessionId: string) => `${STUDY_API_PREFIX}/notes/${encodeURIComponent(sessionId)}`,
  note: (sessionId: string, versionId: string) => `${STUDY_API_PREFIX}/notes/${encodeURIComponent(sessionId)}/${encodeURIComponent(versionId)}`,
  health: `${STUDY_API_PREFIX}/health`,
} as const
