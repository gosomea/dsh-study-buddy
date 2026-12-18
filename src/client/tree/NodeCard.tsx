/** NodeCard: one node in the session tree. */
import { useState } from "react"
import type { LayoutNode } from "./layout.ts"
import { NODE_WIDTH, NODE_HEIGHT } from "./layout.ts"
import type { StudyNodeView } from "../../contract/types.ts"
import { formatNodeTime, formatNodeTimeFull } from "../../core/time.ts"
import { IconChevron } from "../icons.tsx"
import { Menu, StateDot, Tag, Tooltip } from "@deepseek-ai/dsh-client-ui-primitives/client"

const STATUS_DOT: Record<string, "done" | "warning" | "ongoing" | "error" | "idle"> = {
  draft: "idle",
  running: "ongoing",
  done: "done",
  failed: "error",
  stopped: "warning",
  missing: "error",
}

/** Actions available on one non-root node card. */
export interface NodeCardActions {
  onRename: () => void
  onToggleIncluded: () => void
  onDelete: () => void
}

export function NodeCard({ placed, view, active, root, organize, collapsed, hasChildren, dragging, actions, onOpen, onToggle, onDragStart }: {
  placed: LayoutNode
  view: StudyNodeView | undefined
  active: boolean
  root: boolean
  organize: boolean
  collapsed: boolean
  hasChildren: boolean
  dragging: boolean
  actions?: NodeCardActions | undefined
  onOpen: () => void
  onToggle: () => void
  onDragStart: (event: React.PointerEvent<HTMLDivElement>) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const title = view?.displayTitle ?? "节点"
  const excerpt = view?.lastAnswerExcerpt
  const status = view?.status ?? "draft"
  const dot = STATUS_DOT[status] ?? "idle"
  const createdAt = view?.createdAt ?? placed.node.createdAt
  const time = formatNodeTime(createdAt)
  const fullTime = formatNodeTimeFull(createdAt)
  const items = actions === undefined ? [] : [
    { id: "rename", label: "重命名" },
    { id: "included", label: view?.included === false ? "收入笔记" : "取消收入" },
    { id: "delete", label: "删除节点", danger: true },
  ]
  const select = (id: string): void => {
    setMenuOpen(false)
    if (id === "rename") actions?.onRename()
    else if (id === "included") actions?.onToggleIncluded()
    else if (id === "delete") actions?.onDelete()
  }
  return (
    <div
      className="sb-nodecard"
      data-active={active}
      data-root={root}
      data-organize={organize}
      data-dragging={dragging}
      title={title}
      style={{ left: placed.x, top: placed.y, width: NODE_WIDTH, height: NODE_HEIGHT }}
      onClick={root ? undefined : onOpen}
      onPointerDown={onDragStart}
      role={root ? undefined : "button"}
      tabIndex={root ? undefined : 0}
      aria-disabled={root ? true : undefined}
      onKeyDown={e => { if (!root && (e.key === "Enter" || e.key === " ") && (e.target as HTMLElement).closest("button") === null) { e.preventDefault(); onOpen() } }}
    >
      <div className="sb-nodecard-head">
        {root && <Tag tone="info">主线</Tag>}
        {organize && <Tag tone="warning">笔记</Tag>}
        <div className="sb-nodecard-title">{title}</div>
        {actions !== undefined && (
          <span className="sb-nodecard-actions" onPointerDown={e => { e.stopPropagation() }} onClick={e => { e.stopPropagation() }}>
            <Menu open={menuOpen} anchor={
              <button
                type="button"
                className="sb-iconbtn"
                aria-label="节点操作"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={e => { e.stopPropagation(); setMenuOpen(value => !value) }}
              >…</button>
            } items={items} onSelect={select} onClose={() => setMenuOpen(false)} compact side="bottom" align="end" portal />
          </span>
        )}
      </div>
      {excerpt !== undefined && <div className="sb-nodecard-excerpt">{excerpt}</div>}
      <div className="sb-nodecard-meta">
        <StateDot state={dot} />
        <span>{statusLabel(status)}</span>
        {time !== "" && <span className="sb-nodecard-time" title={fullTime}>{time}</span>}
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
