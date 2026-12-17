/** SelectionOverlay: our own selection menu in shell.overlay (the native message-quotes pill unmounts us on outside click). */
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { MenuSurface } from "@deepseek-ai/dsh-client-ui-primitives/client"
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { BuddyShared } from "./buddy/BuddyPage.tsx"
import { createSideAskForSelection } from "./ask/selection-actions.tsx"

interface Picked {
  quote: string
  sessionId: string
  left: number
  top: number
  bottom: number
}

export function StudySelectionOverlay({ shared }: PropsRuntime<"shell.overlay"> & { shared: BuddyShared }) {
  const [menu, setMenu] = useState<Picked | undefined>()
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let frame = 0
    const clear = (): void => setMenu(undefined)
    const capture = (): void => {
      const selection = window.getSelection()
      if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return
      const range = selection.getRangeAt(0)
      const start = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer as Element : range.startContainer.parentElement
      const row = start?.closest<HTMLElement>("[data-chat-flow-kind=\"assistant\"], [data-chat-flow-kind=\"assistant-step\"]")
      if (row === null || row === undefined || !row.contains(range.endContainer)) return
      if (row.closest("[data-study-embedded]") !== null) return
      const surface = row.closest<HTMLElement>("[data-conversation-session]")
      const sessionId = surface?.dataset.conversationSession
      if (sessionId === undefined) return
      const quote = selection.toString().trim()
      if (quote === "" || quote.length > 4000) return
      const rect = range.getBoundingClientRect()
      setMenu({ quote, sessionId, left: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom })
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
    document.addEventListener("pointerdown", pointerStarted)
    document.addEventListener("pointerup", schedule, true)
    document.addEventListener("mouseup", schedule, true)
    document.addEventListener("selectionchange", schedule)
    window.addEventListener("keydown", clearOnEscape)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener("pointerdown", pointerStarted)
      document.removeEventListener("pointerup", schedule, true)
      document.removeEventListener("mouseup", schedule, true)
      document.removeEventListener("selectionchange", schedule)
      window.removeEventListener("keydown", clearOnEscape)
    }
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (menu === undefined || el === null) return
    const { width, height } = el.getBoundingClientRect()
    const margin = 12
    const below = menu.bottom + 8
    const above = menu.top - height - 8
    const top = below + height <= window.innerHeight - margin ? below : above >= margin ? above : Math.max(margin, Math.min(below, window.innerHeight - height - margin))
    el.style.left = `${Math.max(margin, Math.min(menu.left - width / 2, window.innerWidth - width - margin))}px`
    el.style.top = `${top}px`
  }, [menu])

  if (menu === undefined) return null
  const close = (): void => { window.getSelection()?.removeAllRanges(); setMenu(undefined) }
  const active = shared.sideAskTarget.getActiveNode()
  const run = async (action: "new" | "append" | "main"): Promise<void> => {
    const picked = menu
    close()
    try { await createSideAskForSelection(shared, picked.sessionId, picked.quote, action) }
    catch (error: unknown) { shared.toast.show(error instanceof Error ? error.message : String(error)) }
  }
  return (
    <div ref={ref} style={{ position: "fixed", zIndex: 90, pointerEvents: "auto" }}>
      <MenuSurface compact role="group" aria-label="追问选文" data-study-selection-menu="" style={{ position: "fixed" }}
        onPointerDownCapture={(event) => { event.preventDefault(); event.stopPropagation() }}>
        {active !== undefined && (
          <button type="button" role="menuitem" className="sb-menu-item" onClick={() => { void run("append") }}>追加到当前侧问</button>
        )}
        <button type="button" role="menuitem" className="sb-menu-item" onClick={() => { void run("new") }}>详细追问</button>
        <button type="button" role="menuitem" className="sb-menu-item" onClick={() => { void run("main") }}>引用到主会话</button>
      </MenuSurface>
    </div>
  )
}