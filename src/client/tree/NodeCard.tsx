/** NodeCard: one node in the session tree. */
import type { LayoutNode } from "./layout.ts"
import { NODE_WIDTH, NODE_HEIGHT } from "./layout.ts"
import type { StudyNodeView } from "../../contract/types.ts"
import { IconChevron } from "../icons.tsx"
import { StateDot, Tag, Tooltip } from "@deepseek-ai/dsh-client-ui-primitives/client"

const STATUS_DOT: Record<string, "done" | "warning" | "ongoing" | "error" | "idle"> = {
  draft: "idle",
  running: "ongoing",
  done: "done",
  failed: "error",
  stopped: "warning",
  missing: "error",
}

export function NodeCard({ placed, view, active, root, collapsed, hasChildren, dragging, onOpen, onToggle, onDragStart }: {
  placed: LayoutNode
  view: StudyNodeView | undefined
  active: boolean
  root: boolean
  collapsed: boolean
  hasChildren: boolean
  dragging: boolean
  onOpen: () => void
  onToggle: () => void
  onDragStart: (event: React.PointerEvent<HTMLDivElement>) => void
}) {
  const title = view?.displayTitle ?? "节点"
  const excerpt = view?.lastAnswerExcerpt
  const status = view?.status ?? "draft"
  const dot = STATUS_DOT[status] ?? "idle"
  return (
    <div
      className="sb-nodecard"
      data-active={active}
      data-root={root}
      data-dragging={dragging}
      style={{ left: placed.x, top: placed.y, width: NODE_WIDTH, height: NODE_HEIGHT }}
      onClick={root ? undefined : onOpen}
      onPointerDown={onDragStart}
      role={root ? undefined : "button"}
      tabIndex={root ? undefined : 0}
      aria-disabled={root ? true : undefined}
      onKeyDown={e => { if (!root && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen() } }}
    >
      <div className="sb-nodecard-head">
        {root && <Tag tone="info">主线</Tag>}
        <div className="sb-nodecard-title">{title}</div>
      </div>
      {excerpt !== undefined && <div className="sb-nodecard-excerpt">{excerpt}</div>}
      <div className="sb-nodecard-meta">
        <StateDot state={dot} />
        <span>{statusLabel(status)}</span>
        {view?.included === false && <Tag tone="quiet">未收入</Tag>}
        {hasChildren && (
          <Tooltip label={collapsed ? "展开子节点" : "折叠子节点"} side="bottom">
            <button
              type="button"
              className="sb-nodecard-toggle"
              aria-label={collapsed ? "展开子节点" : "折叠子节点"}
              aria-expanded={!collapsed}
              onClick={e => { e.stopPropagation(); onToggle() }}
              onPointerDown={e => { e.stopPropagation() }}
            >
              <IconChevron size={12} open={!collapsed} />
              <span>{(view?.childCount ?? 0)}</span>
            </button>
          </Tooltip>
        )}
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