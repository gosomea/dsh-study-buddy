/** SettingsView: workspace settings (prompts, templates, directories) stored in .study/settings.json. */
import { useEffect, useRef, useState } from "react"
import type { StudySettings, StudyTemplateFile } from "../../contract/types.ts"
import type { BuddyShared } from "./BuddyPage.tsx"
import { studyApi } from "../api.ts"
import { Button, Checkbox, Input, Tooltip } from "@deepseek-ai/dsh-client-ui-primitives/client"

export const DEFAULT_PRESET_PROMPT = "You are a study companion. Help the user learn by answering clearly and encouraging follow-up side questions on anything they do not understand. When the user asks to organize, summarize, or export what they learned, call the study_generate_note tool to turn the whole session tree (the main conversation and every side-question branch) into a Markdown/HTML note in the workspace."
export const DEFAULT_ORGANIZE_PROMPT = "请通读这棵会话树里的所有问答（包括全部侧问追问），按主题重新组织成一份可复习的笔记。要求：\n- 保留关键结论、公式、数字与反例，不确定的内容标注“待核实”；\n- 用 [[turn:N]] 引用主线第 N 轮，用 [[card:ID]] 引用某个侧问节点；\n- 输出 Markdown 正文；完成后调用 study_generate_note 工具，把你的整理结果保存为笔记版本。"

const FALLBACK: StudySettings = { presetPrompt: DEFAULT_PRESET_PROMPT, organizePrompt: DEFAULT_ORGANIZE_PROMPT, templateDir: ".study/templates", notesDir: ".study/notes" }

export function SettingsView({ sessionId, shared }: { sessionId: string; shared: BuddyShared }) {
  const [settings, setSettings] = useState<StudySettings>(FALLBACK)
  const [templates, setTemplates] = useState<StudyTemplateFile[]>([])
  const [activeTemplate, setActiveTemplate] = useState<string | undefined>()
  const [templateDraft, setTemplateDraft] = useState("")
  const [savedAt, setSavedAt] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()
  const savedSettings = useRef<StudySettings>(FALLBACK)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    let live = true
    void studyApi.readSettings(sessionId).then(value => {
      if (!live) return
      setSettings(value.settings)
      savedSettings.current = value.settings
    }).catch(() => { /* keep defaults */ })
    return () => { live = false }
  }, [sessionId])

  const reloadTemplates = async (): Promise<void> => {
    try {
      const { files } = await studyApi.listTemplates(sessionId)
      setTemplates(files)
      const current = files.find(file => file.name === activeTemplate) ?? files[0]
      if (current !== undefined) { setActiveTemplate(current.name); setTemplateDraft(current.content) }
    } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }
  useEffect(() => { void reloadTemplates() }, [sessionId])

  // Auto-save prompts 600ms after the last edit.
  const persist = (next: StudySettings): void => {
    if (saveTimer.current !== undefined) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void studyApi.updateSettings(sessionId, next).then(value => {
        savedSettings.current = value.settings
        setSavedAt(new Date().toLocaleTimeString())
      }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
    }, 600)
  }
  const set = <K extends keyof StudySettings>(key: K, value: StudySettings[K]): void => {
    setSettings(prev => {
      const next = { ...prev, [key]: value }
      persist(next)
      return next
    })
  }

  const saveTemplate = async (): Promise<void> => {
    if (activeTemplate === undefined) return
    try {
      const { file } = await studyApi.saveTemplate(sessionId, activeTemplate, templateDraft)
      setTemplates(prev => prev.map(item => item.name === file.name ? file : item))
      shared.toast.show("模板已保存", "success")
    } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }
  const resetTemplate = async (): Promise<void> => {
    if (activeTemplate === undefined) return
    try {
      const { file } = await studyApi.resetTemplate(sessionId, activeTemplate)
      setTemplates(prev => prev.map(item => item.name === file.name ? file : item))
      setTemplateDraft(file.content)
      shared.toast.show("已恢复内置模板", "success")
    } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }

  const selectTemplate = (name: string): void => {
    const file = templates.find(item => item.name === name)
    if (file === undefined) return
    setActiveTemplate(name)
    setTemplateDraft(file.content)
  }

  const active = templates.find(item => item.name === activeTemplate)

  return (
    <div className="sb-settings">
      <section className="sb-section">
        <h3 className="sb-section-title">学习模式（Study preset）</h3>
        <div className="sb-field">
          <div className="sb-field-head">
            <span className="sb-field-label">预设提示词</span>
            <Button size="sm" variant="ghost" onClick={() => set("presetPrompt", DEFAULT_PRESET_PROMPT)}>恢复默认</Button>
          </div>
          <textarea className="sb-textarea" value={settings.presetPrompt ?? ""} onChange={e => set("presetPrompt", e.target.value)} rows={5} />
          <div className="sb-field-hint">学习会话的 system prompt；留空保存后仍显示默认内容。</div>
        </div>
      </section>

      <section className="sb-section">
        <h3 className="sb-section-title">AI 整理笔记</h3>
        <div className="sb-field">
          <div className="sb-field-head">
            <span className="sb-field-label">整理提示词</span>
            <Button size="sm" variant="ghost" onClick={() => set("organizePrompt", DEFAULT_ORGANIZE_PROMPT)}>恢复默认</Button>
          </div>
          <textarea className="sb-textarea" value={settings.organizePrompt ?? ""} onChange={e => set("organizePrompt", e.target.value)} rows={5} />
          <div className="sb-field-hint">点击“用 AI 整理”时会新建一个 Study 侧问并预填这段提示词，你可以在发送前修改。</div>
        </div>
      </section>

      <section className="sb-section">
        <h3 className="sb-section-title">笔记模板</h3>
        <div className="sb-field-hint">模板位于工作区 {settings.templateDir}，修改后下次生成生效。</div>
        <div className="sb-template">
          <div className="sb-template-list" role="listbox" aria-label="模板文件">
            {templates.map(file => (
              <button key={file.name} type="button" role="option" aria-selected={file.name === activeTemplate} className="sb-template-row" data-active={file.name === activeTemplate} onClick={() => selectTemplate(file.name)}>
                <span className="sb-template-name">{file.name}</span>
                <span className="sb-template-purpose">{file.purpose}</span>
              </button>
            ))}
          </div>
          <div className="sb-template-editor">
            {active === undefined ? <div className="sb-field-hint">选择一个模板文件查看与编辑。</div> : <>
              <div className="sb-field-head">
                <span className="sb-field-label">{active.name}{active.builtin ? "（内置，尚未写入工作区）" : ""}</span>
                <div className="sb-spacer" />
                <Tooltip label="恢复内置模板" side="bottom"><Button size="sm" variant="ghost" onClick={() => { void resetTemplate() }}>重置</Button></Tooltip>
                <Button size="sm" variant="primary" onClick={() => { void saveTemplate() }}>保存模板</Button>
              </div>
              <textarea className="sb-textarea sb-template-textarea" value={templateDraft} onChange={e => setTemplateDraft(e.target.value)} spellCheck={false} />
            </>}
          </div>
        </div>
      </section>

      <section className="sb-section">
        <h3 className="sb-section-title">目录</h3>
        <div className="sb-field">
          <span className="sb-field-label">模板目录</span>
          <Input value={settings.templateDir} onChange={e => set("templateDir", e.target.value)} />
        </div>
        <div className="sb-field">
          <span className="sb-field-label">笔记输出目录</span>
          <Input value={settings.notesDir} onChange={e => set("notesDir", e.target.value)} />
        </div>
      </section>

      {error !== undefined && <div role="alert" className="sb-error">{error}</div>}
      <div className="sb-field-hint">设置保存在当前工作区的 .study/settings.json，修改后自动保存{savedAt === undefined ? "" : `（${savedAt}）`}。</div>
    </div>
  )
}