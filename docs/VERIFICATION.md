# 验证记录

> 只记录实际运行过的命令与结果。日期：2026-12-15。

## 1. 本地检查（已通过）

环境：Node v23.11.0（pnpm 提示所需 Node 为 ^22.19 或 >=24）、pnpm 11.28.5、DSH 0.3.0-rc.2 包。

- `pnpm check`（tsc --noEmit）：通过。
- `pnpm test`（vitest run）：9 个测试文件、25 个测试全部通过。覆盖 corpus（含 fork 继承前缀跳过）、anchors、模板编译与转义、直接/agent 渲染、store 原子写与目录树、请求信任、StudyService（项目/卡片/side fork/主线/直接笔记/路径逃逸）、单前缀 HTTP 路由分发（真实 HTTP server + fetch）、Chat 锚点解析。
- `pnpm build`：通过；产出 `lib/index.js`、`lib/client.js`、`lib/types`。Host 外部依赖：`@deepseek-ai/dsh-llm`、`@deepseek-ai/schemastery`、`handlebars`、`node:*`；Client 只 require `react`、`react/jsx-runtime`。

## 2. 隔离 profile 安装（已通过）

- 使用专用 `DSH_HOME=/tmp/dsh-study-buddy-smoke-home`，从默认 web 模板创建 `plugin-smoke` profile。
- `dsh plugin --profile plugin-smoke add link:<plugin-dir>`：成功；profile manifest 的 `dsh.profile.bundles` 包含 `dsh-study-buddy`。
- `--dump-config`：合成的 profile 中含 `- id: study-buddy / name: dsh-study-buddy`。
- 通过 `/plugins/...` 静态资源确认浏览器入口包含 `dsh-study-buddy/client.js` 模块（`id: "dsh-study-buddy"`）。

## 3. 隔离真实 DSH Web 宿主（已运行，模型配置复用日常）

启动：`DSH_HOME=/tmp/dsh-study-buddy-smoke-home` + 源码 checkout 的 `apps/cli/lib/bin.js`（Node 24），`--profile plugin-smoke --no-open --port 3197`。将日常 profile 的 `llm-pi-ai` 与 `agent-default-model` 两行复制到隔离 profile（只在隔离凭据文件写入对应 ref，值未打印），`--dump-config` 确认两者一致（provider 指向日常当前默认）。

实际通过 Playwright 驱动的浏览器操作（headless Chromium）：

1. 新会话发送“用一句话解释 KV Cache 是什么。”→ 真实模型回答成功；回答操作行出现 “↗ Side ask”；标签栏为 Chat / Trajectory / Study companion。
2. 点 “↗ Side ask” → 弹窗（`shell.overlay`）显示 “Turn 1”，填入追问并发送 → 创建卡片、启动 side fork 线程；`.study/maps/<sessionId>.json` 出现卡片记录，`threadSessionId` 为新建的 side 会话；追问线程真实回答了问题。
3. 打开 “Study companion” 标签页：左栏“Mainline Q&A”显示主线轮次（问题+展开回答），右栏“Map”显示对应卡片；卡片状态从 running 变为 done；线程问答只含追问内容（修复了 fork 继承前缀污染：`ownEvents` 跳过 `session/end-seed { inherited: true }` 之前的事件）。
4. 在 Notes 页签点 “Generate notes”（直接模板渲染）：生成版本，写入 `.study/notes/<sessionId>/<version>/` 的 `corpus.json`、`meta.json`、`note.md`、`note.html`；页面可预览 Markdown。
5. 点 “Polish with agent”：通过 `ctx.get('llm')` + 默认模型完成一次辅助调用，生成带 `[[turn:N]]` / `[[card:ID]]` 锚点的讲稿，经 `note.md.hbs` / `note.html.hbs` 渲染为新版本（预览中可见锚点链接）。
6. “Study manager” 主面板：`sidebar.panellist` 入口出现；面板列出默认工作区真实目录树（含新建的测试目录），勾选目录、填写项目名后 “Create and start” 成功：`projects.json` 写入项目并绑定新会话，`mainSessionId` 指向新会话；新会话打开后 Study companion 顶部显示 `◆ KV Cache 学习`。
7. 选中回答文字后浮动条出现 “Quote text” 与 “↗ Ask about selection”；点后者打开弹窗，显示所选引用句，填问题发送后创建 `anchor.kind = 'quote'` 的卡片并启动线程。
8. 全程浏览器 console/pageerror 为空。

**注意**：第 3 步首次验证时卡片状态未自动刷新（修复前 `extractQaPairs` 把 fork 继承的主线轮次也算进去）；修复后复测通过。第 6 步测试在 `~/Documents/deepseek-harness/default-workspace` 写入的 `.study/` 与测试目录已在收尾时删除。

## 4. 未验证 / 已知限制

- `conversation.chat.assistant-actions` 在真实 Chat 中只出现在最后一条回答的操作行（DSH 提供该 slot 的调用点如此），跨多轮时每条回答都会调用，但本验证只发了一轮。
- 摘要/引用线程的上下文包、子卡片（`card-message` 锚点）只在单元/服务测试覆盖了部分路径，未在真实 Web 中点击验证“卡片消息再侧问”。
- 项目启动/删除、目录树的懒加载/半选态、窄屏与深色主题、卸载清理（HMR）未做真实浏览器验证。
- 真实模型验证使用了隔离 profile 复制的日常路由（magpie / codebuddy-deepseek-v4.1-flash）；`study-note` 调用已在此路由上跑通，但不同模型/提供方的行为未验证。
