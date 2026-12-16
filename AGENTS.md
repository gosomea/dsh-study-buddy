# AGENTS.md — dsh-study-buddy 开发约定

本文件是本插件仓库内 AI coding agent 的权威入口。中文知识内容优先简体中文。

## 项目定位

`dsh-study-buddy` 是 DeepSeek Harness 的学习插件：在任意会话里侧问出会话树，沿树追问任意深度，并生成 Markdown/HTML 笔记。**最终形态（D19）**：主会话留在中间原生对话；Study Buddy 是右侧栏的一个功能入口（guide 目录胶囊），点进去是统一功能页，含 侧问对话 / 会话树 / 笔记 / 设置 四子视图。无项目概念、不建主面板、不换左侧栏。目标 DSH `0.3.0-rc.2`。

## 设计先行

- **先设计、后代码。** 任何信息架构/交互/数据模型变更，先改 `docs/design/` 并经用户确认，再改实现。
- 权威文档：
  - 决定：`docs/design/decisions.md`（新决定追加末尾，不删旧记录；被取代的注明取代编号）。
  - 交互：`docs/design/02-ux.md`；组件级规格：`docs/design/09-ui-spec.md`。
  - 数据模型：`docs/design/04-data-model.md`（StudyTree v2 / StudyNode，无项目）。
- 关键约束：
  - **DSH 公开 `sessionController.fork({origin:'side'})` 拒绝以 side 会话为源**；任意深度子节点走插件自建 fork（`agents.create`+`buildForkSeed`），**必须先做隔离宿主 spike**（D14、07-gaps G4/G10）。
  - 侧问节点 `origin:'side'`，DSH 侧栏 `sessionVisible` 过滤 side，不进左侧列表。
  - 右侧 Buddy 页签：`sidebarRightTabs.register`（含 `guide[]` 入口胶囊）+ `slots.register({name:'sidebar.right.pane.tab',key:'study-buddy'})`（参考 sidecar）。
  - 设置纳入 Buddy 功能页“设置”子视图，`configForms` 持久化（不占全局 settings.section）。
  - 专用 study preset（`ctx.agentPresets.register`）+ `study_generate_note` 工具（`ctx.tools.register`），D18；注册机制与工具作用域需 spike（Q10/Q11、G12/G13）。

## 目录与模块边界

- `src/contract/`：纯类型，Host 与 Client 共享，无 Node/浏览器专属导入。
- `src/core/`：与 DSH 无关的领域逻辑（corpus/store/templates/note/tree），可独立单测，只被 Host 导入。
- `src/host/`：DSH Host 适配层（service/routes/sessions/workspace/agent/tool/preset）。
- `src/client/`：DSH Client 插件（React）。Client 不导入 `node:fs`/`node:path`。

## DSH 集成约定

- 不注册主面板、不注册 `conversation.view`、不替换左侧栏。
- 侧问对话：Buddy 功能页内 `SessionProvider` + `renderFactorySlot('conversation.content',{variant:'embedded'})` + `views=ChatView`；embedded 自带 composer。
- 会话保留：`ctx.sessions.retain(id,{source:'studyBuddy',facets:{conversation:true}})`；`SessionReferenceSourceMap` 加 `studyBuddy`。
- fork 子节点 `setInheritedHistoryFolded(true)`，释放恢复 false；选文用 `requestDraftInitialization`/`insertQuote`/`insertReference` 预填，**不自动发送**。
- 笔记工具只在 study preset 内注册；普通会话用 Buddy 笔记子视图。
- 所有注册在 `ctx.effect`/`ctx.slots.inject` 中并在卸载撤销；可选服务用 `ctx.get`。

## 代码风格

- TypeScript `strict` + `exactOptionalPropertyTypes` + `noUncheckedIndexedAccess`；显式返回类型；用 `.ts` 后缀导入。
- 用户可见文案走 `src/client/locales.ts` 字典（zh/en 齐全），英文 sentence case。
- 样式只用 `--dsw-alias-*` 主题 token，禁止 `#`/`rgba` 字面色；类名/数据属性前缀 `study-`/`sb-`。
- Client 组件不接收 Cordis ctx、不手写外部订阅、不读其他插件 DOM/样式、不向 `document.body` 挂第二棵应用树。
- store 在 `apply` 内创建，不在模块顶层。

## 验证命令

```bash
pnpm check    # tsc --noEmit
pnpm test     # vitest run（core 纯函数 + client jsdom）
pnpm build    # clean + tsc + tsdown
```

- 改 UI 行为要更新快照或新增断言；不把“装上就成功”当验证。
- 真实验证用**隔离 DSH_HOME/profile**（见 `docs/VERIFICATION.md`），不动日常 `~/.dsh`；最终用 Microsoft Edge 打开。
- 验证记录只写实际跑过的命令与结果，写入 `docs/VERIFICATION.md`。

## Git 注意

- 本仓库 git 环境有坏变量，必要时用 `env -u GIT_CONFIG_COUNT -u GIT_CONFIG_KEY_0 -u GIT_CONFIG_VALUE_0 git ...`。
- 未经用户要求不要提交。