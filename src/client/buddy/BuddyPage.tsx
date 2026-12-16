/** BuddyPage: the right-sidebar Study Buddy workbench with four sub-views. */
import { useEffect, useMemo, useState } from "react"
import type { Context } from "@deepseek-ai/cordis"
import type { PropsRuntime, PropsRenderSlots } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { StudyTreeView } from "../../contract/types.ts"
import { studyApi } from "../api.ts"
import { BUDDY_CSS } from "../styles.ts"
import { ChatView } from "./ChatView.tsx"
import { TreeView } from "./TreeView.tsx"
import { NotesView } from "./NotesView.tsx"
import { SettingsView } from "./SettingsView.tsx"

export interface BuddyShared {
  ctx: Context
  revision: { getSnapshot(): number; subscribe(l: () => void): () => void; bump(): void }
  toast: { show(message: string, tone?: "success"): void; clear(): void }
  sideAskTarget: { getSnapshot(): { nodeId: string } | undefined; subscribe(l: () => void): () => void; set(nodeId: string): void; clear(): void }
}

export type BuddyViewId = "chat" | "tree" | "notes" | "settings"

const VIEWS: { id: BuddyViewId; zh: string }[] = [
  { id: "chat", zh: "侧问" },
  { id: "tree", zh: "会话树" },
  { id: "notes", zh: "笔记" },
  { id: "settings", zh: "设置" },
]

interface UiState {
  activeView: BuddyViewId
  activeNodeId?: string
  collapsed: string[]
}

function readUi(mainSessionId: string): UiState {
  try {
    const raw = localStorage.getItem(`study-buddy.ui.${mainSessionId}`)
    if (raw !== null) { const parsed = JSON.parse(raw) as UiState; return { ...parsed, activeView: parsed.activeView ?? "tree" } }
  } catch { /* ignore corrupt ui state */ }
  return { activeView: "tree", collapsed: [] }
}

export function BuddyPage(props: PropsRuntime<"sidebar.right.pane.tab"> & PropsRenderSlots<"study-buddy.conversation"> & { shared: BuddyShared }) {
  const { shared, SessionProvider, renderSlot } = props
  const sessionId = String(props.sessionId)
  const [ui, setUi] = useState<UiState>(() => readUi(sessionId))
  const [tree, setTree] = useState<StudyTreeView | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)

  useEffect(() => { setUi(readUi(sessionId)) }, [sessionId])

  // A new side-ask focuses the chat sub-view on the new node.
  useEffect(() => {
    return shared.sideAskTarget.subscribe(() => {
      const target = shared.sideAskTarget.getSnapshot()
      if (target !== undefined) {
        setUi(prev => ({ ...prev, activeView: "chat", activeNodeId: target.nodeId }))
        shared.sideAskTarget.clear()
      }
    })
  }, [shared])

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

  const patchUi = (patch: Partial<UiState>): void => setUi(prev => ({ ...prev, ...patch }))

  const openNode = (nodeId: string): void => {
    patchUi({ activeView: "chat", activeNodeId: nodeId })
  }

  const activeNodeId: string | undefined = ui.activeNodeId ?? tree?.tree.rootNodeId

  const content = useMemo(() => {
    if (loading && tree === undefined) return <div className="sb-center">加载中…</div>
    if (error !== undefined) return <div className="sb-center" role="alert">出错了:{error}</div>
    if (tree === undefined) return null
    const common = { tree, sessionId: sessionId as SessionId, shared, openNode, activeNodeId, SessionProvider, renderSlot }
    if (ui.activeView === "chat") return <ChatView {...common} />
    if (ui.activeView === "tree") {
      return <TreeView {...common} collapsed={new Set(ui.collapsed)} onToggleCollapsed={(id, next) => {
        patchUi({ collapsed: next ? [...ui.collapsed, id] : ui.collapsed.filter(x => x !== id) })
      }} onCollapseAll={() => patchUi({ collapsed: tree.tree.nodes.filter(n => n.id !== tree.tree.rootNodeId).map(n => n.id) })} onExpandAll={() => patchUi({ collapsed: [] })} />
    }
    if (ui.activeView === "notes") return <NotesView sessionId={sessionId} shared={shared} />
    return <SettingsView sessionId={sessionId} shared={shared} />
  }, [loading, error, tree, ui, sessionId, shared, activeNodeId])

  return (
    <div className="sb-page">
      <style>{BUDDY_CSS}</style>
      <div className="sb-tabs" role="tablist">
        {VIEWS.map(view => (
          <button key={view.id} role="tab" aria-selected={ui.activeView === view.id} className="sb-path-item" data-current={ui.activeView === view.id} onClick={() => patchUi({ activeView: view.id })}>{view.zh}</button>
        ))}
      </div>
      <div className="sb-body">{content}</div>
    </div>
  )
}
