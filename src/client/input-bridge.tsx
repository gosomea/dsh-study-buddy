/** InputBridge: expose the composer InputActions of session-scope conversations by session id. */
import { useEffect, useRef } from "react"
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { InputActions } from "@deepseek-ai/dsh-client-ui-conversation/client"

const inputs = new Map<string, InputActions>()
const waiters = new Map<string, Set<() => void>>()

/** Register input actions for one session and wake pending waiters. */
export function provideInput(sessionId: string, actions: InputActions): void {
  inputs.set(sessionId, actions)
  const pending = waiters.get(sessionId)
  if (pending !== undefined) {
    waiters.delete(sessionId)
    for (const notify of pending) notify()
  }
}

/** Remove the session entry when the composer unmounts. */
export function withdrawInput(sessionId: string, actions: InputActions): void {
  if (inputs.get(sessionId) === actions) inputs.delete(sessionId)
}

/** Resolve input actions for one session, waiting briefly for a mount to publish them. */
export function inputActionsFor(sessionId: string, timeoutMs = 8000): Promise<InputActions> {
  const present = inputs.get(sessionId)
  if (present !== undefined) return Promise.resolve(present)
  return new Promise<InputActions>((resolve, reject) => {
    const timer = setTimeout(() => { waiters.get(sessionId)?.delete(check); reject(new Error("输入框尚未就绪，请稍后重试")) }, timeoutMs)
    const check = (): void => {
      const value = inputs.get(sessionId)
      if (value === undefined) return
      clearTimeout(timer)
      resolve(value)
    }
    const set = waiters.get(sessionId) ?? new Set<() => void>()
    set.add(check)
    waiters.set(sessionId, set)
    check()
  })
}

/** Current input actions for a session, without waiting. */
export function peekInput(sessionId: string): InputActions | undefined {
  return inputs.get(sessionId)
}

/** Slot occupant on conversation.input.dock: records this composer's InputActions. */
export function InputBridge({ sessionId, inputActions }: PropsRuntime<"conversation.input.dock">) {
  const id = String(sessionId)
  const latest = useRef(inputActions)
  latest.current = inputActions
  useEffect(() => {
    provideInput(id, latest.current)
    return () => { withdrawInput(id, latest.current) }
  }, [id])
  return null
}