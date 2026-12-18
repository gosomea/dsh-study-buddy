# 设计决定记录

> 状态：设计定稿（待用户确认后冻结）。已定项是实现依据；待定项需在实现前确认。新决定追加在末尾，不删除旧记录；被取代的保留原文并注明取代编号。
> 演化脉络：v0.1（D1–D11）→ 主面板一体页（D12）→ 会话树（D13/D14/D15）→ 取消项目、纯原生增强（D16/D17/D18）→ **最终：右侧栏统一 Buddy 功能页（D19）**。中间几轮布局来回已按最终形态收敛，历史决定保留供追溯。

## 已定

### D1. 命名与目录：`dsh-study-buddy` / docs/design 先行

包名 `dsh-study-buddy`，插件行 id `study-buddy`，右栏 Buddy 页签 key `study-buddy`，设置子视图 id `study-buddy.settings`，preset id `study`，笔记工具名 `study_generate_note`。设计文档在 `docs/design/`，设计图在 `docs/design/assets/`。

### D2. 学习伴侣是当前会话的一个视图标签页（被 D12 取代，最终被 D19 取代）

注册到 `conversation.view`，随当前会话切换。

### D3. 学习管理是全局主面板（被 D12 细化，最终被 D19 取代）

通过 `sidebar.panellist` + `main` 主面板提供。

### D4. 一个学习项目 = 一个学习内容（被 D16 取消）

项目归属目录、可关联来源目录、绑定主会话。

> D16 起：**取消项目概念**，一个主会话就是一个学习单元。

### D5. 侧问节点默认 fork 到锚定轮次（被 D13/D14 细化）

默认在父会话锚定回答所在轮的 `turn/end` 处 fork，继承到该处的完整前缀。

### D6. 追问不产生新连线；子卡片用 reference 线程（被 D13/D14 取代）

> D13 起：节点内继续追问只是该会话内追加；只有“再侧问”生成子节点。子节点按 D14 的 fork 路线创建，不再用 reference 线程。

### D7. 笔记生成有两条路径，默认无 agent

- **直接路径（默认）**：StudyCorpus → 模板（Handlebars）→ `note.md`/`note.html`，不需要模型。
- **agent 路径（可选）**：StudyCorpus + `prompt.md` → 默认模型一次性调用 → 带锚点讲稿 → 同一套模板渲染。
- 两条路径共用 StudyCorpus 与版本目录；每次生成写新版本，不覆盖旧版本。
- 实现注记：agent 路径用 `ctx.llm` 一次性调用（`src/host/agent.ts`），不建独立会话/预设、无进度/取消 UI；`prompt.md` 模板可编辑。D18 起另有第三条触发路径：study preset 对话里的 `study_generate_note` 工具。

### D8. 锚点与元数据存工作区 `.study/`

StudyTree、笔记版本元数据、模板存工作区 `.study/`（相对路径），不写 Session 事件类型，不改主会话。Session 日志是问答内容的事实来源。

### D9. 侧问问答属于独立会话，不影响主线

主线 Session 日志不被侧问写入；侧问节点是真实 DSH 会话（可重试、可历史、可继续追问）。

## 已定（实现阶段追加）

### D10. 学习伴侣左栏不嵌入原生对话（被 D12 取代）

> 因 `conversation.view` 与外层 composer 共享 `conversation.content`，视图内再嵌 Chat 会双输入框。后由 D12/D19 改用 embedded Chat 解决。

### D11. 首层侧问用 side fork，卡片状态从线程日志推导（被 D13/D14 细化）

> 状态推导思路保留，但状态成为派生数据（Host 实时计算），不落盘；side fork 不能嵌套，子节点改走 D14 路线。

### D12. 唯一界面是“学习管理”主面板（被 D19 取代）

> 曾要求“对话也在学习管理页面，左主对话右地图/笔记/管理”。D19 起：不建主面板，改为右侧栏统一 Buddy 功能页，主会话留在中间原生对话。

## 已定（2026-12-16，会话树重做）

### D13. 信息架构：会话树 + 路径条（布局被 D19 取代，树模型保留）

- 核心判断：**对话是内容，树是导航**，导航不常驻抢占内容空间。
- 侧问节点是真实 DSH 会话 + 原生 Chat + 原生 composer；不再有侧问弹窗、自制 Q/A、`askCard`/`followUp`。首问由原生输入框发出，**不自动发送**；选文以原生 quote 预填。
- **树模型**：横向树（列=深度、纵向=兄弟、SVG 连线、折叠、定位当前节点）；节点卡片显示标题/最后回答摘要/状态点/子节点数/收入标记/＋侧问；卡片不渲染 Markdown；不做跨面板连线；不做自由缩放（固定列宽）。
- **路径条**：`根›…›当前`，祖先可点、兄弟下拉、`‹n/m›` 翻兄弟、过长折叠中间。
- D13 原布局（左固定根会话 + 右四页签 + 树悬浮抽屉）被 D19 取代。

### D14. 节点树数据模型 v2 与嵌套 fork 路线

- **数据模型**：`StudyMap{version:1, cards[]}` 升级为 `StudyTree{version:2, rootNodeId, nodes[]}`。节点 `StudyNode{ id, sessionId, parentNodeId?, anchor?, title?, included, createdAt, updatedAt }`。根节点 `sessionId=主会话`，无 parent/anchor。旧 v1 数据直接重置为 v2（不迁移）。
- **状态与摘要派生**：`status`（draft/running/done/failed/stopped/missing）、自动标题、最后回答摘要由 Host 从各节点会话事件派生（`ownEvents` 切 fork 继承前缀），不写回树文件。
- **上下文模式**：只有 `fork`；删除 summary/reference 与 card-message 锚点；子节点锚点 `{kind:'turn'|'quote', turn, seq, quote?}` 指向父会话某轮最终回答。
- **删除语义**：删除节点 = 只从树移除该节点及子树，**保留底层会话日志**；子树含运行中节点先确认；不支持拖拽改父。
- **笔记**：按树前序遍历，根固定收入，其余默认收入可取消；每节点只取自己问答（`ownEvents`）。
- **嵌套 fork 硬约束**：DSH 0.3.0-rc.2 的 `sessionController.fork({origin:'side'})` 拒绝以 side 会话为源（“a side conversation cannot be the source of another side conversation”；side 族是“主会话+一层直接子会话”的扁平组）。sidechat 插件也同样拦截。
- **fork 路线（按 A→B→C）**：
  - **A（先 spike）**：Host 用 `ctx.agents.create` + `buildForkSeed` 自建子会话，header `origin:'side', parentSession:<真实父节点>`，实现任意深度嵌套且不进侧栏。需隔离宿主验证侧栏隐藏/父子关系/标题/模型/权限/嵌入 Chat/归档/重启恢复。
  - **B（A 阻断时退化）**：所有节点都是根的一层 side（`parentSession=根`），真实父子只存插件树；种子仍从真实父会话锚点前缀构建。
  - **C（最后手段）**：子节点为普通 fork 会话，会出现在侧栏。
- spike 结论回写本节与 07-gaps 后再恢复实现。

### D15. 节点权限与生命周期

- 节点会话默认**只读预设**（`permissionPresets.set(session,'read-only')`）；需要写权限时用户在节点对话里显式调整。
- **创建幂等**：创建子节点带 `requestKey`，重复请求返回已建节点。
- **retain/release**：侧问对话在 effect 中 `ctx.sessions.retain(nodeSessionId,{source:'studyBuddy',facets:{conversation:true}})`，卸载/切换 release；`setInheritedHistoryFolded(true)` 折叠继承前缀，释放恢复 false。
- **草稿**：每个节点会话草稿由 DSH 按会话持久化（`dsh.conversation.<sessionId>`），切节点/刷新自动恢复。
- **运行中切换**：节点生成中可切走，Host 继续跑；树/页签状态点持续显示；切回重接事件流（spike 验证）。

## 已定（2026-12-16 下午，取消项目 + 右侧设置 + 专用 preset）

### D16. 取消项目概念：一个 session 就是一个学习单元

- 没有“项目”实体、项目管理页、归属/来源目录、目录树勾选建项目。取代 D4。
- 主会话是普通 session，DSH 的列表、搜索、归档、固定、工具、模型选择天然兼容。
- 侧问节点是 `origin:'side'` 会话，DSH 侧栏 `sessionVisible` 硬性过滤 side，**不进左侧列表**。
- 数据：一个主会话一棵会话树，存 `.study/trees/<mainSessionId>.json`（原 `maps/` 改名 `trees/`）；不再有 `projects.json`。

### D17. 右侧 Buddy 能力（页签形态被 D19 细化）

- 右侧 Buddy 能力含：侧问对话（来源条 + 路径条 + 原生 Chat）、会话树、笔记、设置。
- **来源条**（借鉴 sidecar ForkContext）：`Fork 自第 N 轮 ↗` / `落后 M 轮 ↗` / `父会话最新 ↗`；选中句显示为引用 chip。
- **笔记/生成文件预览走原生文件预览**（`ui-sidebar-files`/`documentpreview`），Buddy 只生成并写入工作区，用原生预览打开，不自做渲染器。
- **入口**：原生 Chat 回答操作行“↗ 侧问”（`conversation.chat.assistant-actions`）与选文浮条“↗ 引用并侧问”（`conversation.chat.selection-actions`）；树/节点卡片“＋”。可选：主会话行 trailing 标记（`sidebar.session.row.trailing`）。
- D17 原“设置只走全局 settings.section、不占右栏”被 D19 改为：设置纳入右侧 Buddy 功能页。

### D18. 专用 study preset + 主对话内生成笔记的工具

- **D18.1 专用 preset**：`@deepseek-ai/dsh-agent-preset` 的 `PresetDefinition { id:'study', name, description, plugins:[...] }`（已核实：`AgentPreset` 类 `inject=['agentPresets']`，`Service.init` 中 `ctx.agentPresets.register(config)`）。组合：学习导向 system prompt 分区 + 笔记工具。新建会话选该 preset 即进入学习模式。
- **D18.2 笔记工具**：`ctx.tools.register(defineTool({...}))` 注册 `study_generate_note`（参考 `tool-session-query` 的注册法）。在该 preset 对话里模型可调用：读取当前会话树每个节点（`ownEvents`）→ 走 D7 直接/agent 路径 → 工作区生成 `note.md`/`note.html`。
  - 签名（草案）：`{ mode?:'direct'|'agent', includeAll?:boolean }` → `{ versionId, notePath, htmlPath, stats }`。
  - 复用 `StudyService` 的 corpus 构建与渲染。
  - 工具引导写进 description/参数描述（DSH 约定：新工具引导放 schema，不放 guidance section）。
- **D18.3 设置内容**（纳入右侧 Buddy 功能页“设置”子视图）：preset system prompt 模板（`.study/templates/study-preset.md`）、笔记模板（direct/note/prompt）、笔记默认范围（已收入/全部）、默认上下文模式（fork）、侧问节点默认只读开关、笔记输出目录。设置经 `configForms` 持久化；preset 的 system prompt 分区与工具运行时读取。
- **system prompt 注入**：preset 内 `ctx.systemPrompt.section({ name:'study-buddy', order, text })`；文本由设置模板渲染。

## 已定（2026-12-16 最终，用户截图定形）

### D19. 最终形态：右侧栏统一 Study Buddy 功能页，主会话留在中间原生对话

用户截图明确：主会话就是中间原生 main 对话（不动）；**Study Buddy 是右侧栏的一个功能入口，点进去是一个统一功能页，内部含 侧问对话 / 会话树 / 笔记 / 设置**。不是右栏并列一堆 Buddy 页签，也不是另开主面板。

- **不建主面板、不注册 `conversation.view`、不替换左侧栏**。中间主会话、左侧栏、搜索、归档等全原生。取代 D12、D13 的布局、D16 的页签散落形态。
- **右侧栏入口**：注册一个 Buddy 页签类型（`sidebarRightTabs.register({ id:'study-buddy', kind:'study-buddy', guide:[{ id:'study-buddy', title, icon, order }] })` + `slots.register({ name:'sidebar.right.pane.tab', key:'study-buddy' })`）。guide 目录里出现一个“Study Buddy”入口胶囊（已核实 `SidebarRightTabDefinition.guide[]` 机制，与 sidecar 历史入口同款）。
- **Buddy 功能页内部**：顶部子视图切换 **侧问对话 / 会话树 / 笔记 / 设置**（SegmentedTabs）。
  - **侧问对话**：当前节点的来源条 + 路径条 + 原生 Chat + composer。
  - **会话树**：当前主会话的整棵树，点节点 → 切到“侧问对话”子视图并定位。
  - **笔记**：生成/版本/预览/导出（预览走原生文件预览）。
  - **设置**：D18.3 的全部设置项（preset prompt/模板/范围/只读/目录），在功能页内编辑，`configForms` 持久化。
- **侧问动作**：中间主会话或某节点里点“侧问”→ 打开右栏 Buddy 页签并切到“侧问对话”子视图聚焦新节点。
- **页签随主会话切换**：`sidebar.right.pane.tab` 是 session scope，Buddy 页签内容随中间主会话变化。
- **同一时间只渲染一个节点 Chat**；切节点 release 旧 retain、建立新 retain。

## 待定

- Q2（侧栏可见性）：是否需要“在 DSH 主侧栏打开某节点会话”或“迁移为普通会话”？节点是 side origin，默认不进侧栏。
- Q4：HTML 导出是否需要内嵌交互脚本（当前无远程脚本、无 CDN，仅内联样式）。
- Q9：嵌套 fork 路线 A 的 spike 结论（D14）；不通过则记录退 B 的原因。
- Q10：study preset 用 bundle patch 声明式注册（`@deepseek-ai/dsh-agent-preset` 已核实可行），是否在默认 profile 启用、是否设为可选默认。
- Q11：笔记工具只在 study preset 内注册（推荐），普通会话用右栏 Buddy 笔记子视图生成；spike 验证工具作用域。

## 界面文案 / locale

- locale 元数据标题“Study Buddy / 学习伴侣”，描述“在任意会话里侧问出会话树，并一键生成 Markdown/HTML 笔记”。
- 客户端字典：`sideAsk`/`quoteAsk`、`buddy.*`（功能页）、`view.chat`（侧问对话）/`view.tree`（会话树）/`view.notes`（笔记）/`view.settings`（设置）、`source.*`（来源条）、`path.*`（路径条）、`node.*`（节点状态/操作）、`notes.*`、`settings.*`、`preset.*`。

## 已定（2026-12-18，第二轮体验优化）

### D20. 树画布、AI 整理走 Study 侧问、设置对齐 DSH 原生能力

- **树实时刷新**：BuddyPage 订阅 `ctx.sessions.list`（running/updatedAt）并在页签可见时 2.5s 轮询；数据变化才重取 `readTree`，更新不闪 loading。取代“只在本插件动作后刷新”。
- **主节点特殊态**：根节点（主会话）不可点击（无 role/tabindex/hover），带“主线”Tag 与专用边框/底色；PathBar 的根为静态文本。
- **画布（取代 D13“不做自由缩放/固定列宽”）**：`transform: translate/scale` 视口；空白拖拽平移、Ctrl/⌘+滚轮与 +/- 缩放、适应窗口、居中当前节点、双击空白复位；**节点可自由拖动摆放（只改位置，不改父子关系，偏移存 localStorage）**；网格点阵底；折叠不再是全局按钮，改为卡片上的 `⌄ 子节点数` 徽标（只隐藏后代）；视角与偏移按主会话持久化。
- **“用 AI 整理”改为新建 Study 侧问**（取代 D7 的“一次性 ctx.llm 调用”作为主路径）：在主会话最新一轮 fork 一个 Study preset 子节点（`kind:'organize'`，即使未提问也显示在树里），composer 预填 `organizePrompt`，**不自动发送**，用户可改后发送；系统提示模型先 `study_read_tree`（读整棵树全部问答）再 `study_generate_note({content})` 保存笔记版本。
- **新工具**：`study_read_tree`（返回整棵树 corpus）；`study_generate_note` 新增 `content` 参数（模型写的 Markdown 直接存为 agent 版本，经 note 模板渲染）。
- **设置重做**：设置项为 `{presetPrompt, organizePrompt, templateDir, notesDir}`；**删除** `defaultIncludeAll`、`readOnlyNodes`（旧 settings.json 里的字段读取时丢弃）；`presetPrompt`/`organizePrompt` 始终有默认值并支持“恢复默认”；新增模板管理 API/UI（5 个模板文件列表、查看、编辑保存、重置内置，Handlebars 保存前校验语法）；`includeAll` 仅作为笔记生成时的临时勾选项。
- **子会话继承主会话模型/权限/推理强度**：fork 不再调用 `permissionPresets.set(...,'read-only')`；模型选型与权限 knob 通过 seed 前缀（`model/selection`、`permission/preset`、`sandbox/mode`、`approval/policy`）继承；需要只读时在节点 composer 的原生权限/模型控件里改。
- **笔记 UI**：改为顶部主操作（生成笔记 / 用 AI 整理）+ 版本列表 + 右侧原生 `MarkdownText` 预览（取代 `<pre>`）。


### D21. 笔记只输出总结正文；不再留死锚点/节点地图（2026-12-18）

- 用户反馈：生成的 md 应是总结，末尾“节点地图”与大量 `追问 node_xxx` 链接没有意义、又点不了。根因在模板/工具与提示词，不在渲染器：`organizePrompt`、`prompt.md` 引导模型输出 `[[turn:N]]`/`[[card:ID]]` 标记与节点清单；`renderAnchors` 把它们渲染成相对链接（笔记里没有对应目标），`NotesView` 的 `MarkdownText` 又没有 `MarkdownDelegateProvider`，于是显示为不可点的文字。
- 决定：
  - **提示词只要求总结正文**：`DEFAULT_ORGANIZE_PROMPT` 与内置 `prompt.md` 明确“不要罗列节点清单/节点地图、不要输出节点 ID 或引用标记、不要重复输出标题”；`study_generate_note` 的 description 同步。
  - **模板兜底**：`renderAnchors` 默认 `strip` 掉 `[[turn:N]]`/`[[card:ID]]`（不再生成死链；老数据不再残留节点 ID）；`renderAgentSource` 去掉与主题重复的开头 H1（`stripRepeatedTitle`）。`label`/`link` 模式保留给有真实目标的调用方。
  - **语料只含学习内容**：`buildCorpusFor` 跳过没有人类提问的节点（空草稿）与 `kind:'organize'` 的“AI 整理笔记”元对话节点；`study_generate_note({content})` 默认只用 included 节点（`includeAll` 显式开启才扩大）。
  - **旧默认自动迁移**：`organizePrompt` 与 `prompt.md` 若逐字等于旧默认，读取时跟随新默认；用户改过的保持原样。
- 取代：“笔记末尾保留引用格式说明/节点地图”与“agent 必须用锚点标注来源”的隐含约定（D7/D18 的输出约定部分）。


### D22. Study preset 保留标准工具并按新增方式加入 Study 工具；默认提示词改中文（2026-12-18）

- 用户反馈：会话切到 Study preset 时出现“工具已更新 · 新增 7 个，移除 32 个”，所有标准工具被移除；且默认 preset 提示词是英文。
- 根因：DSH 的 `agent-preset` 没有继承机制，`presets/study.patch.yml` 只声明了 `dsh-study-buddy/preset` 一行，因此该 preset 只挂载 Study 的 7 个工具；`DEFAULT_STUDY_PROMPT` 仍是英文。
- 决定：
  - **presets/study.patch.yml 完整复制官方 `standard.patch.yml` 的插件行**（persona、agent-instructions、time-context、tool-bash/pwsh、tool-fs、tool-fs-search、tool-jobs、tool-schedule、skill-filesystem、tool-skill、command-goal、tool-goal、planning/plan-mode、compaction、delegation、tool-ask-user、tool-todo、tool-web、tool-cordis、present、tool-document、tool-plugin-manager、tool-plugin-market），再追加 `study-buddy-preset-content`（`dsh-study-buddy/preset`）。persona 改为中文学习助手；preset 名称/描述中文；`order: 40` 保持。
  - 该文件是官方 standard 的拷贝，升级 DSH 时需按 `packages/bundle/web-app/presets/standard.patch.yml` 同步（README 说明）。
  - **默认 Study 提示词改简体中文**：`DEFAULT_STUDY_PROMPT` 改为中文学习伴侣说明，并明确“先 `study_read_tree` 读整树，再 `study_generate_note` 生成笔记”。旧英文默认逐字匹配时自动迁移到新默认（`LEGACY_STUDY_PROMPT`）；用户改过的提示词保留。
- 测试：`tests/unit/settings.test.ts`、`tests/unit/preset-prompt.test.ts` 更新 + 迁移用例；新增 `tests/unit/study-preset.test.ts` 校验 Study preset 含全部标准行与中文 persona。

### D23. 会话树与侧问的七项体验修复（2026-12-18）

用户反馈（附截图）：会话树卡片缺时间、右上角缩放/适应/居中按钮与拖拽视口看似失效、节点多时树看不全也无法下滑、节点标题还是选文片段或“第 N 轮的侧问”、笔记节点无特殊色、侧问 Chat 顶部占太多行且节点管理在底部、侧问内选文菜单有“引用到主会话”、三级节点全屏时看不到“侧问这个回合”按钮。

- **树画布真正应用视口**：`.sb-tree-canvas` 内联 `transform: translate(x,y) scale(scale)`，缩放/适应/居中/平移才生效。普通滚轮水平/垂直平移画布（`preventDefault`），Ctrl/⌘+滚轮与 ± 缩放；`MIN_SCALE` 从 0.25 提到 0.6（“稍微缩小但别太小”），`MAX_SCALE` 2。卡片与间距略缩：`NODE_WIDTH 232→208`、`NODE_HEIGHT 108→96`、`COL_GAP 72→56`、`ROW_GAP 24→16`、`PADDING 32→24`。
- **首次自动适应 + 恢复默认布局**：没有本地存储视口时，首次布局后自动适应窗口；工具栏新增“恢复默认布局”，清空手动节点偏移（默认排序即按 `createdAt` 的自动布局）并重新适应窗口。节点拖拽只保存偏移、不改父子关系。
- **卡片标注时间**：节点卡片 meta 行显示 `createdAt`（当天 `HH:mm`，当年 `MM-DD HH:mm`，跨年 `YYYY-MM-DD`），`title` 给出完整本地时间。
- **笔记节点特殊色**：`kind:'organize'`（或旧数据标题为“AI 整理笔记”）卡片带 `data-organize="true"`，用 `--dsw-alias-state-warn-*` token 的琥珀边框/淡底色 + “笔记”Tag；当前/根节点选中态仍保留选中边框。
- **节点管理移到会话树**：卡片操作菜单（重命名 / 收入或取消收入笔记 / 删除）承接原 Chat 底部 `.sb-nodebar` 的重命名、收入、删除；根节点不提供操作；删除仍保留底层会话，删除当前节点后退回根。Chat 不再渲染底部节点条。
- **节点标题走 DSH 原生会话标题**：创建节点时不再写死“第 N 轮的侧问”或引文片段；`nodeView.displayTitle` 优先级为 `node.title`（手动/整理）> 自身会话的 `session/title`（只取继承切点之后、且忽略旧合成标题与指向继承前缀的 fallback）> 自身首个人类提问 > 兜底“侧问/主会话”。节点首个自身 human prompt 到达后，Host 监听 `session/event`，用 DSH `ctx.llm`（purpose `study-title`）生成简短标题并通过 `ctx.get('sessionTitle').rename` 写入 DSH 原生 `session/title`（`source.kind:'user'` 钉住；`rename` 要求 live session，Host 通过 `ctx.get('sessions').get` 取到）；树内重命名同步原生标题。**不用 `sessionTitle.refresh`**：它的 `collectSessionTitleMessages` 不跳过 fork 继承前缀，会把父会话首问当成本节点标题来源。标题生成失败不影响主流程。
- **侧问 Chat 顶部固定两行**：第一行来源（Fork/落后/引用 chip/running，单行 `nowrap` 省略），第二行路径条（单行、各级超长省略、兄弟 `‹ n/m ›`）；移除“暂无新增回合”文案；来源条与路径条 `flex-wrap:nowrap; overflow:hidden; min-width:0`。
- **侧问内选文菜单收敛**：在 embedded 侧问会话里选文时隐藏“引用到主会话”，主会话保留；菜单高度按实际项数（是否可追加、是否主会话）计算。不改动主会话选文菜单的原有能力。
- **全屏与深级追问**：侧问 embedded Chat 内前序回合的 action 行强制可见（`[data-conversation-variant="embedded"] [data-actions-reveal="hover"] [data-clock="end"]{opacity:1}`，`data-clock` 是原生 action 行的语义属性，不用哈希类名），不再依赖 hover 才出现“侧问这个回合”；最后回合原本始终可见。全屏时前序/最后回合按钮均可点并成功创建更深节点（已实测四级、五级）；`useMessageTurn`/`findAssistantSource` 继续从 snapshot 的 `finalNode` 解析锚点。
- **节点标题同步**：树内手动重命名调用 `updateNode({title})` 时，若节点会话在 live store 中会同步 `sessionTitle.rename`；生成/重命名仅写 `session/title`，不改动 `node.title`（旧节点遗留的自动片段标题按合成标题识别并忽略）。
- 测试：布局常量/视口纯函数单测、时间格式化单测、标题提取纯函数单测、选文菜单项纯函数单测；3098 隔离宿主真实断言与截图记录在 `docs/VERIFICATION.md`。

### D24. 会话树按回合展开；语料树层级、体积预算与完整 Markdown HTML（2026-12-18）

用户确认继续推进剩余两项待确认能力（默认方案）：主线/节点按回合展开并让子节点连到具体回合；增强整树语料与 MD/HTML 笔记输出。

- **节点视图带自身回合**：`StudyNodeView.ownTurns`（`{turn, question}[]`）由 Host 从节点 `ownEvents` 提取（根取主线轮次，侧问节点只取继承切点之后的自身轮次；问题去掉 `<study_reference>` 标签）。不落盘、不改树存储。
- **回合行连线**：布局按可见子节点的 `anchor.turn` 分组；只显示**有子节点**的回合（无子节点的回合不单独成行，默认假设）。每个分组在父卡片与子列之间渲染一个回合行（`.sb-treerow`，显示“第 N 轮”，`title` 给出该回合问题摘要），父卡片→回合行→各子节点两段连线；同一回合的多个子节点从同一回合行分叉。`COL_GAP` 保持 56，行宽 48，不扩大横向尺寸。折叠节点时行与子节点一起隐藏；嵌套节点同样按其自身回合展开。
- **语料树层级**：`StudyNodeCorpus` 增加 `parentNodeId`（最近的在语料中的祖先节点 id，直接挂主线时省略）与 `parentTitle`（该祖先标题）；`depth` 保留为距根的深度。直接笔记模板改为按层级渲染：顶层追问按 `anchor.turn` 挂到主线轮次下，嵌套追问挂在父追问下（不再把嵌套节点按自身 turn 错挂到主线轮次）；无法对应到主线轮次的顶层追问放到“其他追问”。
- **体积预算与截断**：语料默认上限 512 KB（`CORPUS_MAX_CHARS`，按 `JSON.stringify(corpus).length` 计量）。超限时依次：从最早的主线轮次开始丢弃（至少保留 1 轮）、从树序末尾丢弃追问节点（连同其子树）、把最长文本逐次减半（下限 200 字符）；`corpus.truncated` 记录丢弃/截短数量，`corpus.warnings` 给出中文提示。警告随 `StudyGenerateNoteResult.warnings`、版本 `meta.json`、`study_read_tree` 返回值与笔记 UI 提示一起暴露；笔记只基于保留内容。
- **提示词显式先读树**：`DEFAULT_ORGANIZE_PROMPT` 改为要求先调用 `study_read_tree` 读整树（含树层级），再整理并调用 `study_generate_note`；旧的两版默认（锚点版、仅总结版）逐字匹配时自动迁移，用户改过的保留。`study_read_tree` 工具描述说明 `parentNodeId`/`parentTitle` 层级与 `warnings` 截断提示。
- **完整 Markdown → HTML**：新增 `src/core/markdown.ts`（`marked@16.4.2`，GFM 表格/任务列表），支持标题、粗斜体、行内代码、代码块、列表、表格、引用、链接、图片与分隔线；原始 HTML 一律转义（不执行），`javascript:`/`data:`/`vbscript:` 等不安全 URL 只保留文字。直接笔记（主线回答与所有追问回答）与 agent 笔记源都经该渲染器生成 HTML；`direct.html.hbs` 与 `note.html.hbs` 内置样式补齐表格/代码块/引用/嵌套追问/打印与深色模式。
- **模板迁移**：`direct.md.hbs`、`direct.html.hbs`、`note.html.hbs` 的旧内置内容逐字匹配时自动替换为新内置；用户改过的模板保持原样。
- 测试：回合提取/分组布局与连线锚定、层级语料、截断策略、Markdown 渲染（含转义与坏链接）、模板迁移、提示词迁移；3098 真实断言记录在 `docs/VERIFICATION.md`。

### D25. 会话树默认折叠，展开才按回合展开（2026-12-18）

用户确认按推荐落地“回合行是否默认展开”的待定项，并复核前次讨论的其余问题（已在 D24 完成）。

- **默认折叠**：进入会话树时只显示根卡片；任意有子节点的卡片默认折叠（不显示其回合行与子节点）。展开某节点后，才按 D24 规则显示其有子节点的回合行（`第 N 轮`）与不同回合分组下的子节点；无子节点的回合仍不显示。
- **展开状态**：本地 UI 状态由 `collapsed: string[]` 改为 `expanded: string[]`（存 `study-buddy.ui.<mainSessionId>`）；旧键里的 `collapsed` 被忽略，按新默认（全部折叠）处理。只展开有子节点的卡片；叶子节点不参与折叠。
- **路径自动展开**：切换到会话树且已有当前节点（`activeNodeId`）时，自动展开从根到该节点父级的祖先路径（每次进入树或切换焦点各一次），保证“树 → 点节点 → 侧问对话 → 回树”后当前节点仍可见；手动折叠可在之后覆盖。
- 前次讨论的其余问题复核：语料 `parentNodeId/parentTitle` 树层级、HTML 完整 Markdown 渲染、直接模板嵌套归属（递归 `children` + “其他追问”）、`study_read_tree` 512 KB 上限与 `truncated`/`warnings`、默认提示词先 `study_read_tree` 全树读取，均已在 D24 落地并有单测/3098 验证，本次一并回归测试。
- 测试：新增 `tests/unit/collapse.test.ts`（默认全折叠、揭示祖先路径、单节点切换）；3098 真实验证见 `docs/VERIFICATION.md`。

### D26. 会话树主线按轮次节点展开（2026-12-19）

用户确认按推荐方案落地：把主线每一轮从“20px 回合胶囊”升级为第二层的**轮次节点**，让该轮 query 直接可见，侧问卡与更深追问挂在其下。

- **虚拟轮次节点**：`nodeId#turn` 只存在于客户端视图（布局/渲染/折叠状态），不写入 `.study/trees/*.json`，不建真实会话，也不进语料/笔记/路径条；旧树文件完全兼容。
- **仅主线根层**：只有主会话（`rootNodeId`）的每一轮生成轮次节点；侧问节点内部仍用 D24 的回合行（`第 N 轮` 胶囊 + 悬停问题），避免每层列深翻倍。
- **每轮都显示**：主线所有 `ownTurns`（含没有侧问的轮）都生成轮次节点，按轮号排序；有子卡的轮次节点显示子卡数、可展开/折叠，无子卡的叶子轮次节点只展示 query。
- **轮次卡内容**：`第 N 轮` 小标 + 该轮 query（两行截断，`title` 全文）+ 子卡数徽标 + 右上角小入口「在主会话查看该轮 ↗」。菜单不含重命名/收入/删除。
- **点击语义**：点卡片 = 展开/折叠该轮（有子卡时）；右上角入口 = 打开主会话并高亮该轮；轮次节点是派生视图，不能切换为侧问对话的当前节点。
- **跳转定位**：`StudyNodeTurn` 增加可选 `seq`（该轮 `turn/start` 的事件 seq），由 Host 的 `ownTurns` 派生；点击入口构造 `StudyReference{parentSessionId:主会话, sourceSeq:turn.seq, sourceTurn:turn.turn, sourceKind:'turn'}` 交给 `revealStudySource`。旧数据缺 `seq` 时退回 `sourceMessageId:'anchor-'+turn`（按 `sourceTurn` 定位）。
- **默认折叠（延续 D25）**：根展开后先看到主线各轮次节点；轮次节点默认折叠，展开它才显示该轮侧问卡；根卡片折叠时轮次节点一起隐藏。切回树时自动展开当前侧问节点路径上经过的轮次节点（`revealInTree` 对轮次祖先同样展开）。
- **布局**：根层的轮次节点占一列（`TURN_NODE_WIDTH=208`、`TURN_NODE_HEIGHT=72`，与节点卡同宽、列间距沿用 `COL_GAP`），侧问卡及更深节点列深 +2 后对应后移；轮次节点连到父卡片右侧中心，侧问卡从轮次节点右侧中心连出。轮次节点不支持手动拖动（手动偏移只作用于真实节点卡片）。
- **状态与本地存储**：`expanded: string[]` 继续沿用，额外保存虚拟轮次 id（`节点id#turn`）；`collapsedIds`/`parentIdsOf` 保持真实节点语义，轮次节点的展开状态在 `layoutTree` 中按 `expanded` 判断。
- 测试：布局（主线轮次节点、仅主线层、每轮都显示、折叠/展开、连线与列深、叶子轮次节点）、`extractOwnTurns` 的 `seq`、`revealInTree` 对虚拟轮次祖先展开；3098 真实断言写入 `docs/VERIFICATION.md`。
