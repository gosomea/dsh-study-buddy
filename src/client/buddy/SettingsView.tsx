/** SettingsView: Study Buddy settings (preset prompt, template/note dirs, defaults). */
import { useEffect, useState } from "react"
import type { BuddyShared } from "./BuddyPage.tsx"

const LS_KEY = "study-buddy.settings"

interface Settings {
  includeAll: boolean
  readOnlyNodes: boolean
  templateDir: string
  notesDir: string
  presetPrompt: string
}

const DEFAULTS: Settings = {
  includeAll: false,
  readOnlyNodes: true,
  templateDir: ".study/templates",
  notesDir: ".study/notes",
  presetPrompt: "You are a study companion. Encourage side questions and call study_generate_note to export notes.",
}

function read(): Settings {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw !== null) return { ...DEFAULTS, ...JSON.parse(raw) as Partial<Settings> }
  } catch { /* ignore */ }
  return DEFAULTS
}

export function SettingsView({ shared }: { shared: BuddyShared }) {
  const [settings, setSettings] = useState<Settings>(read)
  useEffect(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(settings)) } catch { /* ignore */ }
  }, [settings])

  const set = <K extends keyof Settings>(key: K, value: Settings[K]): void => setSettings(prev => ({ ...prev, [key]: value }))

  return (
    <div className="sb-settings">
      <div className="sb-field">
        <div className="sb-field-label">Study preset 提示词</div>
        <div className="sb-field-hint">学习模式的 system prompt，引导模型侧问与生成笔记。</div>
        <textarea value={settings.presetPrompt} onChange={e => set("presetPrompt", e.target.value)} rows={5} style={{ width: "100%", fontFamily: "var(--dsw-font-family)", fontSize: 13, padding: 8, borderRadius: "var(--dsw-radius-sm)", border: "1px solid var(--dsw-alias-border-l2)", background: "var(--dsw-alias-bg-layer-1)", color: "var(--dsw-alias-label-primary)" }} />
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="checkbox" checked={settings.includeAll} onChange={e => set("includeAll", e.target.checked)} />
        默认包含全部节点（否则仅已收入节点）
      </label>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="checkbox" checked={settings.readOnlyNodes} onChange={e => set("readOnlyNodes", e.target.checked)} />
        侧问节点默认只读
      </label>
      <div className="sb-field">
        <div className="sb-field-label">模板目录</div>
        <input value={settings.templateDir} onChange={e => set("templateDir", e.target.value)} style={{ padding: 6, borderRadius: "var(--dsw-radius-sm)", border: "1px solid var(--dsw-alias-border-l2)", background: "var(--dsw-alias-bg-layer-1)", color: "var(--dsw-alias-label-primary)" }} />
      </div>
      <div className="sb-field">
        <div className="sb-field-label">笔记输出目录</div>
        <input value={settings.notesDir} onChange={e => set("notesDir", e.target.value)} style={{ padding: 6, borderRadius: "var(--dsw-radius-sm)", border: "1px solid var(--dsw-alias-border-l2)", background: "var(--dsw-alias-bg-layer-1)", color: "var(--dsw-alias-label-primary)" }} />
      </div>
      <div className="sb-field-hint">设置保存在本地（configForms/localStorage），Study preset 与笔记生成运行时读取。</div>
      <button className="sb-path-item" style={{ alignSelf: "flex-start" }} onClick={() => shared.toast.show("设置已保存", "success")}>保存</button>
    </div>
  )
}