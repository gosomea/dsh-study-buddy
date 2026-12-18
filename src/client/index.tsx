/** dsh-study-buddy Client plugin: a right-sidebar Study Buddy workbench (side-ask / tree / notes / settings). */
import type { Context } from "@deepseek-ai/cordis"
import type {} from "@deepseek-ai/dsh-client-ui-slots/client"
import type {} from "@deepseek-ai/dsh-client-ui-renderer/client"
import type {} from "@deepseek-ai/dsh-client-ui-sidebar-right/client"
import type {} from "@deepseek-ai/dsh-client-ui-conversation/client"
import type {} from "@deepseek-ai/dsh-client-ui-chat/client"
import type {} from "@deepseek-ai/dsh-api-session-controller/client"
import type {} from "@deepseek-ai/dsh-message-quotes/client"
import { BuddyPage, type BuddyShared } from "./buddy/BuddyPage.tsx"
import { BuddyConversation } from "./buddy/EmbeddedChat.tsx"
import { SideAskAction } from "./ask/SideAskActions.tsx"
import { IconAsk } from "./icons.tsx"
import { createRevisionStore, createToastStore, createSideAskTargetStore, createPendingReferenceStore, createPendingPromptStore } from "./store.ts"
import { createAssistantSourceRegistry } from "./assistant-sources.ts"
import { registerStudyReferences } from "./references.tsx"
import { InputBridge } from "./input-bridge.tsx"
import { ToastOverlay } from "./toast-overlay.tsx"
import { StudySelectionOverlay } from "./selection-overlay.tsx"

declare module "@deepseek-ai/dsh-api-session-controller/client" {
  interface SessionReferenceSourceMap { studyBuddy: unknown }
}

declare module "@deepseek-ai/dsh-client-ui-slots/client" {
  interface SlotMap {
    "study-buddy.conversation": { kind: "single"; scope: "session" }
  }
}

export const BUDDY_KIND = "study-buddy"

export const inject = [
  "slots", "locale", "sessions", "uiConversation", "conversation",
  "sidebarRight", "sidebarRightTabs", "configForms", "inputTriggers", "uiWorkspace",
]

/** Activate the Client plugin. */
export function apply(ctx: Context): void {
  const revision = createRevisionStore()
  const toast = createToastStore()
  const sideAskTarget = createSideAskTargetStore()
  const pendingReference = createPendingReferenceStore()
  const requestDraftPrompt = createPendingPromptStore()
  const assistantSources = createAssistantSourceRegistry()
  const shared: BuddyShared = { ctx, revision, toast, sideAskTarget, pendingReference, requestDraftPrompt, assistantSources }

  ctx.effect(() => registerStudyReferences(ctx, shared), "study-buddy: references")

  // Record every conversation composer's InputActions by session so references can be inserted.
  ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
    name: "conversation.input.dock",
    id: "study-buddy-input-bridge",
  }, InputBridge))

  ctx.slots.inject("shell.overlay", () => ctx.slots.register({
    name: "shell.overlay",
    id: "study-buddy-toast",
    order: 60,
  }, (props) => <ToastOverlay {...props} shared={shared} />))

  ctx.slots.inject("shell.overlay", () => ctx.slots.register({
    name: "shell.overlay",
    id: "study-buddy-selection",
    order: 70,
  }, (props) => <StudySelectionOverlay {...props} shared={shared} />))

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: BUDDY_KIND,
    kind: BUDDY_KIND,
    keepMounted: true,
    title: () => "Study Buddy",
    guide: [{ id: BUDDY_KIND, order: 50, title: () => "Study Buddy", description: () => "侧问、会话树与笔记", icon: (props: { size?: number | undefined }) => <IconAsk size={props.size ?? 16} /> }],
  }), "study-buddy: tab type")

  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
    name: "sidebar.right.pane.tab",
    key: BUDDY_KIND,
    locale: "study-buddy",
    children: { "study-buddy.conversation": { kind: "single", scope: "session" } },
    inject: () => ({ hooks: { revision: { getSnapshot: revision.getSnapshot, subscribe: revision.subscribe } } }),
  }, (props) => <BuddyPage {...props} shared={shared} />))

  ctx.slots.inject("study-buddy.conversation", () => ctx.slots.register({
    name: "study-buddy.conversation",
    locale: "study-buddy",
  }, BuddyConversation))

  ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
    name: "sidebar.right.pane.tab.title",
    key: BUDDY_KIND,
  }, () => <span>Study Buddy</span>))

  ctx.slots.inject("conversation.chat.assistant-actions", () => ctx.slots.register({
    name: "conversation.chat.assistant-actions",
    id: "study-buddy-side-ask",
    order: 20,
    locale: "study-buddy",
  }, (props) => <SideAskAction {...props} shared={shared} />))

  // Selection actions are rendered by the StudySelectionOverlay in shell.overlay so the
  // native message-quotes pill does not dismiss the menu on outside pointer events.
}
