/** EmbeddedChat: retain a node session and render its native Chat with folded inherited history. */
import { useEffect, useRef, useState } from "react"
import type { Context } from "@deepseek-ai/cordis"
import type { SessionId } from "@deepseek-ai/dsh-session/types"
import type { SessionReference, ISessions } from "@deepseek-ai/dsh-api-session-controller/client"
import type { SessionProviderComponent, PropsRenderSlots, PropsRenderFactories } from "@deepseek-ai/dsh-client-ui-slots/client"
import type { InputActions } from "@deepseek-ai/dsh-client-ui-conversation/client"

interface EmbeddedChatProps {
  ctx: Context
  sessionId: SessionId
  foldInherited: boolean
  /** Quote selected from the parent answer, inserted into the node composer as a native quote. */
  quote?: string | undefined
  SessionProvider: SessionProviderComponent
  renderSlot: PropsRenderSlots<"study-buddy.conversation">["renderSlot"]
}

export function EmbeddedChat({ ctx, sessionId, foldInherited, quote, SessionProvider, renderSlot }: EmbeddedChatProps) {
  const [reference, setReference] = useState<SessionReference | undefined>()
  const [error, setError] = useState<string | undefined>()

  useEffect(() => {
    let live = true
    setError(undefined)
    setReference(undefined)
    const ref = (ctx.sessions as unknown as ISessions).retain(sessionId, { source: "studyBuddy", facets: { conversation: true } })
    void ref.ready.then(binding => {
      if (!live) return
      if (foldInherited) ctx.get("uiConversation")?.binding(binding).setInheritedHistoryFolded(true)
      setReference(ref)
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
  if (reference === undefined) return <div className="sb-center">加载侧问…</div>
  return <SessionProvider session={reference}>{renderSlot("study-buddy.conversation", { quote })}</SessionProvider>
}

/** The study-buddy.conversation child-slot occupant: render the native embedded conversation. */
export function BuddyConversation({ renderFactorySlot, quote, inputActions }: PropsRenderFactories & { quote?: string; inputActions?: InputActions }) {
  const ignoreWorkspacePick = (): Promise<void> => Promise.resolve()
  const seeded = useRef(false)
  useEffect(() => {
    if (seeded.current || quote === undefined || quote === "" || inputActions === undefined) return
    seeded.current = true
    inputActions.insertQuote(quote)
    inputActions.persistDraft()
  }, [quote, inputActions])
  return <>{renderFactorySlot("conversation.content",
    { variant: "embedded", phase: "active", hero: false, onWorkspaceSelected: ignoreWorkspacePick },
    { slots: { views: BuddyChatView } })}</>
}

function BuddyChatView({ renderSlot }: { renderSlot: (name: "conversation.session", props: { view: string }) => unknown }) {
  return <>{renderSlot("conversation.session", { view: "chat" })}</>
}