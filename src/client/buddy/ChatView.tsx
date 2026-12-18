/** ChatView: the side-question conversation sub-view (source bar + path bar + native chat). */
import { useEffect, useRef } from "react"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { PropsRenderSlots } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { StudyTreeView } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { findNode } from "../../core/tree.ts"
import { EmbeddedChat } from "./EmbeddedChat.tsx"
import { SourceBar } from "./SourceBar.tsx"
import { PathBar } from "./PathBar.tsx"
import { IconTrash } from "../icons.tsx"
import { Button, Checkbox, Tag } from "@deepseek-ai/dsh-client-ui-primitives/client"
import { studyApi } from "../api.ts"
import { insertReferenceForSession } from "../references.tsx"
import { inputActionsFor } from "../input-bridge.tsx"

export interface ChatViewProps {
  tree: StudyTreeView
  sessionId: SessionId
  shared: BuddyShared
  activeNodeId?: string | undefined
  openNode: (id: string) => void
  SessionProvider: PropsRenderSlots<"study-buddy.conversation">["SessionProvider"]
  renderSlot: PropsRenderSlots<"study-buddy.conversation">["renderSlot"]
}

export function ChatView({ tree, sessionId, shared, activeNodeId, openNode, SessionProvider, renderSlot }: ChatViewProps) {
  const rootId = tree.tree.rootNodeId
  // The main conversation never renders in the right sidebar: only side-question nodes do.
  const id = activeNodeId !== undefined && activeNodeId !== rootId ? activeNodeId : undefined
  const node = id === undefined ? undefined : tree.nodes[id]
  if (id === undefined || node === undefined) {
    return (
      <div className="sb-center">
        <div>还没有选中的侧问节点。</div>
        <div>在主会话的回答旁点“侧问”，或选中一句话“详细追问”。</div>
      </div>
    )
  }
  const session = findNode(tree.tree, id)
  const status = node.status
  const parentSession = tree.tree.nodes.find(n => n.id === node.parentNodeId)?.sessionId ?? sessionId
  // Mark the node shown in the chat view as the "active side question" so the
  // main-conversation selection menu can offer "追加到当前侧问".
  useEffect(() => {
    if (id !== undefined) shared.sideAskTarget.markActive(id)
  }, [shared, id])

  // A reference appended from the main conversation lands in this node's composer.
  useEffect(() => {
    const apply = (): void => {
      const pending = shared.pendingReference.getSnapshot()
      if (pending === undefined || pending.nodeId !== id) return
      shared.pendingReference.clear()
      if (session === undefined) return
      void insertReferenceForSession(shared.ctx, String(session.sessionId), pending.reference).catch((reason: unknown) => {
        shared.toast.show(reason instanceof Error ? reason.message : String(reason))
      })
    }
    apply()
    return shared.pendingReference.subscribe(apply)
  }, [shared, id, session])

  // A prompt requested by “用 AI 整理” lands in this node's composer (editable, never auto-sent).
  useEffect(() => {
    const apply = (): void => {
      const pending = shared.requestDraftPrompt.getSnapshot()
      if (pending === undefined || pending.nodeId !== id) return
      shared.requestDraftPrompt.clear()
      if (session === undefined) return
      void inputActionsFor(String(session.sessionId)).then(actions => {
        actions.setDraft(pending.prompt)
        actions.persistDraft()
      }).catch((reason: unknown) => {
        shared.toast.show(reason instanceof Error ? reason.message : String(reason))
      })
    }
    apply()
    return shared.requestDraftPrompt.subscribe(apply)
  }, [shared, id, session])

  const onDelete = async (): Promise<void> => {
    if (!window.confirm("删除该节点及其子树？底层会话保留。")) return
    await studyApi.deleteNode(sessionId, id)
    shared.revision.bump()
    openNode(rootId)
  }
  const onToggleIncluded = async (): Promise<void> => {
    await studyApi.updateNode(sessionId, id, { included: !node.included })
    shared.revision.bump()
  }
  const onRename = async (): Promise<void> => {
    const next = window.prompt("重命名节点", node.displayTitle)
    if (next === null) return
    const title = next.trim()
    if (title === "") return
    await studyApi.updateNode(sessionId, id, { title })
    shared.revision.bump()
  }

  return (
    <div className="sb-chat">
      <SourceBar node={node} tree={tree} shared={shared} />
      <PathBar tree={tree} activeNodeId={id} openNode={openNode} />
      <div className="sb-chat-body">
        {status === "missing"
          ? <div className="sb-center">会话丢失。可在会话树里移除该节点。</div>
          : session !== undefined && <EmbeddedChat key={id} ctx={shared.ctx} sessionId={session.sessionId} foldInherited SessionProvider={SessionProvider} renderSlot={renderSlot} reference={node.anchor === undefined ? undefined : { parentSessionId: parentSession, sourceMessageId: "anchor-" + String(node.anchor.seq), sourceSeq: node.anchor.seq, sourceKind: node.anchor.kind === "quote" ? "selection" : "turn", quote: node.anchor.quote ?? "" }} />}
      </div>
      <div className="sb-nodebar">
        <span className="sb-nodebar-title" title={node.displayTitle}>{node.displayTitle}</span>
        <Button size="sm" variant="ghost" icon={<svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.35} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11.3 2.7 13.3 4.7 5.3 12.7 2.7 13.3 3.3 10.7Z" /><path d="M9.3 4.7 11.3 6.7" /></svg>} onClick={() => { void onRename() }} aria-label="重命名节点" title="重命名节点" />
        <Checkbox checked={node.included} onChange={() => { void onToggleIncluded() }} label="收入笔记" />
        <div className="sb-spacer" />
        <Button size="sm" variant="ghost" icon={<IconTrash size={14} />} onClick={() => { void onDelete() }} aria-label="删除节点" title="删除节点" />
      </div>
    </div>
  )
}
