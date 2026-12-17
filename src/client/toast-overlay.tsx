/** Toast overlay: shows the latest Study Buddy notice through the native shell.overlay slot. */
import { useSyncExternalStore } from "react"
import { Toast } from "@deepseek-ai/dsh-client-ui-primitives/client"
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { BuddyShared } from "./buddy/BuddyPage.tsx"

export function ToastOverlay({ shared }: PropsRuntime<"shell.overlay"> & { shared: BuddyShared }) {
  const toast = useSyncExternalStore(shared.toast.subscribe, shared.toast.getSnapshot, shared.toast.getSnapshot)
  if (toast === undefined) return null
  return <Toast key={toast.message} text={toast.message} {...(toast.tone === "success" ? { tone: "success" as const } : {})} onDone={() => shared.toast.clear()} />
}