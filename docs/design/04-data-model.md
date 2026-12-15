# 04 · 数据模型与持久化

## 1. 原则

- **会话内容是 Session 日志的事实**：主线的问答、侧问线程的问答、锚点里的 seq 都来自 DSH 会话。
- **插件只存自己的索引**：项目、地图（锚点、卡片到线程的映射、收入/标签/标题）、笔记版本元数据、模板。它们写在当前工作区的 `.study/` 下，不写 Session 事件类型。
- 所有 id 用不透明字符串（`crypto.randomUUID()` 或带前缀）；路径存相对工作区根的 POSIX 路径，不存绝对路径（工作区移动后可恢复）。
- 写入是“临时文件 + rename”原子写；解析失败时保留文件并报告，不静默重置。

## 2. 文件布局（工作区）

```text
<workspace>/
├─ .study/                         插件数据（可提交到 git，也可忽略）
│  ├─ projects.json                学习项目列表
│  ├─ maps/
│  │  └─ <mainSessionId>.json      一个主会话的学习地图（锚点、卡片）
│  ├─ templates/                   用户可编辑的模板
│  │  ├─ direct.md.hbs
│  │  ├─ direct.html.hbs
│  │  ├─ note.md.hbs
│  │  ├─ note.html.hbs
│  │  └─ prompt.md                 agent 讲义化的提示词模板
│  └─ notes/
│     └─ <projectId>/<versionId>/  每次生成一份
│        ├─ corpus.json            StudyCorpus 快照
│        ├─ meta.json              模式/模板版本/预设/模型/时间/来源
│        ├─ source.md              agent 路径的讲稿源文本（若有）
│        ├─ note.md
│        └─ note.html
└─ <用户选择的归属/来源目录>         只读引用，不写插件数据
```

注意：项目节点“挂在目录下”只是 `projects.json` 里的归属关系，不在磁盘创建同名文件夹，除非用户选择“导出到该目录”。

## 3. 类型草案

```ts
export interface StudyProject {
  id: string                          // "proj_" + uuid
  name: string
  description?: string
  ownerDir: string                    // 相对工作区；项目节点显示在此目录下
  sourceDirs: string[]                // 只读引用，可多个
  mainSessionId?: SessionId          // 绑定一个学习主会话（可先空，后绑定）
  templateSet?: string                // 模板目录名，默认 "default"；或在工作区 .study/templates 自定义
  createdAt: string
  updatedAt: string
  archived?: boolean
}

export interface StudyMap {
  version: 1
  mainSessionId: SessionId
  projectId?: string
  cards: StudyCard[]
  updatedAt: string
}

export type StudyCardStatus = 'draft' | 'running' | 'done' | 'failed' | 'stopped'

export interface StudyAnchor {
  kind: 'turn' | 'quote' | 'card-message'
  turn: number                        // 主线轮次（kind=card-message 时为父卡片主线锚点）
  seq: number                         // 锚定事件 seq（主线或父线程）
  quote?: string                      // 选中文本或引用句（仅展示）
  parentCardId?: string               // kind=card-message 时：父卡片
  parentMessageSeq?: number
}

export interface StudyCard {
  id: string                          // "card_" + uuid
  anchor: StudyAnchor
  contextMode: 'fork' | 'summary' | 'reference'
  threadSessionId?: SessionId         // 侧问线程（draft 时为空）
  title?: string                      // 默认取首问
  tags?: string[]
  included: boolean                   // 是否进入笔记（默认 true）
  status: StudyCardStatus
  error?: string
  parentCardId?: string
  createdAt: string
  updatedAt: string
}

export interface NoteVersionMeta {
  id: string                          // "note_" + 时间戳
  projectId?: string
  mainSessionId: SessionId
  mode: 'direct' | 'agent'
  templateSet: string
  templateVersion?: string            // 模板内容的哈希，方便识别变化
  preset?: string                     // agent 路径
  model?: { provider: string; model: string }
  createdAt: string
  includedCards: string[]             // 收入笔记的卡片 id
  corpusHash: string
  status: 'done' | 'failed'
  error?: string
}
```

### 3.1 为什么锚点存 `turn + seq`

- `seq` 是事件日志中的唯一位置，重载、压缩、分页后仍可用于定位与校验。
- `turn` 便于界面显示（“T4”）与用 `turnOutline` 取摘要；若压缩/重建导致 seq 失效，可以退化为“第 N 轮”的提示。
- `quote` 不是定位依据：文本重排、markdown 重新渲染后只作为展示与搜索提示。

## 4. StudyCorpus（详见 05）

只包含学习内容的中间结构：主线的 `turns[]` 与 `cards[]`。不包含工具调用、推理块、系统注入。读取方式：

- 主线：`sessionQuery.observeSession` 读取事件；用 `turnOutline` 获得每轮 `turn/start` 的 seq 与 prompt 预览，再按 `user/message`（source kind 为人类）与 `assistant/message`（最终文本、非工具调用）提取正文；只取每轮最后的文本回答作为“最终回答”（多段时保留段落）。
- 侧问：侧问线程里拿用户消息与最终助手回答，按时间顺序组织为 `qa[]` 对。
- 卡片“问题标题/摘要”可以来自 corpus 的第一次问答；展开时读取完整线程。

## 5. 侧问线程与卡片的关系

| 模式 | 线程创建 | 优点 | 缺点 |
| --- | --- | --- | --- |
| fork（默认） | `sessionController.fork({sessionId, atSeq: anchorSeqLastEventOfTurn})` 后跟一条用户消息 | 完整历史，回答质量最好；锚点自然落在轮末 | 复制前缀（JSONL 后端会复制整段历史；SQLite 后端共享段）；首轮输入 token 大 |
| summary（可选） | `sessionController.create({cwd})`，首条消息为上下文包 + 侧问 | 体积小、首轮 token 小 | 依赖摘要质量；需要额外构造目录/术语约定 |
| reference（子卡片默认） | 新建普通独立会话，带父线程相关消息 + 子问题 | 绕开 DSH 对 side 会话不可再 fork 的限制；不重复整条主线 | 不继承完整主线；只继承父线程相关片段 |

- fork 的 `atSeq` 取值：锚定轮次的最后一个事件 seq（`turn/end`），保证该轮完整回答进入上下文，又不含后续轮次。若锚定的是“某句引用”，仍取该轮 `turn/end`；引用句放在线程首条消息里。
- fork 后 DSH 会给子会话打 `isSeeded` 标记并继承标题序号；子会话的 `origin` 默认为普通（无 `origin`）即可在工作区列表可见；若要“侧问不进左侧会话列表”，需要使用 `origin:'side'`（参考 sidechat）。**待定：普通 fork 还是 side fork**——建议默认普通 fork + 在项目/会话列表中标记“侧问线程”，因为 side 会话不能再侧问（见 G4）。也可同时支持：首层侧问用 side，子卡片用 reference。
- 创建后由 Host 向线程会话发首条 prompt（`sessionController.prompt` 或 agent.followup）。Client 只发起请求与显示状态，不直接调会话 API 写消息。

## 6. 并发、恢复与一致性

- 一个主会话一个 `maps/<mainSessionId>.json`；修改用串行写队列，原子 rename；写前读并校验版本，冲突时重读合并（卡片新增按 id 去重）。
- 线程状态：不把“生成中”落盘为持久状态依赖；以 DSH 会话列表/事件为准，Host 在查询时校正（线程无响应/不存在 → 卡片标 `failed` 或 `missing`）。
- 删除卡片：只删地图记录；询问是否一并归档/删除线程（默认不删，用户可在“更多”里归档）。删除项目：默认保留会话与笔记文件，只解除绑定，并显示影响说明。
- 插件卸载/重装：`.study/` 文件保留；会话仍在 DSH 存储；地图从文件恢复。旧地图中不存在的线程按“missing”显示。

## 7. 恢复路径与校验

- `.study/projects.json` 解析失败：备份为 `projects.json.corrupt-<时间>`，显示错误与“新建/恢复”，不覆盖。
- 地图版本升级：`version` 字段迁移；未知高版本只读并提示升级插件。
- 笔记版本目录不删除（除非用户明确删除），方便对比与回滚。
