/** BuddyPage: the right-sidebar Study Buddy workbench with four sub-views. */
import { useEffect, useMemo, useRef, useState } from "react"
import type { Context } from "@deepseek-ai/cordis"
import type { PropsRuntime, PropsRenderSlots } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { StudyTreeView } from "../../contract/types.ts"
import { studyApi } from "../api.ts"
import { revealInTree, toggleExpanded } from "../tree/collapse.ts"
import { BUDDY_CSS } from "../styles.ts"
import { SegmentedTabs } from "@deepseek-ai/dsh-client-ui-primitives/client"
import { ChatView } from "./ChatView.tsx"
import { TreeView } from "./TreeView.tsx"
import { NotesView } from "./NotesView.tsx"
import { SettingsView } from "./SettingsView.tsx"

export interface BuddyShared {
  ctx: Context
  revision: { getSnapshot(): number; subscribe(l: () => void): () => void; bump(): void }
  toast: { show(message: string, tone?: "success"): void; clear(): void; getSnapshot(): import("../store.ts").ToastState | undefined; subscribe(l: () => void): () => void }
  sideAskTarget: {
    getSnapshot(): { nodeId: string; reference?: import("../../core/references.ts").StudyReference } | undefined
    subscribe(l: () => void): () => void
    set(nodeId: string, reference?: import("../../core/references.ts").StudyReference): void
    focusNode(nodeId: string): void
    getActiveNode(): { nodeId: string; mainSessionId?: string } | undefined
    subscribeActive(listener: () => void): () => void
    markActive(nodeId: string | undefined, mainSessionId?: string): void
    clear(): void
  }
  pendingReference: {
    getSnapshot(): import("../store.ts").PendingReference | undefined
    subscribe(l: () => void): () => void
    set(value: import("../store.ts").PendingReference): void
    clear(): void
  }
  requestDraftPrompt: {
    getSnapshot(): import("../store.ts").PendingPrompt | undefined
    subscribe(l: () => void): () => void
    set(value: import("../store.ts").PendingPrompt): void
    clear(): void
  }
  /** Durable assistant-message sources by rendered Chat row (for precise selection references). */
  assistantSources: import("../assistant-sources.ts").AssistantSourceRegistry
}

export type BuddyViewId = "chat" | "tree" | "notes" | "settings"

const VIEW_LABELS: Record<BuddyViewId, string> = { chat: "侧问", tree: "会话树", notes: "笔记", settings: "设置" }
const VIEWS: { id: BuddyViewId; zh: string }[] = [
  { id: "chat", zh: "侧问" },
  { id: "tree", zh: "会话树" },
  { id: "notes", zh: "笔记" },
  { id: "settings", zh: "设置" },
]

const TABS = VIEWS.map(view => ({ value: view.id, label: VIEW_LABELS[view.id], id: `sb-tab-${view.id}`, panelId: `sb-panel-${view.id}` })) as [{ value: BuddyViewId; label: string; id: string; panelId: string }, ...{ value: BuddyViewId; label: string; id: string; panelId: string }[]]

interface UiState {
  activeView: BuddyViewId
  activeNodeId?: string
  /** Nodes whose children are shown; absent/empty means the tree starts collapsed (D25). */
  expanded: string[]
}

function readUi(mainSessionId: string): UiState {
  try {
    const raw = localStorage.getItem(`study-buddy.ui.${mainSessionId}`)
    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<UiState> & { collapsed?: string[] }
      // D25: the tree starts collapsed; a legacy per-session collapsed list is ignored.
      return {
        activeView: parsed.activeView ?? "tree",
        ...(parsed.activeNodeId === undefined ? {} : { activeNodeId: parsed.activeNodeId }),
        expanded: Array.isArray(parsed.expanded) ? parsed.expanded : [],
      }
    }
  } catch { /* ignore corrupt ui state */ }
  return { activeView: "tree", expanded: [] }
}

export function BuddyPage(props: PropsRuntime<"sidebar.right.pane.tab"> & PropsRenderSlots<"study-buddy.conversation"> & { shared: BuddyShared }) {
  const { shared, SessionProvider, renderSlot, useTabInfo } = props
  const sessionId = String(props.sessionId)
  // Only the side-question chat rendered while this tab is actually visible is an
  // “active side ask”; the selection menu must not offer “追加到当前侧问” otherwise.
  const { tab } = useTabInfo()
  const [ui, setUi] = useState<UiState>(() => readUi(sessionId))
  const [tree, setTree] = useState<StudyTreeView | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)

  useEffect(() => { setUi(readUi(sessionId)) }, [sessionId])

  // A new side-ask focuses the chat sub-view on the new node. Apply a target that
  // arrived before this page mounted (openTabIn mounts asynchronously), then watch.
  useEffect(() => {
    const apply = (): void => {
      const target = shared.sideAskTarget.getSnapshot()
      if (target !== undefined) {
        setUi(prev => ({ ...prev, activeView: "chat", activeNodeId: target.nodeId }))
        // Carry the structured source reference into the new node's composer.
        if (target.reference !== undefined) shared.pendingReference.set({ nodeId: target.nodeId, sessionId: "", reference: target.reference })
        shared.sideAskTarget.clear()
      }
    }
    apply()
    return shared.sideAskTarget.subscribe(apply)
  }, [shared])

  // Publish the currently visible side question for the selection menu.
  const rootId = tree?.tree.rootNodeId
  useEffect(() => {
    const visibleNodeId = ui.activeView === "chat" && tab.visible && ui.activeNodeId !== undefined && ui.activeNodeId !== rootId
      ? ui.activeNodeId
      : undefined
    shared.sideAskTarget.markActive(visibleNodeId, visibleNodeId === undefined ? undefined : sessionId)
  }, [shared, sessionId, ui.activeView, ui.activeNodeId, tab.visible, rootId])

  // Closing the tab (unmount) leaves no visible side ask behind.
  useEffect(() => () => {
    if (shared.sideAskTarget.getActiveNode()?.mainSessionId === sessionId) shared.sideAskTarget.markActive(undefined)
  }, [shared, sessionId])

  useEffect(() => {
    try { localStorage.setItem(`study-buddy.ui.${sessionId}`, JSON.stringify(ui)) } catch { /* ignore */ }
  }, [sessionId, ui])

  useEffect(() => {
    let live = true
    setLoading(true)
    studyApi.readTree(sessionId).then(value => {
      if (live) { setTree(value); setError(undefined); setLoading(false) }
    }).catch((reason: unknown) => {
      if (live) { setError(reason instanceof Error ? reason.message : String(reason)); setLoading(false) }
    })
    return () => { live = false }
  }, [sessionId, shared.revision.getSnapshot()])

  // Live refresh: the Host Session list publishes running/updatedAt changes while
  // answers stream; a visible-tab tick covers nodes whose own session changes do
  // not move the list (a side node is not a list member).
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let lastKey = ""
    const refresh = (): void => {
      if (!alive || document.visibilityState !== "visible") return
      void studyApi.readTree(sessionId).then(value => {
        if (alive) setTree(value)
      }).catch(() => { /* keep the previous tree on a transient failure */ })
    }
    const sessions = shared.ctx.get("sessions") as { list?: { subscribe?: (l: () => void) => () => void; getSnapshot?: () => { ids?: string[]; byId?: Record<string, { running?: boolean; updatedAt?: number }> } } } | undefined
    const keyOf = (): string => {
      const snap = sessions?.list?.getSnapshot?.()
      if (snap === undefined || snap.byId === undefined) return ""
      return Object.entries(snap.byId).map(([id, row]) => `${id}:${row.running === true ? 1 : 0}:${String(row.updatedAt ?? 0)}`).join("|")
    }
    const onList = (): void => {
      const key = keyOf()
      if (key === lastKey) return
      lastKey = key
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(refresh, 300)
    }
    lastKey = keyOf()
    const unsub = sessions?.list?.subscribe?.(onList)
    const interval = setInterval(() => { onList(); refresh() }, 2500)
    return () => {
      alive = false
      if (timer !== undefined) clearTimeout(timer)
      clearInterval(interval)
      unsub?.()
    }
  }, [sessionId, shared])

  const patchUi = (patch: Partial<UiState>): void => setUi(prev => ({ ...prev, ...patch }))

  const openNode = (nodeId: string): void => {
    patchUi({ activeView: "chat", activeNodeId: nodeId })
  }

  const activeNodeId: string | undefined = ui.activeNodeId ?? tree?.tree.rootNodeId

  // Entering the tree with a focused node reveals that node's ancestor path once (D25 default is collapsed).
  // Re-entering the tree or focusing another node reveals again; manual collapses are otherwise kept.
  const treeRef = useRef(tree)
  treeRef.current = tree
  const revealedFor = useRef<string | undefined>(undefined)
  const hasTree = tree !== undefined
  useEffect(() => {
    if (ui.activeView !== "tree") { revealedFor.current = undefined; return }
    const currentTree = treeRef.current
    if (currentTree === undefined || ui.activeNodeId === undefined) return
    const key = `${sessionId}:${ui.activeNodeId}`
    if (revealedFor.current === key) return
    revealedFor.current = key
    const target = ui.activeNodeId
    setUi(prev => {
      const current = new Set(prev.expanded)
      const revealed = revealInTree(currentTree.tree, current, target)
      return revealed.size === current.size ? prev : { ...prev, expanded: [...revealed] }
    })
  }, [ui.activeView, ui.activeNodeId, sessionId, hasTree])

  const content = useMemo(() => {
    if (loading && tree === undefined) return <div className="sb-center">加载中…</div>
    if (error !== undefined) return <div className="sb-center" role="alert">出错了:{error}</div>
    if (tree === undefined) return null
    const common = { tree, sessionId: sessionId as SessionId, shared, openNode, activeNodeId, SessionProvider, renderSlot }
    if (ui.activeView === "chat") return <ChatView {...common} />
    if (ui.activeView === "tree") {
      return <TreeView {...common} expanded={new Set(ui.expanded)} onToggleExpanded={(id, next) => {
        patchUi({ expanded: [...toggleExpanded(new Set(ui.expanded), id, next)] })
      }} />
    }
    if (ui.activeView === "notes") return <NotesView sessionId={sessionId} shared={shared} />
    return <SettingsView sessionId={sessionId} shared={shared} />
  }, [loading, error, tree, ui, sessionId, shared, activeNodeId])

  return (
    <div className="sb-page">
      <style>{BUDDY_CSS}</style>
      <div className="sb-tabs">
        <SegmentedTabs items={TABS} value={ui.activeView} onChange={(value) => patchUi({ activeView: value })} label="Study Buddy 视图" size="sm" />
      </div>
      <div className="sb-body" role="tabpanel" id={`sb-panel-${ui.activeView}`} aria-labelledby={`sb-tab-${ui.activeView}`}>{content}</div>
    </div>
  )
}
