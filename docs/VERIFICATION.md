# 验证记录

> 只记录实际运行过的命令与结果。

## 当前版本（v0.2，右侧栏 Buddy 功能页 + 会话树）

**状态：核心链路已在隔离宿主真实浏览器验证通过。**

### 本地检查（通过）

- `pnpm check`（tsc --noEmit）：0 错误。
- `pnpm test`（vitest run）：7 个测试文件、31 个测试全部通过（tree/corpus/layout/settings/preset-prompt/preset-service/references）。
- `pnpm build`：通过，产出 `lib/index.js`（约 49 kB）、`lib/client.js`（约 88 kB）、`lib/types`。

### 隔离环境

- 专用 `DSH_HOME=/Users/yuqixian/.dsh/web-homes/study-buddy-verify`，profile `buddy-verify`（web 模板），端口 3311。
- 正式安装路径：`dsh plugin add link:<plugin-dir>`；`--dump-config` 含启用的 `study-buddy` 行，profile manifest 含 bundle。
- 模型路由复用日常：provider `magpie`、model `codebuddy/deepseek-v4.1-flash`（magpie 网关 3425，凭据经隔离 home `.env` 提供，值未打印）。
- 登记：`environments.py` id `study-buddy-verify`。

### 真实浏览器验证（Playwright 驱动本机 Microsoft Edge，headless）

1. 新会话发问“用一句话解释什么是 KV Cache。”→ 真实模型回答成功；回答操作行出现“侧问”按钮。
2. 点“侧问”→ 创建侧问节点并打开右侧栏 Study Buddy 功能页（侧问/会话树/笔记/设置 四子视图）。
3. **嵌套 fork（D14 路线 A）成功**：`.study/trees/<mainSessionId>.json` 写入 version 2 树，子节点为新建会话；子会话 header 实测 `origin:"side"`、`parentSession`=主会话、`isSeeded:true`。
4. 在侧问节点里提问“那 KV Cache 为什么能加速？”→ 节点会话真实回答成功。
5. 树页签渲染节点卡片（标题/状态点/摘要）；点节点卡片 → 切到“侧问对话”子视图：来源条“Fork 自第 1 轮 · 落后 1 轮”、路径条“根 › 第 1 轮的侧问”、兄弟导航“1/3”、收入笔记复选框均正确。
6. 全程浏览器 pageerror/console error 为空。

### Study preset 注册（已验证）

- 子插件 `dsh-study-buddy/preset` 原先缺 `inject: ['tools', 'systemPrompt']`，preset 报 `broken: cannot get property "systemPrompt" without inject`，未出现在模式下拉。
- 修复：子插件加 `inject`；preset 声明拆到 `presets/study.patch.yml`（`dsh.bundle.patch` 改为数组，对齐官方 web-app 的 presets 写法）。
- 重启隔离宿主后，`/api/agentPresets/list` 返回含 `{"id":"study","name":"Study",...}`，模式下拉显示 **Study**。

### 已修复的问题

- `package.json` description 行尾丢逗号导致 JSON 解析失败 → 修复。
- `tsconfig` 缺 `lib: DOM` 与 `types: react` → 补上（对齐 sidecar）。
- 侧问创建后未自动切到该节点对话 → 新增 `sideAskTarget` store，创建后 Buddy 切到 chat 子视图并聚焦新节点。
- `ctx.sessions` 在严格 NodeNext 下解析为 cordis `SessionStore` → 按 sidecar 惯例以 `ISessions` 断言后调用 `retain`/`list.getSnapshot`。
- **Study preset 不显示** → 子插件缺 `inject`（`tools`/`systemPrompt`）导致 preset broken；补齐并拆分 preset patch 文件后显示。
- 右侧仍渲染主会话 → `ChatView` 不再渲染根节点（只渲染侧问节点），无节点时显示引导。
- 树里出现“待提问”空节点 → `TreeView` 过滤 `status === 'draft'` 的节点，不参与布局与渲染。
- 选文动作只是一个图标 → 改为带边框的“详细追问”文字按钮（现已改自管菜单，见下）。

### 引用模型与选文菜单（本轮新增，已真实浏览器验证）

- **结构化引用**：`StudyReference {parentSessionId, sourceMessageId, sourceSeq, sourceKind:'selection'|'turn', quote}` 序列化为 `<study_reference>JSON</study_reference>`，经 `uiConversation.userText.register` 规则 + `conversation.user.text.node` 槽位渲染 `ReferenceChip`（`src/client/references.tsx`、`src/core/references.ts`）。
- **选文菜单**（学 sidecar）：自管 `shell.overlay` 组件 `StudySelectionOverlay`（`src/client/selection-overlay.tsx`），监听 pointerup/selectionchange，只在助手消息内选文时弹出，菜单项：**追加到当前侧问**（右侧有激活侧问节点时）/ **详细追问**（新建节点）/ **引用到主会话**。原因：原生 message-quotes 浮条在菜单点击外部指针时会关闭导致 `onSelect` 丢失，故改为 overlay 自管。
- **回答菜单**：`assistant-actions` 的“侧问”改为 `Menu`（portal）：追加到当前侧问 / 从此回合新建侧问。
- **引用进输入框**：`insertReferenceForSession` 用 `ctx.conversation.input.for(binding.ctx).insertReference(...)` + `InputActions.captureInsertion()/persistDraft()` + `input.focus()`；通过 `conversation.input.dock` 槽位的 `InputBridge` 按 sessionId 记录 `InputActions`。
- **已真实验证**：① 选中主会话回答文字 → 弹出菜单；② 点“引用到主会话” → 主会话 composer 出现蓝色引用芯片「选文 · Cube 单元…」+ toast；③ 点“详细追问” → 新建节点并自动切到侧问子视图（来源条“Fork 自第 1 轮 ↗”、路径条、引用 chip）；④ 在右侧选中节点后再次选文 → 菜单出现“追加到当前侧问”，点击后节点 composer 出现引用芯片 + toast。
- **UI 优化**：页签改原生 `SegmentedTabs`；节点卡片改 `StateDot`/`Tag`；工具条/节点条/设置/笔记改用 `Button`/`Checkbox`/`Input`；来源条改为可点击“Fork 自第 N 轮 ↗”跳回来源轮次；新增原生 `Toast`（shell.overlay）；树自动滚到当前节点。
- **对齐原生 DSH Web（2026-12-18）**：
  - 选文菜单原用自绘 `.sb-menu-item`，但 `BUDDY_CSS` 只在 BuddyPage 挂载时才注入，主会话中样式丢失，显示为浏览器默认方框按钮。改为在 overlay 内联样式 + 原生 `Button size="sm" variant="ghost"`（对齐 sidecar `SelectionOverlay`）：`MenuSurface compact`、宽 208px、内边距 4px、阴影 `--dsw-elevation-panel`、`z-index: 2147483647`、行高 28px/字号 13px，含 wheel/resize 关闭。实测计算样式：width 208px、padding 4px、borderRadius 12px、boxShadow 为原生 elevation、btn height 28px / border 0 / bg transparent。
  - 回答操作行的“侧问”触发按钮原为自定义 `.sb-iconbtn`（22px、带框）。改为原生 `IconNewChatOutlineMedium` + `Tooltip`（“侧问这个回合”）+ 28×28 透明无边框、`--dsw-alias-label-tertiary`、`border-radius: 28px`、`stopPropagation`，`assistant-actions` 注册顺序设为 `order: 20`（与 sidecar 一致）。实测尺寸 28×28、无边框、透明背景，tooltip/菜单正常。
  - 深色模式（`colorScheme: dark`）下选文菜单文字 `rgb(249,250,251)`、表面走原生 MenuSurface token，无字面色。
- **待改进**：选文“引用到主会话”的 `sourceSeq` 目前取主会话最新轮的 seq（非选文所在轮的精确 seq）；`study_generate_note` 的 `mode` 等参数未在 UI 暴露。

### 未验证 / 已知限制

- **study preset + `study_generate_note` 工具（已验证）**：preset 的 `apply` 先于 host 插件 `apply` 调用，导致 tool 未注册；改为 `provideStudyService` 时就绪后补注册。模型在 Study 模式下实际调用 `study_generate_note`（`tool/call` + `tool/result`，返回 versionId 并写入 `.study/notes/.../note.md/html`）。
- **设置**（已验证）：改为工作区 `.study/settings.json`，`GET/PATCH /study-buddy/v1/settings/<sessionId>`；`presetPrompt` 动态进入 Study preset 的 system prompt；`templateDir`/`notesDir`/`defaultIncludeAll` 在生成笔记时读取；`readOnlyNodes` 在 fork 节点时应用 `permissionPresets.set(session,'read-only')`。
- **笔记生成 direct + agent**（已验证）：`POST /notes/<sid> {action:'direct'|'agent'}` 均写入版本目录（note.md/note.html）；浏览器 Notes 子视图列出 5 个版本、点版本可预览 Markdown 内容。
- **设置子视图**（浏览器已验证）：显示全部设置项；勾选并保存后 `.study/settings.json` 落盘（defaultIncludeAll=true）。
- **requestKey 幂等**：`createNode` 同一 requestKey 返回已建节点（服务端实现）。
- **节点重命名**：`ChatView` 节点条增加重命名按钮（prompt 输入，PATCH title）。
- **原生文件预览**（已验证）：Notes 子视图点“打开 Markdown” → 右侧栏打开 `note.md` 页签（原生 documentpreview，Markdown 渲染）。实现用 `dsh-util-workspace-path` 的 `fileAddressFor` + `ctx.sidebarRight.openResourceIn`；该 util 在官方 client 构建里是 INLINE_SAFE，已改为内联进本插件浏览器产物。
- **窄屏**（已验证）：720×800 视口下 Buddy 页可见、树卡片可读、页面无横向溢出、无报错；DSH 右侧栏在 <768px 自动全屏，页签栏已加 flex-wrap。
- **深色主题**（已验证）：`colorScheme: dark` 下 `.sb-page` 背景 `rgb(21,21,23)`、文字 `rgb(249,250,251)`，来自主题 token；无字面色。
- **树自动滚动**：切换节点/布局变化时把当前节点滚到可视区中心。
- **卸载清理**：注册均在 `ctx.effect`/`ctx.slots.inject` 内；新增 `clearStudyService` 在 host 卸载时清空模块级 service；`preset-service` 单测覆盖 provide/clear 对称。
- **多标签页**：UI 状态存 `study-buddy.ui.<sessionId>`（localStorage），多标签页最后写入胜出；不阻塞，记录为已知行为。
- 尚未验证：HMR 真实热重载（未在运行宿主触发插件热替换）；选文到节点的完整点击链（按钮已确认存在，引用进输入框未在真实多点操作中确认）。

---

## 历史：v0.1（2026-12-15，旧平面卡片布局，已被取代）

> 以下记录属于已被取代的 v0.1 布局（学习伴侣标签页 + 平面卡片地图 + 侧问弹窗）。保留作历史，不代表当前设计。

### v0.1 本地检查（当时通过）

- `pnpm check`（tsc --noEmit）：通过。
- `pnpm test`：9 个测试文件、25 个测试通过。
- `pnpm build`：通过。

### v0.1 隔离 profile 安装（当时通过）

- 专用 `DSH_HOME=/tmp/dsh-study-buddy-smoke-home`，`plugin-smoke` profile。
- `dsh plugin add link:<plugin-dir>` 成功；`--dump-config` 含 `study-buddy` 插件行。

### v0.1 隔离真实 Web 宿主（当时运行）

隔离 `DSH_HOME` + 源码 `apps/cli/lib/bin.js`，`--profile plugin-smoke --port 3197`；Playwright headless Chromium：侧问弹窗、卡片、side fork 线程、笔记 direct/agent、学习管理主面板均跑通；console/pageerror 为空。

### v0.1 未验证 / 已知限制

- 摘要/引用线程上下文包、子卡片只覆盖了部分单测。
- 窄屏与深色主题、卸载清理未做真实浏览器验证。

### 第二轮体验优化（2026-12-18，3098 隔离宿主真实浏览器验证）

- **树画布**：3098 实测根节点 `cursor: default`、无 role/tabindex、点击不跳转；工具栏含“侧问 / − 100% ＋ / 适应窗口 / 居中 / 刷新”；放大 100%→110%，适应窗口回 100%；**节点自由拖动** delta (60,80) 精确匹配；网格点阵底、主线 Tag、折叠徽标 `⌄1`。
- **树实时刷新**：订阅 `ctx.sessions.list`（running/updatedAt）+ 2.5s 可见页签轮询，回答完成/新节点自动更新（代码路径验证；3098 真实验证组织节点出现即由该刷新带出）。
- **设置页**：分区“学习模式（Study preset）/ AI 整理笔记 / 笔记模板 / 目录”；预设提示词 380 字默认真实显示；模板列表 5 个（direct.md.hbs、direct.html.hbs、note.md.hbs、note.html.hbs、prompt.md）可选中编辑、保存、重置。
- **“用 AI 整理”**：3098 实测 → 新建侧问节点「AI 整理笔记」（`kind:organize`、`agentPreset:study`、锚点主会话第 1 轮），自动切到侧问视图，composer 预填 192 字 organizePrompt，刷新后草稿仍在；**不自动发送**。子会话 header 实测 `agentPreset:"study"`、`origin:"side"`，权限 preset 为继承来的 `workspace-write`（不再强制 read-only）。
- **端到端工具链**：在上述节点发送整理提示词后，模型 8 秒内完成：页面可见 `study_read_tree` 与 `study_generate_note` 工具调用；`.study/notes/<mainSessionId>/<version>/` 新增 `note.md/note.html/source.md/meta.json`（mode:'agent'，includedCards 含追问节点）。模型生成的笔记覆盖主线第 1 轮与追问节点，带锚点链接。
- **笔记 UI**：顶部“生成笔记 / 用 AI 整理”、版本列表（时间 + mode Tag）、原生 `MarkdownText` 预览（取代 `<pre>`）；includeAll 改为生成时临时勾选。
- **测试/构建**：tsc 0 错误；vitest 8 文件 36 测试通过（新增 layout 偏移/自由拖动、settings 新默认与旧字段丢弃、templates 模板管理 3 测试）；pnpm build 通过（lib/client.js 114 kB）。
- **限制**：画布拖动与缩放等已自动化验证；深色下新画布与设置页仅沿用 token（未单独截图核对）；“用 AI 整理”在 3098 中产生了 2 个组织节点（两次测试各一次），均有会话保留。


### Study 模式工具补全（2026-12-18）

- 新增 5 个 Study preset 工具：`study_read_settings`（读全部设置 + 模板清单）、`study_update_settings`（改 presetPrompt/organizePrompt/templateDir/notesDir）、`study_read_template`、`study_update_template`（Handlebars 保存前校验）、`study_reset_template`。
- **修复主会话解析**：此前工具用当前会话 id 直接当 mainSessionId，在侧问节点里 `study_read_tree` 读到空树（0 提问），`study_generate_note` 甚至把笔记写到侧问自身的 session 目录。现在 Host 用 `resolveMainSessionId` 沿 `origin:side`/`parentSession` 追溯到主会话，所有树/设置/模板/笔记入口统一解析（service 的 readTreeView/createNode/updateNode/deleteNode/mainline/corpus/notes/settings/templates 均经 mainOf）。
- **3098 真实验证**：在组织节点里让模型依次调用 `study_read_settings`、`study_read_tree`、`study_read_template`、`study_update_settings`（改 organizePrompt 再改回）、`study_generate_note`；session 日志可见全部 tool/call；设置文件往返后与原值一致（organizePrompt 恢复、presetPrompt 380 字保留）。`study_read_tree` 返回的 corpus 含主线 1 轮 + 3 张有效追问卡（其中同批 organize 节点 2 张），确认能看到全部追问。
- 单测：新增 `tests/unit/main-session.test.ts`（3 测试：主会话自身、嵌套 side 链条、会话不存在回退），总 9 文件 39 测试通过。


### 选文引用精确跳回高亮（对齐 dsh-sidecar-conversation，2026-12-18）

- **根因**：新建侧问节点时 composer 里的「选文 · …」是原生 insertQuote 生成的引用文本（quote），不是结构化 reference chip；点击后整行闪一下（flashRows），并非精确选文。且捕获选文没有 textOffset，sourceSeq 用的是主会话最新轮（不准）。
- **对齐 sidecar 的实现**：
  - 新增 src/client/source-highlight.ts（移植 sidecar 的 renderedText/captureSourceSelection/sourceRange/createSourceHighlighter）：文本投影忽略按钮/隐藏节点/空白；选中时记录 textOffset；跳回时用 CSS Highlights（::highlight(study-buddy-reference)）精确高亮选文段，不支持时退回几何 overlay；整回合引用改为行闪烁。样式通过 head 注入（不依赖 BuddyPage 的 BUDDY_CSS）。
  - 新增 src/client/assistant-sources.ts：assistant-actions 组件把每条消息的 durable messageId/seq 和 resolverFromSnapshot（按 data-chat-flow-key/data-chat-node-key 查 Chat snapshot）注册到 shared 注册表；选文 overlay 用 assistantSelectionRow + captureSourceSelection 拿到真实 messageId/sourceSeq/sourceTurn/textOffset。
  - StudyReference 增加 sourceTurn；selection-actions 的「新建/追加/引用到主会话」都用同一份精确 reference；新建节点 anchor 的 seq 改为来源消息 seq。
  - **种子改为结构化 reference**：新建节点的 composer 不再 insertQuote，改由 pendingReference → insertReferenceForSession 插入 study-reference chip（点击触发 openReference → revealStudySource）。
  - revealStudySource 重写：sourceKind='selection' 时用 sourceRange(row, quote, textOffset) 定位（先按注册表 messageId 找行，回退按 sourceTurn 的 assistant 行）；turn 时整回合行高亮；来源在侧问节点时打开 Buddy 并定位该节点后在嵌入 Chat 中高亮；找不到时 toast。
- **3098 真实验证**（Playwright+Edge）：
  - 主会话选文「详细追问」→ 新节点 composer 出现 data-composer-chip="study-reference" 的 reference chip（不是 quote）。
  - 点击该 chip → CSS.highlights.get('study-buddy-reference').size === 1，高亮范围仅选中的那段文字（截图确认，主会话区域内），不是整行。
  - 侧问节点来源条「Fork 自第 N 轮 ↗」→ 精确高亮来源选文（高亮在点击后 300ms 内出现，size=1）。
- **测试**：新增 tests/client/source-highlight.test.tsx（jsdom：投影忽略按钮/空白、按 textOffset 解析 range、重复文本无 offset 拒绝、选区捕获带 offset），总 10 文件 42 测试通过；tsc 0 错误；build 通过。
- **限制**：仅 CSS Highlights 路径自动化验证（Chromium/Edge 支持）；Firefox/Safari 走几何 overlay 未单独测；3 秒后高亮自动消失（与 sidecar 一致）。


### 草稿 organizer 节点不在会话树显示（2026-12-18）

- 用户反馈「AI 整理笔记（空的、还没发送的）出现在会话树不合理」。修复：`TreeView.visibleTree` 恢复为隐藏**所有** `status === "draft"` 节点（之前为了 organize 节点保留了 `kind === "organize"` 例外）。organizer 节点在发送前只在“侧问”视图里存在，首次发送后 `deriveStatus` 变为 running/done 才出现在树中。
- 3098 实测：点「用 AI 整理」→ 侧问视图预填 prompt；切到会话树，没有待提问的 organizer 卡片（仍有 4 个已完成节点 + 主线节点）。

### 笔记只输出总结 + 自动迁移旧默认（2026-12-18）

- 改动：prompt.md / organizePrompt 改为只输出总结（无节点地图/节点 ID/锚点标记）；renderAnchors 默认 strip；renderAgentSource 去重复标题；corpus 跳过空节点与 organize 元节点；旧默认逐字匹配时自动换成新默认（用户改过的保留）。
- 单测：新增 tests/unit/note-anchors.test.ts、tests/unit/note-corpus.test.ts（共 52 测试通过）；tsc 0 错误；build 通过。
- 3098 实测：设置 API 返回的 organizePrompt 已是“只输出总结正文”，不含 [[turn:N]]；生成直接笔记后正文不含 [[turn|card]]、node_xxx、节点地图（cards=2，空草稿和 organize 节点都被排除）；prompt.md 读取时自动迁移为新版。

### 选文菜单按可见侧问显示 + 改名（2026-12-18）

- 用户反馈：右侧没有侧问时选文菜单仍显示“追加到当前侧问”，点了只 toast 报错“右侧没有激活的侧问”；“详细追问”改名“新建侧边追问”。
- 根因：`sideAskTarget.getActiveNode()` 是内存变量，只由 ChatView 挂载时 markActive，关闭 Buddy 页签/切到树/笔记/设置时不会清空。
- 改动：`active` 改为可订阅的 snapshot store（`subscribeActive`）；BuddyPage 用 `useTabInfo().tab.visible` + 当前子视图 + 激活节点统一计算“可见侧问”，仅在可见时 `markActive(nodeId, mainSessionId)`，卸载/不可见即清空；selection-overlay 与 assistant-actions 菜单用 `useSyncExternalStore` 订阅，无可见侧问时不渲染“追加到当前侧问”；选文菜单第二项改名“新建侧边追问”（ChatView/TreeView 空态文案同步）。
- 3098 实测：未打开 Buddy 时选文菜单为 `["新建侧边追问","引用到主会话"]`；在嵌入侧问里选文时菜单为 `["追加到当前侧问","新建侧边追问","引用到主会话"]`。tsc 0 错误；52 测试通过；build 通过。


### Study preset 不再移除标准工具 + 默认提示词改中文（2026-12-18）

- 用户反馈：会话切到 Study preset 时出现“工具已更新 · 新增 7 个，移除 32 个”；默认 Study 提示词是英文。
- 根因：`agent-preset` 无继承机制，`presets/study.patch.yml` 只声明了 Study 内容插件一行；`DEFAULT_STUDY_PROMPT` 为英文。
- 改动：`presets/study.patch.yml` 完整复制官方 `standard.patch.yml` 的 25 行（persona、agent-instructions、time-context、bash/pwsh、fs、fs-search、jobs、schedule、skill、goal、plan-mode、compaction、delegation、ask-user、todo、web、cordis、present、document、plugin-manager/market），persona 改为中文，末尾追加 `dsh-study-buddy/preset`；`DEFAULT_STUDY_PROMPT` 改中文并加“先 study_read_tree 再 study_generate_note”；旧英文默认逐字匹配时自动迁移（`LEGACY_STUDY_PROMPT`），用户自定义保留；`package.json` 的 `files` 补上 `presets/study.patch.yml`。
- 单测：`tests/unit/study-preset.test.ts`（校验标准行与中文 persona）、`tests/unit/settings.test.ts` 与 `tests/unit/preset-prompt.test.ts` 加迁移用例；总计 14 文件 57 测试通过；tsc 0 错误；build 通过。
- 3098 真实验证（Playwright + Edge）：在“笔记”页点“用 AI 整理”新开 organizer 节点并发送“请只回复：ok”；session 日志 `session-fbf14335…` 的 `request/header` 工具数 32 → 39，**removed = []**，added 恰为 7 个 `study_*` 工具；`system/message` 含中文 persona 与中文 Study 提示词；UI 里“工具已更新”只显示新增、不显示“移除”。
- 迁移：3098 工作区 `.study/settings.json` 里旧的英文 `presetPrompt` 在读取时返回新中文默认（未改写文件）；用户改过的提示词保持不变。

### 会话树与侧问七项体验修复（D23，2026-12-18）

- 本地检查：`pnpm check` 0 错误；`pnpm test` 19 文件 89 测试通过（新增 time/node-title/titles/selection-menu/viewport 单测）；`pnpm build` 通过。
- 树视口（3098，Playwright + Edge，1440×900）：`.sb-tree-canvas` computed `matrix(0.6, 0, 0, 0.6, 24, 104.6)`，普通滚轮 `wheel(0,120)` 后 `translate` 的 y 59→179 等比例平移有效；点“缩小”连续 12 次停在 `60%`（最小 0.6）；“放大”到 60%+；节点卡片拖拽一次产生 offset `{x:100,y:66.67}`、左侧 x 990→1050，“恢复默认布局”后 offsets 清空、卡片回 x 990、视口重新 fit。
- 会话树卡片：11→33 个节点时 fit 自动落到最小 60%，全部卡片时间（`MM-DD HH:mm` 或当天 `HH:mm`）可见，organize 卡片 `data-organize=true`、边框 `rgb(245,158,11)`、带“笔记”Tag；工具栏含“恢复默认布局”。旧节点的“第 N 轮的侧问”标题已在树上消失（`legacyRound=0`），旧的选文片段 `node.title` 按合成标题识别后显示自身 `session/title`（如“1. 昇腾全系显卡 各个 卡 和 Nvdia 的对比是如何”）。
- 节点管理移到树：卡片操作菜单项为 `重命名/取消收入/删除节点`；重命名把 `node.title` 与显示标题改为“验证改名节点”并同步 `session/title`（`source.kind=user`），取消收入后 `included:false`，恢复原值成功；根节点无操作菜单；Chat 不再有 `.sb-nodebar`。
- 原生标题生成：新节点初始 display 为“侧问”；在侧问 composer 发送“一句话说明 HBM 为什么卡住昇腾的产能”后，树节点显示模型标题“HBM为何制约昇腾产能”，其 session 日志新增 `session/title {title:"HBM为何制约昇腾产能",source:{kind:"user"}}`（位于继承切点之后）。
- Chat 顶部两行：`.sb-source` 高 31px、`.sb-path` 高 32px，来源条不再出现“暂无新增回合”，路径条单行（`昇腾显卡供不应求原因 › … › 怎么调度？ › 一句话辨析NPU与GPU  ‹ 2/2 ›`）。
- 侧问内选文菜单：真实拖选 embedded 助手行得到 `["追加到当前侧问","新建侧边追问"]`（无“引用到主会话”）；主会话助手行拖选得到 `["追加到当前侧问","新建侧边追问","引用到主会话"]`。
- 全屏深级追问：四级/五级节点打开全屏后，前序回合 `data-actions-reveal=hover` 的 action 行 opacity 强制为 1、最后回合为 `always/opacity 1`；点击前序回合“侧问这个回合”出现 `["追加到当前侧问","从此回合新建侧问"]`，选择后节点数 35→36，新节点深度 5、anchor `{kind:"turn",turn:10,seq:113}`；全程无 console/pageerror。
- 说明：以上均为 3098 隔离宿主实测；树里现有数据是之前的测试节点，故未对旧数据做手动清理。

### 会话树按回合展开 + 语料层级与完整 Markdown HTML（D24，2026-12-18）

- 本地检查：`pnpm check` 0 错误；`pnpm test` 21 文件 109 测试通过（新增 `markdown.test.ts`、`note-render.test.ts`，扩展 `layout.test.ts`/`corpus.test.ts`/`note-corpus.test.ts`）；`pnpm build` 通过（marked 16.4.2 作为 Host 运行时依赖外置，client 包不含 marked）。
- 会话树回合行（3098，Playwright + Edge，1440×900）：12 张可见卡片、7 个回合行（`第 1/2/3/4/5/8/9 轮`，无可见子节点的回合不显示）；行宽 29px（缩放 0.6 下，设计宽 48），每行 `title` 为该回合问题摘要；行几何夹在父卡片右边与子列左边之间（如 `parentRight=1431 → rowX=1434..1463 → childLeft=1465`）；SVG 连线 26 条（每行一条卡片→回合行 + 每个子节点一条回合行→子节点）。折叠一个有子节点的卡片，可见卡片 12→11、回合行 7→6；再展开恢复 12/7。全程无 console/pageerror。
- 回合行数据：`StudyNodeView.ownTurns` 由 Host 从节点 `ownEvents`（继承切点之后）提取，侧问节点沿用全局轮号（如 `第 5 轮 · 可以详细举个例子吗？`、`第 8 轮 · > 通用与专用的具体差别…`），不落盘。
- 笔记模板迁移与层级（3098）：删除 3098 工作区的旧 `direct.md.hbs`/`direct.html.hbs`/`note.html.hbs` 后重新点“生成笔记”，模板按新内置重新播种；此前保留旧模板时逐字匹配也会自动迁移（单测覆盖）。生成的 `note.md` 中主线 `## 第 1..4 轮` 下按 `anchor.turn` 挂顶层追问，嵌套追问按 `parentNodeId` 递归：`#### 追问：可以详细举个例子吗？` → `##### 追问：为什么叫 npu` → `###### 追问：怎么调度？` / `###### 追问：一句话辨析NPU与GPU`（树里 3 个嵌套卡片均挂到父追问下，未误挂主线）。
- 语料结构（3098 生成版本 `corpus.json`）：主线 4 轮 + 8 张卡片、其中 3 张带 `parentNodeId`/`parentTitle`（`node_8062d10`→`node_5ed9296`、`node_7c3b999`→`node_8062d10`、`node_3e7229d`→`node_7c3b999`）；语料 JSON 约 189 KB，未触发 512 KB 截断（`truncated` 与 `warnings` 均无）；截断策略由单测覆盖（先丢最早主线轮次、至少保 1 轮；再按树序末尾连子树丢卡片；再对最长文本减半至 200 字下限，并生成中文 `warnings`）。
- 笔记 HTML（3098 生成版本）：在 Edge 打开 `note.html`，18 个 `<table>`（`border-collapse: collapse`）、6 个 `<pre>`、342 个 `<strong>`、58 个 `<ul>`、9 个 `<ol>`、8 个 `.card`（其中 3 个嵌套 `.card .card`：标题“为什么叫 npu / 怎么调度？ / 一句话辨析NPU与GPU”）、0 个 `<script>`；`javascript:` 链接未出现在 `href`；单文件内联样式含深色模式与打印规则。
- 笔记 UI：在“笔记”子视图点“生成笔记”成功（无 `.sb-error`/`.sb-warning`，预览含第 1 轮与追问）；设置页的 organizePrompt 返回新默认且含 `study_read_tree`，旧 `prompt.md`/模板逐字迁移由单测覆盖。
- 已知：3098 工作区里旧测试节点仍在；为让新模板重新播种，删除了 3098 的 3 个旧模板文件（未动用户日常 `~/.dsh`）。

### 会话树默认折叠 + 回合展开（D25，2026-12-18）

- 本地检查：`pnpm check` 0 错误；`pnpm test` 22 文件 114 测试通过（新增 `tests/unit/collapse.test.ts` 3 项、`viewport` 增加 `revealViewport` 2 项）；`pnpm build` 通过。
- 3098 实测（Playwright + Edge，1440×900；先清掉该会话的 `study-buddy.ui.*` 与 `study-buddy.tree.*` 本地状态）：
  - 首次进入会话树：可见卡片 1（根），回合行 0，根卡片折叠徽标 `22`，localStorage `expanded: []`；默认全部折叠。
  - 点根卡片“展开子节点”：可见卡片 9、回合行 4（`第 1/2/3/4 轮`），子卡片带折叠徽标；`expanded: ["node_root"]`；再点折叠恢复 1 卡 0 行。
  - 展开根后再展开一个有子节点的子卡片：卡片 10、回合行 5（新增 `第 5 轮`），`expanded` 含根与该子节点；折叠节点时其回合行与子节点一起隐藏。
  - 点一个子卡片进入侧问对话再切回会话树：自动回到该节点祖先路径（根展开，9 卡 4 回合行，`expanded: ["node_root"]`）。
  - 深级节点：把 `activeNodeId` 设为四级节点并保留旧 `collapsed: ["node_root"]` 键，进入树后 `expanded` 为 4 个祖先（根→`node_5ed92967`→`node_8062d10a`→`node_7c3b9997`）、12 张卡片、7 个回合行、当前节点高亮可见；旧 `collapsed` 键被忽略。
  - 展开后自动最小平移：根展开后视口 `translate(195.5px, 311px)` → `translate(127px, 0px)`，9 张卡片中 7 张完整落入视口（其余 2 张超出，可继续滚轮/拖动）。全程无 console/pageerror。
- 修复：根卡片此前带 `aria-disabled="true"` 导致其中的“展开/折叠”子按钮在自动化与辅助技术下被视为禁用；移除根卡片的 `aria-disabled`（根仍无 role/tabindex/onClick，不可点）。
- 前次讨论 5 项回归：D24 已实现并有单测/3098 验证（语料 `parentNodeId/parentTitle`、HTML 完整 Markdown、直接模板嵌套归属、512 KB 截断与 warnings、提示词先 `study_read_tree`）；本次 `pnpm test` 再跑全部通过。

### 会话树主线按轮次节点展开（D26，2026-12-19）

- 本地检查：`pnpm check` 0 错误；`pnpm test` 22 文件 116 测试通过（更新 `layout.test.ts` 为 D26 轮次节点 8 项、`collapse.test.ts` 增加虚拟轮次路径 1 项、`corpus.test.ts` 断言 `ownTurns.seq`）；`pnpm build` 通过。
- 3098 实测（Playwright + Edge，1440×900；先清掉该会话的 `study-buddy.*` localStorage）：
  - 初始仍只显示根卡片（1 卡、0 轮次节点、0 回合行）；点根卡片展开后出现 4 个轮次节点（`第 1/2/3/4 轮`），尺寸 208×72，query 直接显示（如“为什么华为昇腾显卡供不应求？”），`title` 为完整“第 N 轮 · 问题”，每张节点含子卡数徽标（1/2/1/4）与右上角跳转入口 `↗`；无侧问的轮次也会显示（由数据含无子节点轮次时的单测覆盖）；`expanded: ["node_root"]`。
  - 点第 4 轮节点展开：可见卡片 1→5、轮次节点保持 4、`expanded` 变为 `["node_root","node_root#4"]`，新增卡片为该轮的 4 张侧问卡；再点第 4 轮收起：卡片回到 1、`node_root#4` 从 `expanded` 移除。
  - 展开后的侧问节点内部仍按 D24 显示回合行：展开“可以详细举个例子吗？”后出现 `第 5 轮` 回合行（`title` 为“第 5 轮 · 可以详细举个例子吗？”），侧问层没有新增轮次节点列。
  - 路径自动展开：预设 `activeNodeId=node_3e7229d9…`（四级侧问节点）与空 `expanded` 进入树，`expanded` 自动补全为 `["node_root","node_root#4","node_5ed92967…","node_8062d10a…","node_7c3b9997…"]`，可见 8 张卡片、4 个轮次节点（仅第 4 轮 `open=true`）、3 个侧问层回合行，当前节点高亮且视口平移可见。
  - 跳回主会话：点第 2 轮节点的 `↗` 入口后，主会话对话表面出现 6 个 `data-chat-turn=2` 节点（用户与助手回合行），无报错；定位走 `StudyReference{sourceTurn:2, sourceSeq:2 轮 turn/start 的 seq, sourceKind:'turn'}`。
  - 全程 console error / pageerror 为空。
- 说明：3098 里旧测试节点仍在；轮次节点为客户端派生视图，未改动 `.study/trees/*.json` 与会话语料。
