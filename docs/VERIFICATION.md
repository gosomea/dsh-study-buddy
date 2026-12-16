# 验证记录

> 只记录实际运行过的命令与结果。

## 当前版本（v0.2，会话树重做）

**状态：未验证。** 最终方案（D19：右侧栏统一 Buddy 功能页 + 会话树 + study preset/工具）的实现尚未编写，Host/Core 的卡片模型即将升级为会话树模型。

### 待验证（恢复实现后执行）

- 隔离宿主 spike：嵌套 fork 路线 A（`agents.create`+`buildForkSeed`）建任意深度 side 子会话；侧栏隐藏、父子关系、标题、模型、只读权限、嵌入 Chat、归档、重启恢复。
- `pnpm check` / `pnpm test` / `pnpm build`。
- 真实浏览器：普通会话对话 → 回答旁侧问 → 再侧问出孙节点 → 树跳转 → 路径条导航 → 生成笔记（direct/agent）→ study preset 对话里模型调工具生成笔记 → 刷新/重开恢复；控制台无报错；原生左侧栏/搜索/归档不受影响。
- 窄屏、深色主题、卸载清理（HMR）。

环境（沿用）：Node 24、pnpm 11.28.5、DSH 0.3.0-rc.2；隔离 `DSH_HOME` + 独立端口；最终用 Microsoft Edge 打开；不动日常 `~/.dsh`。

---

## 历史：v0.1（2026-12-15，旧平面卡片布局，已被取代）

> 以下记录属于已被取代的 v0.1 布局（学习伴侣标签页 + 平面卡片地图 + 侧问弹窗）。保留作历史，不代表当前设计。

### v0.1 本地检查（当时通过）

- `pnpm check`（tsc --noEmit）：通过。
- `pnpm test`：9 个测试文件、25 个测试通过（corpus、anchors、模板、渲染、store、请求信任、StudyService、HTTP 路由、Chat 锚点解析）。
- `pnpm build`：通过，产出 `lib/index.js`、`lib/client.js`、`lib/types`。

### v0.1 隔离 profile 安装（当时通过）

- 专用 `DSH_HOME=/tmp/dsh-study-buddy-smoke-home`，`plugin-smoke` profile。
- `dsh plugin add link:<plugin-dir>` 成功；`--dump-config` 含 `study-buddy` 插件行；浏览器入口含 `dsh-study-buddy/client.js`。

### v0.1 隔离真实 Web 宿主（当时运行）

启动：隔离 `DSH_HOME` + 源码 `apps/cli/lib/bin.js`（Node 24），`--profile plugin-smoke --no-open --port 3197`；复用日常模型路由。Playwright headless Chromium 驱动：

1. 新会话发问 → 真实回答成功；回答操作行出现“↗ Side ask”；标签栏 Chat/Trajectory/Study companion。
2. 点 Side ask → 弹窗填追问 → 建卡片、起 side fork 线程；`.study/maps/<sessionId>.json` 出现卡片；线程真实回答。
3. Study companion 标签页显示主线轮次与卡片；卡片状态 running→done；线程问答只含追问（修复了 fork 继承前缀污染）。
4. Notes 页签 Generate notes → 生成版本，写入 `corpus.json`/`meta.json`/`note.md`/`note.html`；可预览。
5. Polish with agent → `ctx.llm` 一次性调用生成带锚点讲稿并渲染。
6. Study manager 主面板：目录树、勾选、Create and start → `projects.json` 写入并绑定新会话。
7. 选中文字 → 浮动条 Quote text / Ask about selection → 建 `anchor.kind='quote'` 卡片。
8. 全程 console/pageerror 为空。

### v0.1 未验证 / 已知限制

- `assistant-actions` 在真实 Chat 的出现位置只验证了单轮。
- 摘要/引用线程上下文包、子卡片（`card-message`）只覆盖了部分单测，未在真实 Web 点击验证。
- 项目启动/删除、目录树懒加载/半选态、窄屏与深色主题、卸载清理未做真实浏览器验证。
- 真实模型用了隔离 profile 复制的日常路由；不同模型/提供方行为未验证。
