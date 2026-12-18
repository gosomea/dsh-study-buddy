/** TurnCard: one virtual mainline turn node in the session tree (D26). Display-only view; not a real study node. */
import type { TurnNode } from "./layout.ts"
import { TURN_NODE_HEIGHT, TURN_NODE_WIDTH } from "./layout.ts"
import { IconChevron } from "../icons.tsx"
import { Tooltip } from "@deepseek-ai/dsh-client-ui-primitives/client"

export function TurnCard({ turn, open, onToggle, onOpenMain }: {
  turn: TurnNode
  /** Whether this turn node shows its side-question children. */
  open: boolean
  onToggle: () => void
  onOpenMain: () => void
}) {
  const label = `第 ${turn.turn} 轮`
  const title = turn.question === "" ? label : `${label} · ${turn.question}`
  return (
    <div
      className="sb-turnnode"
      data-testid="sb-turn-node"
      data-study-turn-node={turn.turn}
      data-open={open}
      title={title}
      style={{ left: turn.x, top: turn.y, width: TURN_NODE_WIDTH, height: TURN_NODE_HEIGHT }}
      {...(turn.hasChildren ? {
        onClick: onToggle,
        role: "button" as const,
        tabIndex: 0,
        onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle() } },
      } : {})}
    >
      <div className="sb-turnnode-head">
        <span className="sb-turnnode-label">{label}</span>
        {turn.hasChildren && (
          <span className="sb-turnnode-count" data-testid="sb-turn-node-count">
            <IconChevron size={11} open={open} />
            <span>{turn.childCount}</span>
          </span>
        )}
      </div>
      <div className="sb-turnnode-question" data-testid="sb-turn-node-question">
        {turn.question === "" ? <span className="sb-turnnode-empty">（这一轮没有可显示的问题）</span> : turn.question}
      </div>
      <Tooltip label="在主会话查看该轮" side="bottom">
        <button
          type="button"
          className="sb-turnnode-jump"
          data-testid="sb-turn-node-jump"
          aria-label={`在主会话查看第 ${turn.turn} 轮`}
          onClick={e => { e.stopPropagation(); onOpenMain() }}
          onPointerDown={e => { e.stopPropagation() }}
        >↗</button>
      </Tooltip>
    </div>
  )
}
