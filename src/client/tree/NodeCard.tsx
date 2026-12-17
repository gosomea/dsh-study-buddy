/** NodeCard: one node in the session tree. */
import type { LayoutNode } from "./layout.ts"
import { NODE_WIDTH, NODE_HEIGHT } from "./layout.ts"
import type { StudyNodeView } from "../../contract/types.ts"
import { IconChevron } from "../icons.tsx"
import { StateDot, Tag } from "@deepseek-ai/dsh-client-ui-primitives/client"

const STATUS_DOT: Record<string, "done" | "warning" | "ongoing" | "error" | "idle"> = {
  draft: "idle",
  running: "ongoing",
  done: "done",
  failed: "error",
  stopped: "warning",
  missing: "error",
}

export function NodeCard({ placed, view, active, collapsed, hasChildren, onOpen, onToggle }: {
  placed: LayoutNode
  view: StudyNodeView | undefined
  active: boolean
  collapsed: boolean
  hasChildren: boolean
  onOpen: () => void
  onToggle: () => void
}) {
  const title = view?.displayTitle ?? "节点"
  const excerpt = view?.lastAnswerExcerpt
  const status = view?.status ?? "draft"
  const dot = STATUS_DOT[status] ?? "idle"
  return (
    <div className="sb-nodecard" data-active={active} style={{ left: placed.x, top: placed.y, width: NODE_WIDTH, height: NODE_HEIGHT }} onClick={onOpen} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen() } }}>
      <div className="sb-nodecard-title">{title}</div>
      {excerpt !== undefined && <div className="sb-nodecard-excerpt">{excerpt}</div>}
      <div className="sb-nodecard-meta">
        <StateDot state={dot} />
        <span>{statusLabel(status)}</span>
        {view?.included === false && <Tag tone="quiet">未收入</Tag>}
        {hasChildren && <button className="sb-iconbtn" onClick={e => { e.stopPropagation(); onToggle() }} title={collapsed ? "展开" : "折叠"}><IconChevron size={12} open={!collapsed} /></button>}
      </div>
    </div>
  )
}

function statusLabel(status: string): string {
  switch (status) {
    case "draft": return "待提问"
    case "running": return "生成中"
    case "done": return "完成"
    case "failed": return "失败"
    case "stopped": return "已停止"
    case "missing": return "丢失"
    default: return status
  }
}
