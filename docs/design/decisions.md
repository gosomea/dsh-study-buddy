# 设计决定记录

> 状态：设计阶段。已定项是 v0.1 的实现依据；待定项需在实现前确认（用户确认或 spike 结论）。新的决定追加在末尾，不删除旧记录。

## 已定

### D1. 命名与目录：`dsh-study-buddy` / docs/design 先行

包名 `dsh-study-buddy`，插件行 id `study-buddy`，视图 id `study-companion`，主面板 id `study-manager`。设计文档在 `docs/design/`，设计图在 `docs/design/assets/`。

### D2. 学习伴侣是当前会话的一个视图标签页

注册到 `conversation.view`（与 对话 / 轨迹 / 统计 并列），跟随当前会话切换。标签页内左侧是对话区域，右侧是地图 / 笔记。

### D3. 学习管理是全局主面板

通过 `sidebar.panellist` 入口 + `main` 主面板（key `study-manager`）提供，不随会话切换。内容是真实目录树 + 学习项目节点；勾选一个或多个目录后新建学习项目。

### D4. 一个学习项目 = 一个学习内容

项目归属一个目录（`ownerDir`，项目节点显示在它下面），可关联多个来源目录（`sourceDirs` 只读）；同一目录可挂多个项目；项目通常绑定一个主会话。

### D5. 侧问线程默认 fork 到锚定轮次

默认 `contextMode: 'fork'`，在锚定轮次末尾（`turn/end` 的 seq）fork；可改为摘要线程（`summary`）或引用线程（`reference`）。锚点与卡片结构不随模式变化。

### D6. 追问不产生新连线

卡片内继续追问只是线程序列追加；只有从卡片内某条消息“再侧问”才生成子卡片（锚点在那个消息上）。子卡片用引用线程，避免 DSH 不接受 side 源 fork 的限制。

### D7. 笔记生成有两条路径，默认无 agent

- **直接路径（默认）**：StudyCorpus → 模板（Handlebars）→ `note.md`/`note.html`，不需要模型。
- **agent 路径（可选）**：StudyCorpus + `prompt.md` → `study-note` 预设 → 带锚点的讲稿源文本 → 同一套模板渲染。
- 两条路径共用 StudyCorpus 与版本目录；每次生成写新版本，不覆盖旧版本。

### D8. 锚点与元数据存工作区 `.study/`

StudyMap、项目、笔记版本元数据存工作区 `.study/`（相对路径），不写入 Session 事件类型，也不修改主会话。Session 日志仍是问答内容的事实来源。

### D9. 侧问问答属于独立会话，不影响主线

主线 Session 日志不会被侧问写入；侧问线程使用 DSH 会话机制（可重试、可历史、可继续追问）。

## 已定（实现阶段追加）

### D10. 学习伴侣左栏不嵌入原生对话（2026-12-15，用户确认走推荐方案）

- DSH 的 `conversation.view` 与外层 composer 共享一个 `conversation.content`，在视图内再嵌原生 Chat 会出现双输入框（G1）。
- 因此学习伴侣左栏改为**只读主线轮次列表**：每个轮次显示问题与最终文本回答，可展开。完整对话与输入仍留在“对话”标签页。
- 左栏与右栏共用一次 `GET /mainline/:sessionId` 响应；点击轮次联动右栏高亮对应卡片。
- `CompanionView` 不调用 `renderFactorySlot('conversation.content')`；这条约束写进代码注释，避免后续误改回嵌入方案。

### D11. 首层侧问线程用 side fork，卡片状态从线程日志推导

- 首层侧问（`contextMode: 'fork'`）用 `sessionController.fork({ atSeq, origin: 'side' })`：沿用 DSH 侧问语义，默认不出现在会话列表、不污染主线。
- 卡片状态不再只信 `map.json`：读取线程时按最后一条人类提问、最后一条助手回答与 `turn/end.reason` 推导 `running/done/failed/stopped`，变化时回写。
- 子卡片（`anchor.kind === 'card-message'`）固定用 `reference` 线程：DSH 拒绝以 side 会话为 fork 源（G4）。
- 摘要/引用线程用 `sessionController.create({ cwd })` 新建普通会话，首条消息带上下文包。

## 待定（实现阶段追加）

- Q2（G4/侧栏可见性）：side fork 线程直接不出现在会话列表；是否需要“在右侧边栏打开线程”或“迁移为普通会话”的操作？v0.1 仅在地图卡片内阅读线程。
- Q3：项目归属目录在创建后是否允许移动；项目删除的默认行为（保留会话与文件只解绑）是否符合预期。v0.1 实现为：删除项目仅从 `projects.json` 移除记录，会话与笔记保留。
- Q4：模板引擎选 Handlebars 还是其他（Eta/Nunjucks/无引擎的 JS 函数模板）？HTML 导出是否需要内嵌交互脚本。
- Q5：学习管理中的“来源目录”除了作为只读引用，是否影响笔记保存位置 / 目录树搜索范围。
- Q6：笔记生成范围：默认“只纳入已收入卡片”还是“全部卡片”；草稿是否默认收入。
- Q7：是否需要独立安装脚本把插件 icon/模板复制到工作区；模板首次复制时机（首次打开学习伴侣 / 首次生成）。
- Q8：多工作区支持：只支持当前工作区，还是列表合并多个工作区。