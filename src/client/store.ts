/** Minimal observable snapshot store for client state. */

export interface SnapshotStore<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
  set(next: T): void
}

/**
 * Create a snapshot store with reference identity preserved for equal values.
 * @param initial - Initial value.
 * @returns Store.
 */
export function createSnapshotStore<T>(initial: T): SnapshotStore<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set: (next) => {
      if (Object.is(next, value)) return
      value = next
      for (const listener of listeners) listener()
    },
  }
}

/** Revision counter shared by the workbench and the ask dialog. */
export interface RevisionStore {
  getSnapshot(): number
  subscribe(listener: () => void): () => void
  bump(): void
}

/** Create a revision counter that notifies subscribers on every bump. */
export function createRevisionStore(): RevisionStore {
  let value = 0
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    bump: () => {
      value += 1
      for (const listener of listeners) listener()
    },
  }
}

export interface ToastState {
  message: string
  tone?: 'success'
}

/** Pending side-ask navigation target: which node the Buddy chat view should focus. */
export interface SideAskTargetStore {
  getSnapshot(): { nodeId: string } | undefined
  subscribe(listener: () => void): () => void
  set(nodeId: string): void
  clear(): void
}

/** Create the pending side-ask target store. */
export function createSideAskTargetStore(): SideAskTargetStore {
  const store = createSnapshotStore<{ nodeId: string } | undefined>(undefined)
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    set: (nodeId) => { store.set({ nodeId }) },
    clear: () => { store.set(undefined) },
  }
}

/** Root-level toast store; one toast shows at a time. */
export interface ToastStore {
  getSnapshot(): ToastState | undefined
  subscribe(listener: () => void): () => void
  show(message: string, tone?: 'success'): void
  clear(): void
}

/** Create the toast store. */
export function createToastStore(): ToastStore {
  const store = createSnapshotStore<ToastState | undefined>(undefined)
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    show: (message, tone) => { store.set(tone === undefined ? { message } : { message, tone }) },
    clear: () => { store.set(undefined) },
  }
}
