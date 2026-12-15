# 05 · 笔记生成（无 agent 默认 + agent 可选）

## 1. 两层结构

```text
主线会话 + 侧问线程（按锚点、收入筛选）
        │ Host 抽取
        ▼
   StudyCorpus（中间格式）
        ├── 无 agent：模板渲染器 ──▶ note.md / note.html（默认，秒出）
        └── agent：prompt 模板 ─▶ 讲稿源文本（带锚点）─▶ 模板渲染器 ─▶ note.md / note.html
```

两条路径共用 StudyCorpus 与版本目录；每次生成写一个版本，不覆盖旧版本；无 agent 路径不依赖模型网络；agent 失败不影响直接路径。

## 2. StudyCorpus

```ts
export interface StudyCorpus {
  format: 'study-buddy-corpus/1'
  project?: { id?: string; name?: string; description?: string }
  topic: string                       // 会话标题或项目名
  generatedAt: string
  main: {
    sessionId: SessionId
    title: string
    turns: StudyTurn[]
  }
  cards: StudyCardCorpus[]            // 只包含 included 的卡片（或全部并带 included 标记）
  stats: { turnCount: number; cardCount: number; questionCount: number; charCount: number }
}

export interface StudyTurn {
  turn: number                        // 主线轮次编号
  seq: number                         // turn/start 的 seq 或锚点 seq
  question: string                    // 人类提问（纯文本，合并文本块）
  answer: string                      // 该轮最终文本回答（Markdown，保留）
  concepts?: string[]                 // 可选：轻量提取
  anchor: { seq: number; kind: 'turn' }
}

export interface StudyCardCorpus {
  id: string
  anchor: StudyAnchor
  title: string
  contextMode: StudyCard['contextMode']
  included: boolean
  tags?: string[]
  qa: { question: string; answer: string }[]   // 线程内按时间顺序
  status: StudyCardStatus
}
```

抽取规则：

- 人类消息：`user/message` 且 `source.kind === 'user'`（或当前版本区分人类/注入的字段）；纯文本合并；忽略 system-reminder 等注入。
- 最终回答：一轮里最后一个 `assistant/message` 的文本块，且不带工具调用（“最后文本回答”）；思考/推理块不要。
- 压缩/分页：用 `sessionQuery.observeSession` 读取完整逻辑事件，不依赖 Client 已加载窗口；如果遇到正在运行的一轮，取已提交内容并标记 `incomplete: true`。
- 体积：不塞工具日志。样例会话 2.58 MB → 约 20 KB 学习内容；超过配置的上限（默认 512 KB）时截断最旧轮次并提示。

## 3. 无 agent 路径（默认）

### 3.1 渲染器

- 模板引擎：Handlebars（无逻辑或极简逻辑、快、易于用户修改）。模板语法错误给出文件名+行列；模板变量文档随模板目录提供。
- 实现为 Host 纯函数 `renderDirect(corpus, templates): { md, html }`；HTML 模板可内嵌 `corpus` JSON（可选），用于导出文件中的交互（卡片点击跳转、折叠、搜索），但不依赖模板内嵌逻辑跑模型。
- 输出 `note.md`：默认按主线轮次顺序，每轮“问题 → 回答”，卡片作为“追问”小节附在对应轮次后，或统一附在文末索引（见下方“组织方式”）。
- 输出 `note.html`：单文件；内嵌 CSS 与少量 JS（若选择），亮/暗主题变量；目录导航、搜索、卡片折叠、点击锚点跳转；打印样式。无外部请求。

### 3.2 默认模板行为

- `direct.md.hbs` 遍历 `main.turns`：标题（项目名/专题）、每轮 `### 第 N 轮 · 问题`、回答正文；每轮下遍历 `cards` 中锚定该轮的卡片：`#### 追问：标题`，问答对；若有引用句以 blockquote 显示。
- `direct.html.hbs` 生成“主线时间线 + 卡片”或“笔记式”两种布局之一（默认笔记式：可读优先，锚定关系以链接与侧注出现）；也可选择“地图式”（左右两栏 + 连线），这正好复用导出页面交互。
- 卡片“收入”关闭：不进入笔记；草稿卡片不进入。
- 用户可在模板里按 `anchor.kind` 与 `included` 过滤。

### 3.3 版本元数据

`meta.json` 记录 `mode: 'direct'`、模板集与模板内容哈希、`corpusHash`、来源会话与卡片列表、时间；同一 corpus + 模板哈希重复生成时提示“内容未变化”，但仍生成新版本或允许复用。

## 4. agent 路径（可选）

### 4.1 触发与执行

- 触发：笔记页签“用 agent 整理成讲义”，或命令 `/study note --agent`；只处理当前项目的 StudyCorpus。
- 执行方式：用插件自带的“笔记生成预设”（preset）创建一个独立会话，把 `prompt.md` 模板渲染后作为任务文本，加上对 corpus 的引用（可放在工作区临时文件 `.study/notes/<id>/corpus.json` 并用文件引用或工具读取），让 agent 输出 `source.md`（讲义源文本）到版本目录。
  - 更轻的实现：Host 直接用 `ctx.llm` 发一次辅助请求（不进会话列表），但需要自行记录请求日志与失败恢复，且 prompt 预设（agent preset）不参与；为保持“走预设”的要求，v0.1 采用独立会话 + 预设。
  - 预设：bundle patch 中通过 `@deepseek-ai/dsh-agent-preset` 声明一个 `study-note` 预设，挂载 persona、可选的系统提示、文件工具；在设置页或插件文档中说明。
- 输出约束：`source.md` 只用 Markdown；引用锚点用 `[[turn:N]]`、`[[card:ID]]`；不输出 HTML 骨架、不包含整段工具调用；章节重组可自由。
- 完成后 Host 校验锚点：未知 `turn`/`card` 标记原样保留并警告；源文本存入版本目录后调用 `note.md.hbs` / `note.html.hbs` 渲染（锚点占位替换成链接/数据属性）。

### 4.2 “走预设、也有模板、用户可以自己修改”

| 可修改项 | 位置 | 生效方式 |
| --- | --- | --- |
| 笔记结构/风格提示词 | `.study/templates/prompt.md` | 下次 agent 生成时读取 |
| 讲稿样式 | `note.md.hbs` / `note.html.hbs` | 改后重新渲染，无需重跑 agent |
| 直接路径模板 | `direct.*.hbs` | 改后立即重渲染 |
| 使用哪个预设/模型 | 插件 Config / 表单 | 下次生成生效 |
| 是否收全部卡片 | 笔记页签勾选 | 生成前选择 |

- 首次使用把内置模板复制到 `.study/templates/`（若不存在）；之后只读内置默认，不自动覆盖用户修改。
- 模板变量文档 `.study/templates/README.md` 由插件生成。

## 5. 导出与存放

- 由 Host 写入版本目录后，Client 提供“复制 Markdown”“下载 HTML”“在访达打开”。下载通过 fetch 读取文件或直接返回内容（限制大小）。
- 可选：把生成的 `note.md` 同步/复制到项目归属目录下的 `笔记/<专题>-<date>.md`（需用户勾选“同时导出到归属目录”），默认先放 `.study/notes/`。
- 不在 HTML 中嵌入会话原文以外的个人信息（工具调用、系统提示、环境路径都不进笔记）。
- 笔记文件的开头可写生成元数据（模式、日期、模板、锚点索引），但保持可读正文优先。

## 6. 测试

- 纯函数单测：语料抽取（从合成事件）、直接模板渲染（Markdown 与 HTML 快照）、锚点替换、转义、模板错误定位。
- 快照测试：用一个脱敏的小会话（8 轮问答 + 3 张卡片）验证 MD/HTML 结果稳定。
- agent 路径：mock LLM 输出源文本，验证锚点校验与渲染；真实模型测试只在手动验证中运行。
