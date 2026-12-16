/** Client-side helpers for session-relative workspace resolution and cancellable loading. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Resolve the workspace root for a session from the session list snapshot. */
export function workspaceOfSession(sessionId: SessionId | undefined, list: { byId?: Record<string, { cwd?: string }> } | undefined): string | undefined {
  if (sessionId === undefined || list === undefined) return undefined
  const cwd = list.byId?.[sessionId]?.cwd
  return typeof cwd === 'string' && cwd !== '' ? cwd : undefined
}

/** Debounced async loader with cancellation and a reload trigger. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]): {
  data: T | undefined; error: string | undefined; loading: boolean; reload: () => void
} {
  const [state, setState] = useState<{ data: T | undefined; error: string | undefined; loading: boolean }>({ data: undefined, error: undefined, loading: true })
  const [tick, setTick] = useState(0)
  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    const controller = new AbortController()
    setState(prev => ({ ...prev, loading: true }))
    void loadRef.current(controller.signal).then(
      data => { if (!controller.signal.aborted) setState({ data, error: undefined, loading: false }) },
      (error: unknown) => { if (!controller.signal.aborted) setState(prev => ({ ...prev, error: error instanceof Error ? error.message : String(error), loading: false })) },
    )
    return () => { controller.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  const reload = useCallback(() => { setTick(value => value + 1) }, [])
  return { ...state, reload }
}

/** Interval that runs `callback` while `active` and clears itself on dispose. */
export function useInterval(callback: () => void, delayMs: number | undefined): void {
  const saved = useRef(callback)
  saved.current = callback
  useEffect(() => {
    if (delayMs === undefined) return
    const timer = setInterval(() => { saved.current() }, delayMs)
    return () => { clearInterval(timer) }
  }, [delayMs])
}

/** Subscribe to an external revision store and return its value. */
export function useRevision(getSnapshot: () => number, subscribe: (listener: () => void) => () => void): number {
  const [value, setValue] = useState(getSnapshot)
  useEffect(() => {
    setValue(getSnapshot())
    return subscribe(() => { setValue(getSnapshot()) })
  }, [getSnapshot, subscribe])
  return value
}
