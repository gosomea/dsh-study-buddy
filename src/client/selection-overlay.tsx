/** SelectionOverlay: self-managed selection menu in shell.overlay, styled like the native message-quotes pill. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { Button, MenuSurface } from "@deepseek-ai/dsh-client-ui-primitives/client"
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { BuddyShared } from "./buddy/BuddyPage.tsx"
import { assistantSelectionRow } from "./assistant-sources.ts"
import { captureSourceSelection } from "./source-highlight.ts"
import { createSideAskForSelection } from "./ask/selection-actions.tsx"
import type { StudyReference } from "../core/references.ts"
import { selectionMenuHeight, selectionMenuItems } from "./selection-menu.ts"

interface Picked {
  reference: StudyReference
  left: number
  top: number
  bottom: number
  /** Selection came from the embedded side-question chat (no cite-to-main action). */
  embedded: boolean
}

const ROW_HEIGHT = 28
const MENU_PADDING = 4

export function StudySelectionOverlay({ shared }: PropsRuntime<"shell.overlay"> & { shared: BuddyShared }) {
  const [menu, setMenu] = useState<Picked | undefined>()
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let frame = 0
    const clear = (): void => setMenu(undefined)
    const capture = (): void => {
      const selection = window.getSelection()
      if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return
      const row = assistantSelectionRow(selection)
      if (row === undefined) return
      const range = selection.getRangeAt(0)
      const captured = captureSourceSelection(row, range)
      if (captured === undefined || captured.quote.length > 4000) return
      const resolved = shared.assistantSources.resolve(row)
      const surface = row.closest<HTMLElement>("[data-conversation-session]")
      const sessionId = resolved?.sessionId ?? surface?.dataset.conversationSession
      if (sessionId === undefined) return
      const embedded = surface?.dataset.conversationVariant === "embedded"
      const rect = range.getBoundingClientRect()
      const reference: StudyReference = {
        parentSessionId: sessionId,
        sourceMessageId: resolved?.source.messageId ?? "selection",
        sourceSeq: resolved?.source.sourceSeq ?? Number(row.dataset.chatTurn ?? 0),
        ...(row.dataset.chatTurn !== undefined && Number(row.dataset.chatTurn) >= 1 ? { sourceTurn: Number(row.dataset.chatTurn) } : {}),
        sourceKind: "selection",
        quote: captured.quote,
        textOffset: captured.sourceOffset,
      }
      setMenu({ reference, left: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom, embedded })
    }
    const schedule = (event?: Event): void => {
      if (typeof PointerEvent !== "undefined" && event instanceof PointerEvent && !event.isPrimary) return
      if (event instanceof MouseEvent && event.button !== 0) return
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(capture)
    }
    const pointerStarted = (event: PointerEvent): void => {
      const el = ref.current
      if (el !== null && event.composedPath().includes(el)) return
      clear()
    }
    const clearOnEscape = (event: KeyboardEvent): void => { if (event.key === "Escape") clear() }
    const clearOnViewportChange = (): void => clear()
    document.addEventListener("pointerdown", pointerStarted)
    document.addEventListener("pointerup", schedule, true)
    document.addEventListener("mouseup", schedule, true)
    document.addEventListener("selectionchange", schedule)
    window.addEventListener("wheel", clearOnViewportChange, { capture: true, passive: true })
    window.addEventListener("resize", clearOnViewportChange)
    window.addEventListener("keydown", clearOnEscape)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener("pointerdown", pointerStarted)
      document.removeEventListener("pointerup", schedule, true)
      document.removeEventListener("mouseup", schedule, true)
      document.removeEventListener("selectionchange", schedule)
      window.removeEventListener("wheel", clearOnViewportChange, true)
      window.removeEventListener("resize", clearOnViewportChange)
      window.removeEventListener("keydown", clearOnEscape)
    }
  }, [shared])

  const active = useSyncExternalStore(shared.sideAskTarget.subscribeActive, shared.sideAskTarget.getActiveNode)
  const embedded = menu?.embedded === true
  const items = selectionMenuItems({ hasActiveSideAsk: active !== undefined, embedded })
  const menuHeight = selectionMenuHeight(items.length)

  useLayoutEffect(() => {
    const el = ref.current
    if (menu === undefined || el === null) return
    const width = el.getBoundingClientRect().width
    const margin = 12
    const below = menu.bottom + 8
    const above = menu.top - menuHeight - 8
    const top = below + menuHeight <= window.innerHeight - margin ? below : above >= margin ? above : Math.max(margin, Math.min(below, window.innerHeight - menuHeight - margin))
    el.style.left = `${Math.max(margin, Math.min(menu.left - width / 2, window.innerWidth - width - margin))}px`
    el.style.top = `${top}px`
  }, [menu, menuHeight])

  if (menu === undefined) return null
  const close = (): void => { window.getSelection()?.removeAllRanges(); setMenu(undefined) }
  const run = async (action: "new" | "append" | "main"): Promise<void> => {
    const picked = menu
    close()
    try { await createSideAskForSelection(shared, picked.reference, action) }
    catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
  }
  const itemStyle = { width: "100%", height: ROW_HEIGHT, minHeight: ROW_HEIGHT, padding: "4px 10px", justifyContent: "flex-start", textAlign: "left" as const, fontSize: 13, lineHeight: "18px" }
  return (
    <MenuSurface compact role="group" aria-label="追问选文" ref={ref} data-study-selection-menu=""
      style={{ position: "fixed", zIndex: 2147483647, display: "flex", flexDirection: "column", width: 208, maxWidth: "calc(100vw - 24px)", boxSizing: "border-box", padding: MENU_PADDING, pointerEvents: "auto", userSelect: "none", border: 0, boxShadow: "var(--dsw-elevation-panel)" }}
      onPointerDownCapture={(event) => { event.preventDefault(); event.stopPropagation() }}>
      {items.includes("append") && (
        <Button size="sm" variant="ghost" style={itemStyle} onClick={() => { void run("append") }}>追加到当前侧问</Button>
      )}
      {items.includes("new") && (
        <Button size="sm" variant="ghost" style={itemStyle} onClick={() => { void run("new") }}>新建侧边追问</Button>
      )}
      {items.includes("main") && (
        <Button size="sm" variant="ghost" style={itemStyle} onClick={() => { void run("main") }}>引用到主会话</Button>
      )}
    </MenuSurface>
  )
}
