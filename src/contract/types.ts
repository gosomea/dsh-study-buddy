/** Shared study-buddy domain types used by the Host and the Web client. Pure types only. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Context mode of a side-question thread. */
export type StudyContextMode = 'fork' | 'summary' | 'reference'

/** Lifecycle of one study card. */
export type StudyCardStatus = 'draft' | 'running' | 'done' | 'failed' | 'stopped' | 'missing'

/** Where a card anchors in the learning material. */
export interface StudyAnchor {
  /** 'turn' anchors to a main-conversation turn, 'quote' to a selected passage in a main turn, 'card-message' to a message of a parent card's thread. */
  kind: 'turn' | 'quote' | 'card-message'
  /** Main-conversation turn number the anchor belongs to. */
  turn: number
  /** Event sequence of the anchor; sole positional locator. */
  seq: number
  /** Selected or quoted passage, display only. */
  quote?: string
  /** Parent card for 'card-message' anchors. */
  parentCardId?: string
  /** Event sequence of the parent thread message for 'card-message' anchors. */
  parentMessageSeq?: number
}

/** One study project: a learning content owned by a workspace directory. */
export interface StudyProject {
  id: string
  name: string
  description?: string
  /** Workspace-relative POSIX path of the directory whose node hosts this project. */
  ownerDir: string
  /** Workspace-relative POSIX paths of read-only source directories. */
  sourceDirs: string[]
  mainSessionId?: SessionId
  templateSet?: string
  createdAt: string
  updatedAt: string
  archived?: boolean
}

/** One side-question card in a main conversation's learning map. */
export interface StudyCard {
  id: string
  anchor: StudyAnchor
  contextMode: StudyContextMode
  threadSessionId?: SessionId
  title?: string
  tags?: string[]
  included: boolean
  status: StudyCardStatus
  error?: string
  parentCardId?: string
  createdAt: string
  updatedAt: string
}

/** The learning map of one main conversation. */
export interface StudyMap {
  version: 1
  mainSessionId: SessionId
  projectId?: string
  cards: StudyCard[]
  updatedAt: string
}

/** One main-conversation turn as learning material. */
export interface StudyTurn {
  turn: number
  /** Seq of the turn's anchor event. */
  seq: number
  question: string
  answer: string
  incomplete?: boolean
}

/** One side-question thread as learning material. */
export interface StudyCardCorpus {
  cardId: string
  anchor: StudyAnchor
  title: string
  contextMode: StudyContextMode
  included: boolean
  tags?: string[]
  qa: { question: string; answer: string }[]
  status: StudyCardStatus
}

/** Everything the note renderer needs, without tool logs or reasoning. */
export interface StudyCorpus {
  format: 'study-buddy-corpus/1'
  project?: { id?: string; name?: string; description?: string }
  topic: string
  generatedAt: string
  main: { sessionId: SessionId; title: string; turns: StudyTurn[] }
  cards: StudyCardCorpus[]
  stats: { turnCount: number; cardCount: number; questionCount: number; charCount: number }
}

/** Directory node of the study-manager tree; projects are attached as child entries by the Host. */
export interface StudyTreeDirectory {
  /** Workspace-relative POSIX path; '' for the workspace root. */
  path: string
  name: string
  dirs: StudyTreeDirectory[]
  projects: StudyProject[]
  truncated?: boolean
}

/** One mainline turn summary returned to the client by id. */
export interface StudyMainline {
  turns: { turn: number; seq: number; question: string; answer: string }[]
  title: string
  projectId?: string
  projectName?: string
}

/** One side-question thread's presented Q/A. */
export interface StudyCardThread {
  qa: { question: string; answer: string }[]
  title: string
  threadSessionId?: string
  status: StudyCardStatus
}

/** A learning map together with the readable state of each card's thread. */
export interface StudyMapDetail {
  map: StudyMap
  threads: Record<string, StudyCardThread>
}

/** One note version's meta record (newest first from the Host). */
export interface StudyNoteVersionMeta {
  id: string
  mode: 'direct' | 'agent' | string
  createdAt: string
  templateHash?: string
  includedCards?: string[]
  stats?: StudyCorpus['stats']
}

/** HTTP request/response shapes for /study-buddy/v1/*. */
export interface CreateProjectRequest {
  name: string
  description?: string
  ownerDir: string
  sourceDirs: string[]
  templateSet?: string
}