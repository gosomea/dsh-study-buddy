/** SettingsView: Study Buddy settings stored in the workspace .study/settings.json. */
import { useEffect, useState } from "react"
import type { StudySettings } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { studyApi } from "../api.ts"
import { Button, Checkbox, Input } from "@deepseek-ai/dsh-client-ui-primitives/client"

const DEFAULTS: StudySettings = {
  defaultIncludeAll: false,
  readOnlyNodes: true,
  templateDir: ".study/templates",
  notesDir: ".study/notes",
}

export function SettingsView({ sessionId, shared }: { sessionId: string; shared: BuddyShared }) {
  const [settings, setSettings] = useState<StudySettings>(DEFAULTS)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    void studyApi.readSettings(sessionId).then(value => { if (live) setSettings(value.settings) }).catch(() => { /* keep defaults */ })
    return () => { live = false }
  }, [sessionId])

  const set = <K extends keyof StudySettings>(key: K, value: StudySettings[K]): void => setSettings(prev => ({ ...prev, [key]: value }))

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      const result = await studyApi.updateSettings(sessionId, settings)
      setSettings(result.settings)
      shared.toast.show("设置已保存", "success")
    } catch (error: unknown) {
      shared.toast.show(error instanceof Error ? error.message : String(error))
    } finally { setSaving(false) }
  }

  return (
    <div className="sb-settings">
      <div className="sb-field">
        <div className="sb-field-label">Study preset 提示词</div>
        <div className="sb-field-hint">学习模式的 system prompt，引导模型侧问与生成笔记。留空使用默认。</div>
        <textarea value={settings.presetPrompt ?? ""} onChange={e => set("presetPrompt", e.target.value)} rows={5} style={{ width: "100%", fontFamily: "var(--dsw-font-family)", fontSize: 13, padding: 8, borderRadius: "var(--dsw-radius-sm)", border: "1px solid var(--dsw-alias-border-l2)", background: "var(--dsw-alias-bg-layer-1)", color: "var(--dsw-alias-label-primary)" }} />
      </div>
      <Checkbox checked={settings.defaultIncludeAll} onChange={next => set("defaultIncludeAll", next)} label="默认包含全部节点（否则仅已收入节点）" />
      <Checkbox checked={settings.readOnlyNodes} onChange={next => set("readOnlyNodes", next)} label="侧问节点默认只读" />
      <div className="sb-field">
        <div className="sb-field-label">模板目录</div>
        <Input value={settings.templateDir} onChange={e => set("templateDir", e.target.value)} />
      </div>
      <div className="sb-field">
        <div className="sb-field-label">笔记输出目录</div>
        <Input value={settings.notesDir} onChange={e => set("notesDir", e.target.value)} />
      </div>
      <div className="sb-field-hint">设置保存在当前工作区的 .study/settings.json；Study preset 与笔记生成运行时读取。</div>
      <Button variant="primary" size="sm" disabled={saving} onClick={() => { void save() }} style={{ alignSelf: "flex-start" }}>{saving ? "保存中…" : "保存"}</Button>
    </div>
  )
}
