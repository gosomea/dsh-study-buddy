/** Shared study-buddy domain types used by the Host and the Web client. Pure types only. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Where a node anchors in its parent conversation. */
export interface StudyAnchor {
  /** 'turn' anchors to a whole parent-conversation turn, 'quote' to a selected passage in a parent turn. */
  kind: 'turn' | 'quote'
  /** Parent-conversation turn number the anchor belongs to. */
  turn: number
  /** Event sequence of the anchor in the parent conversation; sole positional locator. */
  seq: number
  /** Selected or quoted passage, display only. */
  quote?: string
}

/** Lifecycle of one study node, derived from its session events (never persisted). */
export type StudyNodeStatus = 'draft' | 'running' | 'done' | 'failed' | 'stopped' | 'missing'

/** One own turn of a node's session, used for the turn rows in the session tree. */
export interface StudyNodeTurn {
  /** Session-local turn number (inherited fork turn counter). */
  turn: number
  /** First human question of the turn, with study-reference tags removed. */
  question: string
  /** Seq of the turn/start (or first human message) event, for jumping back to this turn (D26). */
  seq?: number
}

/** One side-question node in a main conversation's session tree. */
export interface StudyNode {
  id: string
  /** The real DSH session backing this node; the root node's is the main session. */
  sessionId: SessionId
  /** Parent node id; absent on the root. */
  parentNodeId?: string
  /** Fork anchor in the parent conversation; absent on the root. */
  anchor?: StudyAnchor
  /** User-renamed title, preferred for display. */
  title?: string
  /** Idempotency key from the create request; reused requests return the same node. */
  requestKey?: string
  /** Product role of the node: absent for an ordinary side question; 'organize' for the AI note organizer. */
  kind?: 'organize'
  /** Whether the node is included in generated notes; the root is always included. */
  included: boolean
  createdAt: string
  updatedAt: string
}

/** The session tree of one main conversation (storage version 2). */
export interface StudyTree {
  version: 2
  mainSessionId: SessionId
  rootNodeId: string
  nodes: StudyNode[]
  updatedAt: string
}

/** A node together with its Host-derived presentation state. */
export interface StudyNodeView extends StudyNode {
  status: StudyNodeStatus
  /** Display title: user title, else the DSH session title, else the first question excerpt. */
  displayTitle: string
  /** Last final-answer excerpt of the node's own events. */
  lastAnswerExcerpt?: string
  /** Own turns (after the fork-inherited prefix) in session order; absent when the session is missing. */
  ownTurns?: StudyNodeTurn[]
  childCount: number
  /** Source turn for the source bar: the fork anchor turn. */
  forkSourceTurn?: number
  /** How many turns the parent conversation gained after the fork anchor. */
  lagCount?: number
}

/** A session tree together with every node's derived view state. */
export interface StudyTreeView {
  tree: StudyTree
  nodes: Record<string, StudyNodeView>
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

/** One side-question node's own Q/A as learning material. */
export interface StudyNodeCorpus {
  nodeId: string
  /** Nearest included ancestor node id; omitted when the card attaches directly to the mainline. */
  parentNodeId?: string
  /** Title of the parent card (for prompt context), when the parent is in the corpus. */
  parentTitle?: string
  anchor?: StudyAnchor
  title: string
  included: boolean
  depth: number
  qa: { question: string; answer: string }[]
  status: StudyNodeStatus
}

/** How much of the learning material was removed to fit the corpus size budget. */
export interface StudyCorpusTruncation {
  /** Character budget the corpus JSON was cut to. */
  maxChars: number
  /** Oldest mainline turns removed. */
  droppedTurns: number
  /** Cards removed from the end of the tree order. */
  droppedCards: number
  /** Question/answer/title texts cut short to fit. */
  trimmedTexts: number
}

/** Everything the note renderer needs, without tool logs or reasoning. */
export interface StudyCorpus {
  format: 'study-buddy-corpus/1'
  topic: string
  generatedAt: string
  main: { sessionId: SessionId; title: string; turns: StudyTurn[] }
  /** Nodes in tree pre-order (root first). Field name kept as `cards` for template compatibility. */
  cards: StudyNodeCorpus[]
  stats: { turnCount: number; cardCount: number; questionCount: number; charCount: number }
  /** Present when the corpus exceeded the size budget and lost the oldest/least material. */
  truncated?: StudyCorpusTruncation
  /** Human-readable warnings about truncation; read by tools and note generation. */
  warnings?: string[]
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

/** Request to create a child node by forking its parent at an anchor. */
export interface CreateNodeRequest {
  parentNodeId: string
  anchor: StudyAnchor
  requestKey: string
  title?: string
  /** Force the child session's agent preset instead of inheriting the parent's. */
  agentPreset?: string
  /** Product role of the new node ('organize' shows it in the tree even before its first prompt). */
  kind?: 'organize'
}

/** Study Buddy user settings edited in the Buddy settings view. */
export interface StudySettings {
  /** System prompt text for the Study preset (editable in the Buddy settings view). */
  presetPrompt?: string
  /** Prompt pre-filled into the Study side-question created by “用 AI 整理”. */
  organizePrompt?: string
  /** Workspace-relative template directory. */
  templateDir: string
  /** Workspace-relative note output directory. */
  notesDir: string
}

/** One note-template file as shown in the settings view. */
export interface StudyTemplateFile {
  name: string
  purpose: string
  content: string
  /** True when the file does not exist yet and the built-in source would be used. */
  builtin: boolean
}

/** One generated note version plus its rendered summary data. */
export interface StudyNoteListEntry extends StudyNoteVersionMeta {
  title?: string
  stats?: StudyCorpus['stats']
}

/** Result of the study_generate_note tool. */
export interface StudyGenerateNoteResult {
  versionId: string
  notePath: string
  htmlPath: string
  stats: StudyCorpus['stats']
  /** Non-fatal warnings, such as corpus truncation. */
  warnings?: string[]
}
