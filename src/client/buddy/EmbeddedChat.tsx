/** EmbeddedChat: retain a node session and render its native Chat with folded inherited history. */
import { useEffect, useRef, useState } from "react"
import type { Context } from "@deepseek-ai/cordis"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { SessionReference, ISessions } from "@deepseek-ai/dsh-api-session-controller/client"
import type { SessionProviderComponent, PropsRenderSlots, PropsRenderFactories } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { StudyReference } from "../../core/references.ts"

interface EmbeddedChatProps {
  ctx: Context
  sessionId: SessionId
  foldInherited: boolean
  /** Structural reference (selection or turn) seeded into the node composer on creation. */
  reference?: StudyReference | undefined
  /** Optional plain prompt to pre-fill after the reference (AI organize). */
  prompt?: string | undefined
  SessionProvider: SessionProviderComponent
  renderSlot: PropsRenderSlots<"study-buddy.conversation">["renderSlot"]
}

export function EmbeddedChat({ ctx, sessionId, foldInherited, reference, prompt, SessionProvider, renderSlot }: EmbeddedChatProps) {
  const [sessionRef, setSessionRef] = useState<SessionReference | undefined>()
  const [error, setError] = useState<string | undefined>()

  useEffect(() => {
    let live = true
    setError(undefined)
    setSessionRef(undefined)
    const ref = (ctx.sessions as unknown as ISessions).retain(sessionId, { source: "studyBuddy", facets: { conversation: true } })
    void ref.ready.then(() => {
      if (!live) return
      if (foldInherited) ctx.get("uiConversation")?.binding(ref.binding).setInheritedHistoryFolded(true)
      setSessionRef(ref)
    }).catch((reason: unknown) => {
      if (live) setError(reason instanceof Error ? reason.message : String(reason))
    })
    return () => {
      live = false
      if (foldInherited) {
        try { ctx.get("uiConversation")?.binding(ref.binding).setInheritedHistoryFolded(false) } catch { /* best effort */ }
      }
      ref.release()
    }
  }, [ctx, sessionId, foldInherited])

  if (error !== undefined) return <div className="sb-center" role="alert">{error}</div>
  if (sessionRef === undefined) return <div className="sb-center">加载侧问…</div>
  return <SessionProvider session={sessionRef}>{renderSlot("study-buddy.conversation", { reference, prompt })}</SessionProvider>
}

/** The study-buddy.conversation child-slot occupant: render the native embedded conversation. */
export function BuddyConversation({ renderFactorySlot, reference, prompt, sessionId }: PropsRenderFactories & { reference?: StudyReference; prompt?: string; sessionId?: string }) {
  const ignoreWorkspacePick = (): Promise<void> => Promise.resolve()
  void reference
  void prompt
  void sessionId
  return <>{renderFactorySlot("conversation.content",
    { variant: "embedded", phase: "active", hero: false, onWorkspaceSelected: ignoreWorkspacePick },
    { slots: { views: BuddyChatView } })}</>
}

function BuddyChatView({ renderSlot }: { renderSlot: (name: "conversation.session", props: { view: string }) => unknown }) {
  return <>{renderSlot("conversation.session", { view: "chat" })}</>
}
