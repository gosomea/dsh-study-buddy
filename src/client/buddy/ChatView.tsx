/** ChatView: the side-question conversation sub-view (source bar + path bar + native chat). */
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { PropsRenderSlots } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { StudyTreeView } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { findNode } from "../../core/tree.ts"
import { EmbeddedChat } from "./EmbeddedChat.tsx"
import { SourceBar } from "./SourceBar.tsx"
import { PathBar } from "./PathBar.tsx"
import { IconTrash } from "../icons.tsx"
import { studyApi } from "../api.ts"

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

  return (
    <div className="sb-chat">
      <SourceBar node={node} tree={tree} />
      <PathBar tree={tree} activeNodeId={id} openNode={openNode} />
      <div className="sb-chat-body">
        {status === "missing"
          ? <div className="sb-center">会话丢失。可在会话树里移除该节点。</div>
          : session !== undefined && <EmbeddedChat key={id} ctx={shared.ctx} sessionId={session.sessionId} foldInherited SessionProvider={SessionProvider} renderSlot={renderSlot} quote={node.anchor?.quote} />}
      </div>
      <div className="sb-nodebar">
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12 }}>
          <input type="checkbox" checked={node.included} onChange={() => { void onToggleIncluded() }} />
          收入笔记
        </label>
        <div className="sb-spacer" />
        <button className="sb-iconbtn" title="删除节点" onClick={() => { void onDelete() }}><IconTrash size={14} /></button>
      </div>
    </div>
  )
}