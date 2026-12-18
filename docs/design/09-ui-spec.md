# 09 · 组件级 UI 规格（右侧栏统一 Buddy 功能页）

> 最终形态（D19）：**主会话留在中间原生对话；Study Buddy 是右侧栏的一个功能入口（guide 目录胶囊），点进去是统一功能页，内部含 侧问对话 / 会话树 / 笔记 / 设置 四个子视图**。不建主面板、不建专属会话 tab、不换左侧栏。交互见 [02-ux.md](02-ux.md)，决定见 [decisions.md](decisions.md)。目标 DSH `0.3.0-rc.2`。
> 状态：**设计定稿，待用户确认后冻结**。所有 DSH API 用法实现前按目标版本重核；嵌套 fork 路线 A 与 preset/工具需先 spike（§11）。

## 0. 术语

| 术语 | 含义 |
| --- | --- |
| 主会话 / 根 | 中间原生 main 对话里的普通 session，一个学习单元 |
| 节点 | 一次侧问，对应一条 `origin:'side'` 的真实 DSH 会话 |
| 当前节点 | Buddy 功能页“侧问对话”子视图展示的节点 |
| Buddy 功能页 | 右侧栏 `study-buddy` 页签的内容，含四个子视图 |
| 锚点 | 子节点在父会话的分叉位置 `{ kind:'turn'|'quote', turn, seq, quote? }` |
| 来源条 | 侧问对话顶部：Fork 自第 N 轮 / 落后 M 轮 / 父会话最新 |
| 路径条 | 侧问对话顶部：根›…›当前的层级导航 |

非目标：独立主面板、专属会话 tab、自定义左侧栏、项目实体、跨面板连线、拖拽改父。

## 1. 布局（全原生容器）

```text
原生 AppFrame
├─ 左侧栏（原生 sidebar.workspaces，不替换）
├─ 中间 main（原生对话，主会话=普通 session）
│   └─ 原生 Chat 内注入：回答操作行“侧问”、选文浮条“引用并侧问”
└─ 右侧栏（原生 rightbar / dockkit）
    └─ study-buddy 页签（guide 目录胶囊入口）
        └─ BuddyPage
            ├─ BuddyTabs: [侧问对话][会话树][笔记][设置]（SegmentedTabs）
            ├─ (侧问对话) ChatView: SourceBar + PathBar（固定两行）+ EmbeddedChat
            ├─ (会话树)   TreeView: 工具栏 + TreeCanvas
            ├─ (笔记)     NotesView: 版本/生成/导出
            └─ (设置)     SettingsView: preset prompt/模板/范围/只读/目录
```

- 右栏页签用原生 dockkit；宽度/折叠/浮动用原生行为。
- 窄屏用原生右侧栏抽屉；树点节点切到侧问对话子视图。
- 主题只用 `--dsw-alias-*` token。

## 2. 注册清单（DSH 扩展点）

| 能力 | 扩展点 | 说明 |
| --- | --- | --- |
| 侧问入口（回答） | `conversation.chat.assistant-actions` | owner `{messageId}`；仅最终回答、非生成中 |
| 侧问入口（选文） | `conversation.chat.selection-actions` | owner `{readText,clearSelection,dismiss}` |
| Buddy 页签类型 | `sidebarRightTabs.register({ id:'study-buddy', kind:'study-buddy', keepMounted:true, guide:[{id:'study-buddy',title,icon,order}] })` | guide 目录出现入口胶囊（已核实 `guide[]` 机制） |
| Buddy 页签内容 | `slots.register({ name:'sidebar.right.pane.tab', key:'study-buddy', children:{...子槽} }, BuddyPage)` | session scope，随主会话切换 |
| Buddy 页签标题 | `slots.register({ name:'sidebar.right.pane.tab.title', key:'study-buddy' })` | 动态标题（可带运行态） |
| 打开 Buddy 页签 | `ctx.sidebarRight.openTabIn(sessionId,'study-buddy')` | 侧问动作时调用 |
| 专用 preset | `@deepseek-ai/dsh-agent-preset` 的 `PresetDefinition`（`ctx.agentPresets.register`） | id `study`；挂 system prompt 分区 + 笔记工具 |
| 笔记工具 | `ctx.tools.register(defineTool({...}))` | `study_generate_note`；preset 内可用 |
| system prompt | `ctx.systemPrompt.section({name:'study-buddy',order,text})` | 学习导向指令；文本由设置模板渲染 |
| 设置持久化 | `configForms` | 设置子视图读写 |
| 主会话行标记（可选） | `sidebar.session.row.trailing` | “有侧问树”图标 |

## 3. 组件清单与职责

| 组件 | 文件 | 职责 |
| --- | --- | --- |
| `SideAskAction` | `client/ask/SideAskAction.tsx` | assistant-actions 入口，解析锚点、调创建 |
| `SelectionAskAction` | `client/ask/SelectionAskAction.tsx` | selection-actions 入口，取 quote |
| `BuddyPage` | `client/buddy/BuddyPage.tsx` | 功能页根；子视图切换 + 当前节点状态 |
| `BuddyTabs` | `client/buddy/BuddyTabs.tsx` | 四个子视图的 SegmentedTabs |
| `ChatView` | `client/buddy/ChatView.tsx` | 侧问对话子视图：SourceBar + PathBar（固定两行）+ EmbeddedChat；节点管理已移除 |
| `SourceBar` | `client/buddy/SourceBar.tsx` | Fork 自/落后 + 引用 chip/进行中（单行省略） |
| `PathBar` | `client/buddy/PathBar.tsx` | 祖先可点/兄弟下拉/‹n/m›/过长折叠 |
| `EmbeddedChat` | `client/buddy/EmbeddedChat.tsx` | SessionProvider + conversation.content embedded（retain/fold/预填） |
| `TreeView` | `client/buddy/TreeView.tsx` | 会话树子视图 + 工具栏 |
| `TreeCanvas` | `client/tree/TreeCanvas.tsx` | 布局 + SVG 连线 + 节点卡片 |
| `NodeCard` | `client/tree/NodeCard.tsx` | 节点卡片：标题/摘要/状态/时间/笔记标记/操作菜单 |
| `TurnCard` | `client/tree/TurnCard.tsx` | 主线轮次卡片：`第 N 轮` + query（两行截断）+ 子卡数 + 跳主会话小入口（D26） |
| `layout.ts` | `client/tree/layout.ts` | 纯函数：列深/纵向堆叠/折叠/父居中；D26 主线根层虚拟轮次节点；D24 侧问层回合行（有子节点的 anchor.turn 分组）与两段连线 |
| `collapse.ts` | `client/tree/collapse.ts` | 纯函数：默认折叠集合、祖先路径揭示（含虚拟轮次节点）、展开切换（D25/D26） |
| `NotesView` | `client/buddy/NotesView.tsx` | 笔记版本/生成/导出（预览走原生文件预览） |
| `SettingsView` | `client/buddy/SettingsView.tsx` | 设置子视图（preset prompt/模板/范围/只读/目录） |

约束：Client 组件不接收 Cordis ctx、不手写外部订阅；不读其他插件 DOM/样式；不向 `document.body` 挂第二棵应用树；store 在 apply 内创建。

## 4. 状态模型

### 4.1 服务端（Host，`.study/trees/<mainSessionId>.json`，version 2）

```ts
interface StudyTree {
  version: 2
  mainSessionId: SessionId
  rootNodeId: string
  nodes: StudyNode[]
  updatedAt: string
}
interface StudyNode {
  id: string                       // 'node_'+uuid
  sessionId: SessionId             // 根=主会话
  parentNodeId?: string
  anchor?: { kind:'turn'|'quote'; turn:number; seq:number; quote?:string }
  title?: string                   // 用户重命名
  included: boolean                // 默认 true；根固定 true
  createdAt: string
  updatedAt: string
}
```

不再有 `projects.json`。设置存 `configForms`，不进树文件。

### 4.2 派生（Host 实时计算，不落盘）

```ts
interface StudyNodeView extends StudyNode {
  status: 'draft'|'running'|'done'|'failed'|'stopped'|'missing'
  displayTitle: string             // 手动/整理标题 > 自身 DSH 会话标题 > 自身首问摘要 > 兜底
  lastAnswerExcerpt?: string
  ownTurns?: { turn: number; question: string; seq?: number }[]  // D24/D26：自身回合，供轮次节点/回合行/跳主会话
  childCount: number
  forkSourceTurn?: number          // 来源条用
  lagCount?: number                // 父会话分叉后新增轮数
}
interface StudyTreeView { tree: StudyTree; nodes: Record<string, StudyNodeView> }
```

### 4.3 客户端本地（localStorage，key 前缀 `study-buddy.ui.<mainSessionId>`）

```ts
{ activeView: 'chat'|'tree'|'notes'|'settings'; activeNodeId?: string; expanded: string[] }（D25：默认折叠，存已展开节点；旧 `collapsed` 忽略）
（D26：`expanded` 同时保存主线虚拟轮次节点 id `节点id#turn`；虚拟轮次节点不落盘、不进树文件。）
树视口另存 `study-buddy.tree.<mainSessionId>`：`{ viewport:{x,y,scale}, offsets }`（D23/D20）。节点标题（D23）：手动/整理标题 > 自身 `session/title`（忽略继承前缀与旧合成标题）> 自身首问摘要 > 兜底。
```

节点草稿由 DSH 按 `dsh.conversation.<sessionId>` 持久化，插件不另存。

## 5. 交互流程

### 5.1 创建子节点（侧问）

```text
点“侧问”/“引用并侧问”/节点卡片“＋”（在某会话 P 内）
  → 收集锚点（§6）+ requestKey
  → POST /study-buddy/v1/trees/<root>/nodes { parentNodeId:P, anchor, requestKey }
  → Host 校验锚点在 P 真实存在 → 按 D14 路线 fork 出子会话 C
  → 树文件追加节点 { id, sessionId:C, parentNodeId:P, anchor, included:true }
  → 返回新节点
  → Client: sidebarRight.openTabIn(root,'study-buddy') → activeView='chat', activeNodeId=C
       → retain(C)+setInheritedHistoryFolded(true) → 有 quote 预填不发送 → composer 聚焦
```

幂等：同 requestKey 重复返回已建节点。

### 5.2 切换当前节点

- 释放旧节点 conversation retain（并 fold(false)）→ retain 新节点 → fold(true)（fork 子节点）→ 渲染 Chat。
- 运行中可切走，Host 继续；切回重接事件流（spike 验证）。

### 5.3 树点节点

- `activeNodeId=该节点` → `activeView='chat'`（切到侧问对话子视图并定位）。
- 主线轮次节点（D26）：点轮次卡 → 展开/折叠该轮侧问卡；点右上角「在主会话查看该轮 ↗」→ 打开主会话并高亮该轮（`StudyNodeTurn.seq`）。

### 5.4 路径条 / 来源条导航

- 路径条：点祖先/兄弟下拉/‹n/m› → 切到对应节点。
- 来源条：`Fork 自第 N 轮 ↗` → 在主会话定位该轮；`落后 M 轮 ↗` → 定位父会话首个未继承轮。

### 5.5 删除节点

- 确认框（列出将移除节点数；含运行中节点警示）→ 树移除该节点及子树，保留会话。
- 若删的是当前节点或祖先，activeNodeId 退到最近存活祖先或根。

## 6. 锚点解析

- 回答级：assistant-actions owner `{messageId}` → 定位该消息在父会话的 `turn` 与 `turn/end` 的 `seq`（用 `ChatSnapshot.timeline.turns` 的 `TurnLocation`）。
- 选择级：selection-actions `readText()` 得 quote；锚点仍取所在轮 `turn/end`。
- Host 校验 seq 真实存在；缺省 `latestCompletedPrefixBoundary`；失败 400 不建节点。

## 7. 嵌套 fork（D14 路线 A，需 spike）

公开 `sessionController.fork({origin:'side'})` 拒绝 side 源，故自建：

```ts
const seed = buildForkSeed(parentEvents, boundarySeq)
await ctx.agents.create({
  sessionId: childId, seed,
  inheritedEventCount: boundarySeq + 1,
  parentSource: { sessionId: parentSessionId, endSeq: boundarySeq + 1 },
  meta: { cwd, isSeeded:true, origin:'side', parentSession: parentSessionId, agentPreset },
  agentOptions: { provider, model, reasoningEffort }, setup,
})
await workspace.attachSession(childId)
```

spike 验证见 §11；不通过退 D14 路线 B。

## 8. 专用 preset 与笔记工具

### 8.1 preset

- 用 `@deepseek-ai/dsh-agent-preset` 声明 `PresetDefinition { id:'study', name:'Study', plugins:[...] }`（`ctx.agentPresets.register`）。组合：学习导向 system prompt 分区 + 笔记工具。
- 默认是否在 profile 启用、是否设为可选默认见待定 Q10。

### 8.2 笔记工具 `study_generate_note`

- `ctx.tools.register(defineTool({ name, description, parameters, output, execute }))`（参考 `tool-session-query`）。
- 参数 `{ mode?:'direct'|'agent', includeAll?:boolean, content?:string }`；返回 `{ versionId, notePath, htmlPath, stats, warnings? }`。
- `execute` 复用 `StudyService`：构建 corpus（ownEvents、树前序、收入筛选）→ 渲染 → 写版本目录 → 返回路径。
- 引导写进 description/参数描述（DSH 约定）。

### 8.3 设置子视图

- 在 Buddy 功能页“设置”子视图内编辑；`configForms` 持久化。
- 项：preset system prompt 模板、笔记模板（direct/note/prompt）、默认范围、默认上下文模式、节点默认只读、输出目录。
- preset 的 system prompt 分区与工具运行时读取这些设置。

## 9. 笔记生成

- 触发：Buddy 笔记子视图“生成笔记”（direct）/“用 agent 整理”；或 study preset 对话里模型调工具。
- corpus（D24）：根固定收入 + 各 included 节点，树前序；每节点 `ownEvents` 切继承前缀；card 带 `parentNodeId`/`parentTitle` 树层级；512 KB 预算截断并给出 `warnings`。
- direct：模板渲染秒出（顶层追问按 `anchor.turn` 挂主线轮次、嵌套追问按 `parentNodeId` 挂父追问）；agent：`ctx.llm` 一次性调用 + 锚点校验 + 模板渲染；HTML 两路都经 `src/core/markdown.ts` 完整渲染 Markdown、转义原始 HTML。
- 版本目录 `.study/notes/<mainSessionId>/<versionId>/`：corpus.json/meta.json/note.md/note.html（agent 另 source.md）。
- 预览/下载用原生文件预览打开生成文件。

## 10. 空态 / 加载 / 错误

| 场景 | 表现 |
| --- | --- |
| 未侧问 | 会话树/侧问对话子视图显示引导 |
| 空节点 | “还没有内容”，composer 聚焦 |
| 节点会话丢失 | 卡片标“丢失”，重新侧问/移除 |
| 锚点失效 | 创建 400；已有节点标“锚点轮次未找到” |
| 笔记失败 | 原因+重试；旧版本保留 |
| 模板语法错 | 文件+行号 |
| preset 未启用/工具不可用 | 普通会话仍可用 Buddy 笔记子视图 |

## 11. 验收与 spike

### 11.1 隔离宿主 spike（恢复实现前）

1. 路线 A：`agents.create`+`buildForkSeed` 建嵌套 side 子会话；不进侧栏/搜索。
2. 父子关系、标题、模型、只读权限、嵌入 Chat、归档、重启恢复。
3. 嵌入 Chat 切换、`setInheritedHistoryFolded` 折叠/恢复。
4. 运行中切换、release 后 retain 恢复事件流。
5. study preset 注册（`agentPresets.register`）与 `study_generate_note` 工具在 preset 对话内可调用、能读树生成笔记、普通会话不可见。
6. Buddy 页签在右栏 guide 目录出现、可打开、内容随主会话切换。
7. 设置子视图读写 `configForms` 并生效。

### 11.2 功能验收（真实浏览器）

1. 普通会话回答旁侧问 → 右栏 Buddy 打开到侧问对话，不自动发送。
2. 子节点里再侧问 → 孙节点（任意深度）。
3. 来源条/路径条导航正确。
4. 树点节点 → 切侧问对话子视图。
5. 收入开关影响笔记；direct/agent 生成成功；原生预览可打开。
6. study preset 对话里让模型生成笔记成功。
7. 删除子树保留会话；刷新/重开恢复。
8. 左侧栏/搜索/归档等原生功能不受影响；控制台无报错。

### 11.3 单测

- 树布局纯函数；corpus ownEvents/前序/收入筛选；锚点校验；requestKey 幂等；store v2 读写与 v1 重置；工具 execute 复用 service。
