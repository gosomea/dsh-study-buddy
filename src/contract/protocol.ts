/** HTTP API constants shared by Host routes and the browser client. */

export const STUDY_API_PREFIX = '/study-buddy/v1'

export const STUDY_API = {
  health: `${STUDY_API_PREFIX}/health`,
  /** GET the session tree view of a main conversation. */
  tree: (sessionId: string) => `${STUDY_API_PREFIX}/trees/${encodeURIComponent(sessionId)}`,
  /** POST create a child node under a main conversation's tree. */
  nodes: (sessionId: string) => `${STUDY_API_PREFIX}/trees/${encodeURIComponent(sessionId)}/nodes`,
  /** PATCH/DELETE one node. */
  node: (sessionId: string, nodeId: string) => `${STUDY_API_PREFIX}/trees/${encodeURIComponent(sessionId)}/nodes/${encodeURIComponent(nodeId)}`,
  /** GET the main conversation's turn outline. */
  mainline: (sessionId: string) => `${STUDY_API_PREFIX}/mainline/${encodeURIComponent(sessionId)}`,
  /** GET/POST note versions of a main conversation. */
  notes: (sessionId: string) => `${STUDY_API_PREFIX}/notes/${encodeURIComponent(sessionId)}`,
  note: (sessionId: string, versionId: string) => `${STUDY_API_PREFIX}/notes/${encodeURIComponent(sessionId)}/${encodeURIComponent(versionId)}`,
  /** GET/PATCH Study Buddy settings for the session's workspace. */
  settings: (sessionId: string) => `${STUDY_API_PREFIX}/settings/${encodeURIComponent(sessionId)}`,
} as const