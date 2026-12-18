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

/** Pending reference chip to insert into a side-question node composer. */
export interface PendingReference {
  nodeId: string
  sessionId: string
  reference: import("../core/references.ts").StudyReference
}

/** Pending side-ask navigation target and the active side-question node. */
export interface SideAskTargetStore {
  getSnapshot(): { nodeId: string; reference?: import("../core/references.ts").StudyReference } | undefined
  subscribe(listener: () => void): () => void
  /** Ask the Buddy page to focus a node (optionally with a reference to seed the composer). */
  set(nodeId: string, reference?: import("../core/references.ts").StudyReference): void
  /** Focus an existing node without creating a new one. */
  focusNode(nodeId: string): void
  /** Read the node currently focused in the Buddy chat view (undefined when none). */
  getActiveNode(): { nodeId: string; mainSessionId?: string } | undefined
  /** Observe the active node (it changes without the target store changing). */
  subscribeActive(listener: () => void): () => void
  /** Record which node the Buddy chat view is showing (only while the tab is actually visible). */
  markActive(nodeId: string | undefined, mainSessionId?: string): void
  clear(): void
}

/** Create the pending side-ask target store. */
export function createSideAskTargetStore(): SideAskTargetStore {
  const store = createSnapshotStore<{ nodeId: string; reference?: import("../core/references.ts").StudyReference } | undefined>(undefined)
  const activeStore = createSnapshotStore<{ nodeId: string; mainSessionId?: string } | undefined>(undefined)
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    set: (nodeId, reference) => { store.set({ nodeId, ...(reference === undefined ? {} : { reference }) }) },
    focusNode: (nodeId) => { store.set({ nodeId }) },
    getActiveNode: activeStore.getSnapshot,
    subscribeActive: activeStore.subscribe,
    markActive: (nodeId, mainSessionId) => {
      const next = nodeId === undefined ? undefined : { nodeId, ...(mainSessionId === undefined ? {} : { mainSessionId }) }
      const current = activeStore.getSnapshot()
      if (current?.nodeId === next?.nodeId && current?.mainSessionId === next?.mainSessionId) return
      activeStore.set(next)
    },
    clear: () => { store.set(undefined) },
  }
}

/** One pending reference insertion targeted at a node composer. */
export interface PendingReferenceStore {
  getSnapshot(): PendingReference | undefined
  subscribe(listener: () => void): () => void
  set(value: PendingReference): void
  clear(): void
}

/** Create the pending reference insertion store. */
export function createPendingReferenceStore(): PendingReferenceStore {
  const store = createSnapshotStore<PendingReference | undefined>(undefined)
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    set: (value) => { store.set(value) },
    clear: () => { store.set(undefined) },
  }
}


/** One pending plain-text prompt to pre-fill into a node composer (never auto-sent). */
export interface PendingPrompt {
  nodeId: string
  prompt: string
}

/** Pending composer prompt store for one node. */
export interface PendingPromptStore {
  getSnapshot(): PendingPrompt | undefined
  subscribe(listener: () => void): () => void
  set(value: PendingPrompt): void
  clear(): void
}

/** Create the pending composer prompt store. */
export function createPendingPromptStore(): PendingPromptStore {
  const store = createSnapshotStore<PendingPrompt | undefined>(undefined)
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    set: (value) => { store.set(value) },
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
