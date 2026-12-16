# 03 · 架构与 DSH 集成

> 目标 DSH `0.3.0-rc.2`，公开接口 pre-stable，实现前重核。最终形态 D19：主会话留在中间原生对话；Study Buddy 是右侧栏统一功能页（guide 目录入口），含 侧问对话/会话树/笔记/设置 四子视图；另有专用 study preset + 笔记工具。

## 1. 总体形状

```text
浏览器 (Client)
  ├─ 原生 Chat 内注入：conversation.chat.assistant-actions / selection-actions（侧问入口）
  ├─ 右侧栏 Buddy 页签（sidebar.right.pane.tab，session scope，guide 目录入口）
  │    └─ BuddyPage：侧问对话 / 会话树 / 笔记 / 设置 四子视图
  │         侧问对话：SessionProvider + conversation.content embedded + 来源条 + 路径条
  │         会话树：横向树 + SVG 连线
  │         笔记：版本/生成/导出（预览走原生文件预览）
  │         设置：preset prompt/模板/范围/只读/目录（configForms）
  └─ 专用 preset 'study'：system prompt 分区 + study_generate_note 工具
         ▲ /study-buddy/v1/*（树/笔记数据走 HTTP；会话内容走 DSH 原生绑定）
         ▼
Host (Node)
  ├─ HTTP 路由 /study-buddy/v1/*（webServer 前缀路由 + loopback/Host/Origin 校验）
  ├─ StudyService：会话树元数据、笔记生成（直接模板 / agent）
  ├─ 节点会话：插件自建嵌套 fork（agents.create + buildForkSeed，origin='side'）
  ├─ 笔记工具：ctx.tools.register(study_generate_note)，preset 内可调用
  ├─ system prompt：ctx.systemPrompt.section('study-buddy')
  ├─ 会话读取：sessionQuery.observeSession / readTitle
  └─ 可选 llm 调用（ctx.get('llm') + agentDefaultModel）做讲义化
         ▼
工作区 <workspace>/.study/（trees/、templates/、notes/）
         ▼
DSH 会话存储：根会话、各节点会话
```

## 2. 为什么 Host 计算、Client 渲染

- 节点会话创建（fork）只能在 Host：`agents.create`/`sessionController` 是 Host 服务。
- 读会话事件/最终回答需完整事件；冷会话不在 Client 内存，由 Host `sessionQuery.observeSession`/`readTitle` 提供。
- 生成笔记涉及文件与模板，在 Host 完成；工具执行也在 Host。
- 三层：Host 服务方法 + 薄 HTTP 路由 + Client 视图；共享协议类型放 `src/contract/`（纯类型）。

## 3. DSH 扩展点清单（已核对）

| 需求 | 扩展点（0.3.0-rc.2） | 用法 |
| --- | --- | --- |
| 侧问入口 | `conversation.chat.assistant-actions` / `selection-actions` | 回答操作行 / 选文浮条 |
| 右侧 Buddy 页签 | `sidebarRightTabs.register`（含 `guide[]` 入口胶囊）+ `slots.register({name:'sidebar.right.pane.tab',key:'study-buddy'})` | 参考 sidecar `native-sidebar.tsx` 与 `SidebarRightTabDefinition.guide` |
| 页签标题 | `sidebar.right.pane.tab.title`（keyed） | 动态标题 |
| 节点原生对话 | `SessionProvider` + `renderFactorySlot('conversation.content',{variant:'embedded'})` + `views=ChatView` | 参考 sidecar；embedded 自带 composer |
| 会话保留 | `ctx.sessions.retain(id,{source:'studyBuddy',facets:{conversation:true}})` | `SessionReferenceSourceMap` 加 `studyBuddy` |
| 继承历史折叠 | `ctx.uiConversation.binding(ref.binding).setInheritedHistoryFolded(true)` | fork 子节点折叠；释放恢复 |
| 输入预填 | `ctx.conversation.input.requestDraftInitialization` / `insertQuote` / `insertReference` | 选文预填，不自动发送 |
| 节点嵌套 fork | `ctx.agents.create` + `buildForkSeed` | 绕开公开 fork 对 side 源限制，D14 |
| 设置持久化 | `configForms` | 设置子视图读写 |
| 专用 preset | `@deepseek-ai/dsh-agent-preset`（`ctx.agentPresets.register`） | id `study`；挂 prompt 分区 + 工具 |
| 笔记工具 | `ctx.tools.register(defineTool(...))` | `study_generate_note`，参考 tool-session-query |
| system prompt | `ctx.systemPrompt.section({name,order,text})` | 学习导向指令 |
| 主会话行标记（可选） | `sidebar.session.row.trailing` | “有侧问树”图标 |
| 笔记预览 | 原生 `ui-sidebar-files` / `ui-sidebar-documentpreview` | 生成后用原生预览打开 |

## 4. Host 与 Client 的依赖边界

- Host 入口 `src/index.ts`：`name`、`inject`（`webServer`、`sessionController`、`sessionQuery`、`workspaceRegistry`、`agents`、`tools`、`systemPrompt`、`permissionPresets` 等），可选服务用 `ctx.get`。
- Client 入口 `src/client/index.tsx`：`inject`（`slots`、`locale`、`sessions`、`uiConversation`、`conversation`、`sidebarRight`、`sidebarRightTabs`、`configForms` 等），注册在 `ctx.effect`/`ctx.slots.inject` 中并卸载撤销。
- Host 与 Client 不互导 Node 专属模块；共享类型在 `src/contract/`。客户端不写磁盘、不读别人 DOM/样式。
- 树连线坐标只度量本插件节点卡片（`getBoundingClientRect` 相对树容器）；`ResizeObserver`+scroll 监听卸载移除。

## 5. 槽位策略

- Buddy 页签、侧问入口、设置持久化都用现有公开槽位/服务；不声明全局子槽位。
- 若未来要支持其他插件往树/笔记加面板，再声明子槽位。

## 6. 安全与隐私

- HTTP 路由默认要求 DSH 认证 + loopback/host/origin 校验 + JSON content-type 校验。
- 路径参数解析为相对工作区根；拒绝 `..` 逃逸与符号链接越界；只读写 `.study/` 与生成目录。
- 侧问问答属用户会话数据，不发送到已配置模型提供方以外；agent 路径只走 DSH 已配置 LLM 路由。
- 笔记工具只在 study preset 内注册（普通会话用 Buddy 笔记子视图）。
- 模板渲染默认转义 HTML；HTML 导出无远程脚本、无 CDN。

## 7. 性能

- 会话事件按需读取，不订阅 `session/event` 全量扫描。
- 树连线只对可见节点计算；`requestAnimationFrame` 合并滚动。
- 目录/笔记读取按需。

## 8. 兼容性

- `engines.dsh: ^0.3.0-rc.2`；`peerDependencies` 声明 cordis 与 react。
- Client 模块走 `window.__ModuleLoader__` 的 `require`（tsdown `deps.neverBundle`），不引入重复 React。
- 升级检查见 dsh-upgrade-plugin 技能。