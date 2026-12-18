# 05 · 笔记生成（无 agent 默认 + agent 可选 + preset 工具）

## 1. 三条触发路径，共用一套渲染

```text
根会话 + 各节点会话（按树前序遍历、收入筛选）
        │ Host 抽取（ownEvents 切掉每个节点的 fork 继承前缀）
        ▼
   StudyCorpus（中间格式）
        ├── 无 agent：模板渲染器 ──▶ note.md / note.html（默认，秒出）
        └── agent：prompt 模板 ─▶ 默认模型一次性调用 ─▶ 带锚点讲稿源文本 ─▶ 模板渲染器 ─▶ note.md / note.html

触发：
  ① 右栏“笔记”页签：生成笔记 / 用 agent 整理成讲义
  ② study preset 主对话：模型调用 study_generate_note 工具
  ③ （API）直接调用 StudyService
```

三条路径共用 StudyCorpus 与版本目录；每次生成写一个版本，不覆盖旧版本；无 agent 路径不依赖模型网络；agent 失败不影响直接路径。

## 2. StudyCorpus

```ts
export interface StudyCorpus {
  format: 'study-buddy-corpus/1'
  topic: string                       // 根会话标题
  generatedAt: string
  main: { sessionId: SessionId; title: string; turns: StudyTurn[] }
  cards: StudyCardCorpus[]            // 命名沿用；内容=按树前序遍历的节点
  stats: { turnCount: number; cardCount: number; questionCount: number; charCount: number }
}
```

抽取规则：

- 人类消息：`user/message` 且 `source.kind==='user'`；纯文本合并；忽略注入。
- 最终回答：一轮里最后一个 `assistant/message` 的文本块，不带工具调用；思考/推理块不要。
- **继承前缀**：每个 fork 节点用 `ownEvents` 切掉 `session/end-seed{inherited:true}` 之前的事件，只取自己问答。
- **组织顺序**：根固定收入；其余节点按**树前序遍历**（父先子后、兄弟按创建序），只纳入 included 且非 draft（除非“全部节点”）。
- 层级（D24）：每个 card 带 `parentNodeId`（最近的在语料中的祖先）与 `parentTitle`；`depth` 为距根深度。
- 体积（D24）：不塞工具日志；默认上限 512 KB（按不含 `truncated`/`warnings` 的语料 JSON 字符数计），超限依次丢弃最早主线轮次（至少保 1 轮）、从树序末尾丢弃追问（连同子树）、最长文本减半（下限 200 字符）；`corpus.truncated` 记录数量，`corpus.warnings` 给出中文提示并随生成结果/工具/版本 meta 暴露。

## 3. 无 agent 路径（默认）

- 模板引擎 Handlebars；语法错误给文件名+行列。
- Host 纯函数 `renderDirect(corpus, templates): { md, html }`。
- `note.md`（D24）：主线轮次顺序，每轮“问题→回答”，顶层追问按 `anchor.turn` 附在对应轮后；嵌套追问按 `parentNodeId` 递归挂在父追问下；对应不到主线轮次的顶层追问归入“其他追问”。
- `note.html`（D24）：单文件、内联 CSS、亮/暗变量、打印样式、无外部请求；正文 Markdown 经 `src/core/markdown.ts`（marked GFM）完整渲染，原始 HTML 转义、不安全链接只留文字。
- 收入关闭或 draft 节点不进入。

## 4. agent 路径（可选）

- Host 用 `ctx.get('llm')` + `ctx.get('agentDefaultModel')` 对默认模型发**一次性辅助调用**（`src/host/agent.ts`），不进会话列表。
- 渲染 `prompt.md` + corpus JSON 作为输入。
- 输出 `source.md` 只用 Markdown；锚点 `[[turn:N]]`、`[[card:ID]]`；不含 HTML 骨架/工具调用。
- 校验锚点：未知原样保留并警告；源文本存版本目录后经 `note.md.hbs`/`note.html.hbs` 渲染（D24：HTML 走完整 Markdown 渲染器，不再只支持标题/粗体/行内代码）。

## 5. preset 工具路径（study preset 对话内）

- 工具 `study_generate_note`：`{ mode?:'direct'|'agent', includeAll?:boolean }` → `{ versionId, notePath, htmlPath, stats }`。
- `execute` 复用 `StudyService` 的 corpus 构建与渲染，不另起一套。
- 模型在 study preset 对话里被引导“学完可调用本工具生成笔记/HTML”，工具读取当前会话树的每个节点。
- 工具的引导写进 description/参数描述（DSH 约定）。

## 6. 可修改项（设置分区 / 模板目录）

| 可修改项 | 位置 | 生效方式 |
| --- | --- | --- |
| preset system prompt | 设置分区 / `.study/templates/study-preset.md` | 下次组装 system prompt 时 |
| 笔记结构/风格提示词 | 设置分区 / `.study/templates/prompt.md` | 下次 agent 生成时 |
| 讲稿样式 | `note.md.hbs`/`note.html.hbs` | 改后重渲染，无需重跑 agent |
| 直接路径模板 | `direct.*.hbs` | 改后立即重渲染 |
| 默认范围/上下文模式/只读/输出目录 | 设置分区 | 下次生成/创建节点时 |

- 首次使用把内置模板复制到 `.study/templates/`；之后不自动覆盖用户修改。

## 7. 导出与存放

- Host 写版本目录后，右栏提供“复制 Markdown”“下载 HTML”“在文件管理器打开”“打开模板目录”。
- **预览/下载走原生文件预览**（`ui-sidebar-files`/`documentpreview`）打开生成文件。
- HTML 不嵌入会话原文以外的个人信息。

## 8. 测试

- 纯函数单测：语料抽取（含继承前缀切除）、直接模板渲染快照、锚点替换、转义、模板错误定位。
- 快照：脱敏小会话验证 MD/HTML 稳定。
- 工具：mock service/llm 验证 execute 复用与返回；真实模型只在手动验证运行。
