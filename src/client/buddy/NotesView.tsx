/** NotesView: note versions, generation, preview, and export. */
import { useEffect, useState } from "react"
import { fileAddressFor } from "@deepseek-ai/dsh-util-workspace-path"
import type { StudyNoteVersionMeta } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { studyApi } from "../api.ts"
import { IconCopy, IconDownload, IconNote, IconRefresh } from "../icons.tsx"
import type { ISessions } from "@deepseek-ai/dsh-api-session-controller/client"

export function NotesView({ sessionId, shared }: { sessionId: string; shared: BuddyShared }) {
  const [versions, setVersions] = useState<StudyNoteVersionMeta[]>([])
  const [activeId, setActiveId] = useState<string | undefined>()
  const [markdown, setMarkdown] = useState("")
  const [includeAll, setIncludeAll] = useState(false)
  const [busy, setBusy] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()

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

  const generate = async (agent: boolean): Promise<void> => {
    setBusy(agent ? "agent" : "direct")
    try {
      const result = agent
        ? await studyApi.generateAgentNote(sessionId, { includeAll })
        : await studyApi.generateNote(sessionId, { includeAll })
      await reload()
      setActiveId(result.versionId)
      shared.toast.show("已生成笔记", "success")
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
      // sessionFileAddress names a file under a Session's workspace; notePath is absolute.
      const address = fileAddressFor(sessionId, undefined, file)
      shared.ctx.sidebarRight.openResourceIn(sessionId as never, address)
    } catch (reason: unknown) {
      shared.toast.show(reason instanceof Error ? reason.message : String(reason))
    }
  }

  return (
    <div className="sb-notes">
      <div className="sb-toolbar">
        <button className="sb-path-item" disabled={busy !== undefined} onClick={() => { void generate(false) }}>{busy === "direct" ? "正在生成…" : "生成笔记"}</button>
        <button className="sb-path-item" disabled={busy !== undefined} onClick={() => { if (window.confirm("用 agent 整理会消耗模型调用，继续？")) void generate(true) }}>用 agent 整理</button>
        <div className="sb-spacer" />
        <button className="sb-iconbtn" title="刷新" onClick={() => { void reload() }}><IconRefresh size={14} /></button>
      </div>
      <div className="sb-toolbar" style={{ borderTop: "none" }}>
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12 }}>
          <input type="checkbox" checked={includeAll} onChange={e => setIncludeAll(e.target.checked)} />
          包含全部节点（默认仅已收入）
        </label>
      </div>
      {error !== undefined && <div role="alert" style={{ padding: "4px 12px", color: "var(--dsw-alias-state-error-primary)", fontSize: 12 }}>{error}</div>}
      <div className="sb-notes-list">
        {versions.length === 0 && <div style={{ padding: 12, color: "var(--dsw-alias-label-tertiary)", fontSize: 12 }}>还没有笔记。点击“生成笔记”生成第一版。</div>}
        {versions.map(v => (
          <div key={v.id} className="sb-version" data-active={v.id === activeId} onClick={() => setActiveId(v.id)}>
            <IconNote size={14} />
            <span style={{ fontSize: 12 }}>{new Date(v.createdAt).toLocaleString()}</span>
            <span className="sb-tag">{v.mode}</span>
          </div>
        ))}
      </div>
      <div className="sb-notes-preview">
        {activeId === undefined
          ? <div style={{ color: "var(--dsw-alias-label-tertiary)" }}>选择一个版本预览。</div>
          : <>
              <div className="sb-toolbar" style={{ border: "none", padding: 0, marginBottom: 8 }}>
                <button className="sb-path-item" onClick={() => { void copy() }}><IconCopy size={12} /> 复制 Markdown</button>
                <button className="sb-path-item" onClick={download}><IconDownload size={12} /> 下载</button>
                <button className="sb-path-item" onClick={() => { void openInSidebar("md") }}><IconNote size={12} /> 打开 Markdown</button>
                <button className="sb-path-item" onClick={() => { void openInSidebar("html") }}><IconNote size={12} /> 打开 HTML</button>
              </div>
              <pre className="sb-md">{markdown}</pre>
            </>}
      </div>
    </div>
  )
}
