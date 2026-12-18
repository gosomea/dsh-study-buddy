/** NotesView: note versions, AI organize → Study side-question, preview, and export. */
import { useEffect, useState } from "react"
import { fileAddressFor } from "@deepseek-ai/dsh-util-workspace-path"
import type { StudyNoteVersionMeta } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { studyApi } from "../api.ts"
import { IconCopy, IconDownload, IconNote, IconRefresh } from "../icons.tsx"
import { Button, Checkbox, MarkdownText, Tag } from "@deepseek-ai/dsh-client-ui-primitives/client"

const MD_LABELS = { code: { copyLabel: "复制", copiedLabel: "已复制" }, footnotes: "脚注" }

export function NotesView({ sessionId, shared }: { sessionId: string; shared: BuddyShared }) {
  const [versions, setVersions] = useState<StudyNoteVersionMeta[]>([])
  const [activeId, setActiveId] = useState<string | undefined>()
  const [markdown, setMarkdown] = useState("")
  const [includeAll, setIncludeAll] = useState(false)
  const [busy, setBusy] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [warnings, setWarnings] = useState<string[]>([])

  const reload = async (): Promise<void> => {
    try {
      const { versions: list } = await studyApi.listNotes(sessionId)
      setVersions(list)
      setError(undefined)
    } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }

  useEffect(() => { void reload() }, [sessionId])

  useEffect(() => {
    if (activeId === undefined) { setMarkdown(""); return }
    void studyApi.readNote(sessionId, activeId).then(note => setMarkdown(note.markdown)).catch(() => setMarkdown(""))
  }, [sessionId, activeId])

  const generate = async (): Promise<void> => {
    setBusy("direct")
    try {
      const result = await studyApi.generateNote(sessionId, { includeAll })
      await reload()
      setActiveId(result.versionId)
      setWarnings(result.warnings ?? [])
      shared.toast.show("已生成笔记", "success")
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally { setBusy(undefined) }
  }

  /** “用 AI 整理”: create a Study-preset side question at the latest turn with the organize prompt pre-filled. */
  const organize = async (): Promise<void> => {
    setBusy("organize")
    try {
      const { node } = await studyApi.organizeNode(sessionId)
      shared.sideAskTarget.set(node.id, undefined)
      shared.revision.bump()
      shared.requestDraftPrompt.set({ nodeId: node.id, prompt: (await studyApi.readSettings(sessionId)).settings.organizePrompt ?? "" })
      shared.ctx.sidebarRight.openTabIn(sessionId as never, "study-buddy")
      shared.toast.show("已新建 Study 侧问，确认提示词后发送", "success")
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally { setBusy(undefined) }
  }

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(markdown)
    shared.toast.show("已复制 Markdown", "success")
  }
  const download = (): void => {
    const blob = new Blob([markdown], { type: "text/markdown" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `study-note-${activeId ?? "note"}.md`
    a.click()
    URL.revokeObjectURL(url)
  }
  const openInSidebar = async (which: "md" | "html"): Promise<void> => {
    if (activeId === undefined) return
    try {
      const note = await studyApi.readNote(sessionId, activeId)
      const file = which === "md" ? note.notePath : note.htmlPath
      const address = fileAddressFor(sessionId, undefined, file)
      shared.ctx.sidebarRight.openResourceIn(sessionId as never, address)
    } catch (reason: unknown) {
      shared.toast.show(reason instanceof Error ? reason.message : String(reason))
    }
  }

  return (
    <div className="sb-notes">
      <div className="sb-toolbar">
        <Button size="sm" variant="primary" disabled={busy !== undefined} onClick={() => { void generate() }}>{busy === "direct" ? "正在生成…" : "生成笔记"}</Button>
        <Button size="sm" variant="outline" disabled={busy !== undefined} onClick={() => { void organize() }}>{busy === "organize" ? "正在新建…" : "用 AI 整理"}</Button>
        <div className="sb-spacer" />
        <Button size="sm" variant="ghost" icon={<IconRefresh size={14} />} onClick={() => { void reload() }} aria-label="刷新" title="刷新" />
      </div>
      <div className="sb-toolbar sb-toolbar-flat">
        <Checkbox checked={includeAll} onChange={setIncludeAll} label="包含未收入的节点" />
      </div>
      {error !== undefined && <div role="alert" className="sb-error">{error}</div>}
      {warnings.length > 0 && <div role="status" className="sb-warning">{warnings.join(" ")}</div>}
      <div className="sb-notes-body">
        <div className="sb-notes-list" role="listbox" aria-label="笔记版本">
          {versions.length === 0 && <div className="sb-placeholder">还没有笔记。点击“生成笔记”或“用 AI 整理”。</div>}
          {versions.map(v => (
            <button key={v.id} type="button" role="option" aria-selected={v.id === activeId} className="sb-version" data-active={v.id === activeId} onClick={() => setActiveId(v.id)}>
              <IconNote size={14} />
              <span className="sb-version-time">{new Date(v.createdAt).toLocaleString()}</span>
              <Tag tone="outline">{v.mode}</Tag>
            </button>
          ))}
        </div>
        <div className="sb-notes-preview">
          {activeId === undefined
            ? <div className="sb-placeholder">选择一个版本预览。</div>
            : <>
                <div className="sb-notes-preview-bar">
                  <Button size="sm" variant="ghost" icon={<IconCopy size={12} />} onClick={() => { void copy() }}>复制</Button>
                  <Button size="sm" variant="ghost" icon={<IconDownload size={12} />} onClick={download}>下载</Button>
                  <Button size="sm" variant="ghost" icon={<IconNote size={12} />} onClick={() => { void openInSidebar("md") }}>打开 Markdown</Button>
                  <Button size="sm" variant="ghost" icon={<IconNote size={12} />} onClick={() => { void openInSidebar("html") }}>打开 HTML</Button>
                </div>
                <div className="sb-markdown">
                  <MarkdownText text={markdown} labels={MD_LABELS} variant="body" />
                </div>
              </>}
        </div>
      </div>
    </div>
  )
}
