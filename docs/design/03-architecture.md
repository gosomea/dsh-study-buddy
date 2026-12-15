# 03 · 架构与 DSH 集成

> 目标 DSH 版本：`0.3.0-rc.2`（本机 profile 与相邻 checkout 一致）。DSH 公开接口处于 pre-stable；实现前对下面列出的槽位、服务和方法做一次只读核对。

## 1. 总体形状

```text
浏览器 (Client)
  ├─ 会话视图标签页 "学习伴侣"  conversation.view / id=study-companion
  │    ├─ 左栏：原生 Chat（复用 conversation.content 工厂，views=chat）
  │    └─ 右栏：学习地图 / 笔记（插件内 React 组件）
  ├─ 回答操作 "侧问"          conversation.chat.assistant-actions
  ├─ 选中操作 "引用并侧问"     conversation.chat.selection-actions
  └─ 全局主面板 "学习管理"     sidebar.panellist + main / key=study-manager
         ▲ 读取项目/地图快照，调用 Host HTTP 接口
         ▼
Host (Node)
  ├─ 插件 HTTP 路由 /study-buddy/v1/*  （WebServer，loopback + same-origin 校验）
  ├─ StudyService：项目、地图元数据、生成笔记（直接/agent）
  ├─ 侧问线程创建：sessionController.fork(atSeq) / create（摘要线程）
  ├─ 读取会话：sessionQuery / sessionProjections（turnOutline 等）
  ├─ 模板引擎渲染 MD/HTML（无模型）
  └─ 可选调用 llm 或独立会话执行 agent 讲义化（经可编辑 prompt 预设）
         ▼
工作区文件系统 <workspace>/.study/  （projects.json、maps/、templates/、notes/）
         ▼
DSH 会话存储：主线 Session、侧问线程 Session（origin='side' 或独立）
```

## 2. 为什么 Host 计算、Client 渲染

- 侧问线程的创建（fork/create）只能发生在 Host：`sessionController.fork` / `create` + `prompt` 都是 Host 服务（见 `packages/api/session-controller`）。
- 读取主线轮次与最终回答需要完整事件，且冷会话可能不在 Client 内存：由 Host 用 `sessionQuery.observeSession` / `readSession` 和 `turnOutline` 投影提供数据。
- 生成笔记涉及文件与模板：在 Host 完成；Client 只预览、下载与触发。
- 因此插件采用 **Host 服务方法 + 薄 HTTP 路由 + Client 视图** 三层。Host 与 Client 的共同协议类型放 `src/contract/`（纯类型、无 Node 依赖），与 dsh-sidecar-conversation、dsh-godot-ai 等外部插件一致。

## 3. DSH 扩展点清单

| 需求 | 扩展点（0.3.0-rc.2） | 说明 |
| --- | --- | --- |
| 学习伴侣标签页 | `conversation.view`（list/session） | 注册 id `study-companion`；与 chat/trajectory 并列。路由：视图从 `conversation.view` 收到 `viewRequest` / `openView` / `completeViewRequest` |
| 侧问按钮 | `conversation.chat.assistant-actions`（list/session） | 仅对已完成回答显示；回调切到学习伴侣并创建草稿卡片 |
| 选中文字侧问 | `conversation.chat.selection-actions`（list/session） | 与内置 message-quotes 的“引用”一起出现在选中操作条；拿到选中文本作为引用句 |
| 学习管理面板 | `sidebar.panellist`（list/root）+ `main`（keyed/root） | 面板 id 与 main key 同为 `study-manager`；通过 `ctx.layout.selectPanel('study-manager')` 打开 |
| 打开/切到学习伴侣 | `ctx.uiConversation` 视图选择（参考 ui-chat 的 openView） | 需要核实一个直接从插件触发视图切换的公开方法；备选：切换面板后在标签页内用本地状态打开 |
| 主线轮次列表 | `turnOutline` 投影（`session-turn-outline`）或 Host 读取后折叠 | 客户端通过 `useProjection`/选择器或 Host API 获取；不自己扫全部事件 |
| 侧问线程 | `sessionController.fork({sessionId, atSeq, origin?})` / `create` / `prompt` | fork 对 `origin:'side'` 会拒绝再 fork；普通侧问默认 fork 到锚定轮次末尾 |
| 读取目录树 | Client `remote.workspaceFiles.list(sessionId,path,signal)` 或 Host `fs` | 支持目录与文件；目录懒加载；只显示目录（文件可折叠或隐藏） |
| 选择工作区 | `useWorkspaces` / `ctx.workspaces` | 学习管理需要工作区根路径；多工作区时顶部切换 |
| 打开侧问线程 | `ctx.uiWorkspace.openSession(id)` 或在主窗口打开 | “在主窗口打开线程”操作 |
| 客户端↔Host | `WebServer.register` 前缀路由 + fetch（参考 sidecar） | 带鉴权规则与同源/loopback 校验；或在本 DSH 版本支持的 `remote` 命名空间注册（需核实 typert 动态注册外部插件的方法） |

> 另一条路：如果当前 DSH 版本允许外部插件注册 `remote` 命名空间（typert），可优先使用它代替 HTTP 路由，获得类型化与统一鉴权。外部插件样例（sidecar、opencode-go、godot）普遍用 `webServer.register` + fetch，所以 v0.1 先走已验证的路。

## 4. Host 与 Client 的依赖边界

- 插件包声明 `dsh.bundle.patch` 与 `dsh.client`（`platform: web`）。
- Host 入口 `src/index.ts`：`name`、`inject`（`webServer`、`sessionController`、`sessions`、`sessionQuery`、`workspaceRegistry` 等，按需；可选服务用 `ctx.get`）、`Config`（模板目录、生成模型等）、`apply(ctx)`。
- Client 入口 `src/client/index.tsx`：`inject`（`slots`、`locale`、`sessions`、`uiConversation`、`uiWorkspace`、`layout`、`remote`...），所有注册在 `ctx.effect`/`ctx.slots.inject` 中并在卸载时撤销。
- **Host 与 Client 的代码不得互相导入 Node 专属模块**；共享类型在 `src/contract/`。客户端不直接写磁盘；不读别人的 DOM 与样式。

## 5. 可能的新增槽位（仅在现有槽位不够时）

现有槽位无法容纳时优先使用已有槽位的最小组合；必要时由插件声明自己的子槽位：

- 在“学习伴侣”视图组件内部不需要注册到全局槽位：它本身就渲染 React 子树；子组件用 props/局部状态即可。这样避免给全局 `SlotMap` 增加污染。
- 若后续需要其他插件往学习伴侣里加内容（如“复习记录”），再声明 `study.companion.panel` 之类的子槽位。v0.1 不声明。

## 6. 安全与隐私

- 所有 HTTP 路由默认要求 DSH 的认证（与 `webServer` 默认一致）；额外做 loopback/host/origin 校验（参考 sidecar 的 `request-trust.ts`），并校验 `content-type`。
- 路径参数一律解析为相对工作区根的路径；拒绝 `..` 逃逸与符号链接越界；只读写 `.study/` 与实际生成目录。
- 侧问问答属于用户自己的会话数据：不发送到除已配置模型提供方以外的任何地方；agent 路径只通过 DSH 已配置的 LLM 路由调用。
- 模板渲染默认转义 HTML；原始 HTML 支持关闭或显式白名单。
- HTML 导出文件：无远程脚本、无 CDN；内联资源；CSP meta 限制为 `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'`（若内嵌交互脚本）。不把网络请求放进导出文件。

## 7. 性能

- 主线轮次：由投影提供，增量；Client 不订阅 `session/event` 后全量扫描。
- 侧问线程：不轮询；通过会话列表/投影订阅或 SSE/事件流获取更新；卡片摘要由 Host 折叠计算，Client 仅渲染。
- 旧轮次/旧侧问：分页加载；地图按可见区域渲染卡片与连线，大量卡片时虚拟化。
- 文件读取：目录树懒加载；笔记预览按需读取。

## 8. 兼容性

- 外部插件依赖最终会装在 profile 的 `node_modules`；DSH 的 Host 包解析由部署提供。`peerDependencies` 声明支持范围（建议 `0.3.0-rc.2` 起步，使用 `engines.dsh` 或 peer 范围）；`devDependencies` 固定到 `0.3.0-rc.2` 用于类型检查与构建。
- Client 需要的模块（react、react/jsx-runtime、cordis、ui-slots 等）走 `window.__ModuleLoader__` 的 `require`（由 tsdown 的 `dsh.client.external` / neverBundle 规则处理）；不要引入重复的 React。
- 版本升级检查：见 dsh-upgrade-plugin 技能。
