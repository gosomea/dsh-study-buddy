# 验证记录

> 只记录实际运行过的命令与结果。

## 当前版本（v0.2，右侧栏 Buddy 功能页 + 会话树）

**状态：核心链路已在隔离宿主真实浏览器验证通过。**

### 本地检查（通过）

- `pnpm check`（tsc --noEmit）：0 错误。
- `pnpm test`（vitest run）：3 个测试文件、20 个测试全部通过（tree/corpus/layout）。
- `pnpm build`：通过，产出 `lib/index.js`（48.9 kB）、`lib/client.js`（52.9 kB）、`lib/types`。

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
- 选文动作只是一个图标 → 改为带边框的“详细追问”文字按钮；点击后选文经原生 `insertQuote` 进入节点 composer（蓝色引用）。

### 未验证 / 已知限制

- **study preset + `study_generate_note` 工具**：代码已实现（`agentPresets.register` + `ctx.tools.register`），但本轮未在 study preset 对话里实测模型调用工具生成笔记。
- **笔记生成（direct/agent）**：路由与 service 已实现，本轮未在笔记子视图点击生成并预览（原生文件预览打开未测）。
- **设置子视图**：读写 localStorage 已实现，未验证对 preset/工具运行时生效。
- 侧问动作已改用 `useChat` 从 `turn-tail.closing.finalNode.messageId` 反查该条回答的 `turn/seq` 精确锚点；未在真实点击中复测多条回答场景。
- 待提问（draft）节点已在树里隐藏（`TreeView`），右侧“侧问对话”不再渲染主会话（`ChatView` 只显示侧问节点）；选文浮条动作改为带边框的文字按钮“详细追问”，点击后把选文以原生 `insertQuote` 插入节点 composer。上述在隔离宿主真实浏览器验证：树不再显示 draft 节点、右侧不含主会话、选文按钮存在。
- 同一回答重复点“侧问”仍会建多个节点（未做 requestKey 幂等复用）。
- 节点重命名 UI 未做（仅收入/删除）；窄屏、深色主题、卸载清理（HMR）、多标签页未测。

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
