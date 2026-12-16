# 06 · 仓库结构（符合 DSH 插件风格）

> 参考 DSH 官方包布局与 dsh-sidecar-conversation / dsh-opencode-go 的已验证做法。目标 DSH `0.3.0-rc.2`，React 19 类型。最终形态 D19：主会话留在中间原生对话，Study Buddy 是右侧栏统一功能页（guide 目录入口）；不建主面板/专属 tab/自定义左侧栏。

## 1. 目录布局

```text
dsh-study-buddy/
├─ package.json                  名称、dsh.bundle/dsh.client、exports、files、scripts、engines.dsh
├─ cordis.patch.yml              bundle patch：插入 Host 插件行（+ 可选 preset 声明）
├─ tsconfig.json                 strict + exactOptionalPropertyTypes + noUncheckedIndexedAccess
├─ tsdown.config.ts              Host(esm/node) 与 Client(cjs/browser + ModuleLoader 包装)
├─ vitest.config.ts              node 单测；jsdom 用于 Client 组件测试
├─ README.md                     安装、使用、限制、版本兼容性
├─ LICENSE                       Apache-2.0
├─ AGENTS.md                     本项目开发约定（设计先行、验证命令）
├─ icon.svg                      插件图标
├─ locale/                       插件元数据 en.json / zh.json
├─ docs/
│  ├─ design/                    设计文档 + design 图（assets/）
│  ├─ NOTE-TEMPLATES.md          模板变量说明
│  └─ VERIFICATION.md            各版本验证记录
├─ src/
│  ├─ index.ts                   Host 插件入口：name / inject / Config / apply
│  ├─ config.ts                  Config schema（schemastery）
│  ├─ contract/                  纯类型，Host 与 Client 共享
│  │  ├─ types.ts                StudyTree、StudyNode、StudyAnchor、StudyCorpus…
│  │  └─ protocol.ts             HTTP 路径常量（/study-buddy/v1/*）
│  ├─ core/                      与 DSH 无关的领域逻辑（可独立单测）
│  │  ├─ corpus.ts               ownEvents / extractTurns / extractQaPairs / buildCorpus
│  │  ├─ store.ts                StudyStore：trees JSON 原子读写
│  │  ├─ templates.ts            Handlebars 加载、编译、错误定位、内置模板播种
│  │  ├─ builtin-templates.ts    direct/note/prompt/study-preset 内置模板
│  │  ├─ note.ts                 renderDirect / renderAgentSource；锚点替换
│  │  ├─ anchors.ts              [[turn:n]] / [[card:id]] 解析与渲染
│  │  └─ tree.ts                 会话树结构/前序遍历/折叠（纯函数）
│  ├─ host/                      DSH Host 适配层
│  │  ├─ service.ts              StudyService：树读写、节点创建、生成笔记
│  │  ├─ routes.ts               webServer 前缀路由 /study-buddy/v1/*
│  │  ├─ request-trust.ts        loopback/Host/Origin/JSON 校验
│  │  ├─ sessions.ts             会话读取 + 嵌套 fork（agents.create + buildForkSeed）
│  │  ├─ workspace.ts            工作区根解析
│  │  ├─ agent.ts                agent 讲义化（ctx.llm 一次性调用 + 锚点校验）
│  │  ├─ tool.ts                 study_generate_note 工具注册
│  │  └─ preset.ts               study preset：system prompt 分区 + 工具挂载
│  └─ client/                    DSH Client 插件
│     ├─ index.tsx               Client 入口：inject / apply
│     ├─ locales.ts              zh/en 字典
│     ├─ api.ts                  studyApi：fetch 薄封装
│     ├─ store.ts                snapshot/revision/toast store
│     ├─ hooks.ts                useLoad/useInterval/useRevision
│     ├─ icons.tsx               图标
│     ├─ ask/                    SideAskAction、SelectionAskAction
│     ├─ buddy/                  BuddyPage、BuddyTabs、ChatView、SourceBar、PathBar、
│     │                          EmbeddedChat、TreeView、NotesView、SettingsView
│     ├─ tree/                   TreeCanvas、NodeCard、layout.ts
│     └─ styles.ts               主题 token 样式
└─ tests/
   ├─ unit/                      core 纯函数：corpus、templates、note、store、tree/layout
   ├─ client/                    组件 jsdom 测试
   └─ fixtures/                  脱敏小会话事件与示例 StudyCorpus
```

## 2. 遵循 DSH 风格的要点

### 2.1 包清单（package.json）

- `name: dsh-study-buddy`，`type: module`，`main: lib/index.js`，`types: lib/types/index.d.ts`；`exports` 含 `.`、`./client`、`./locale/*.json`、`./icon`、`./package.json`、`./cordis.patch.yml`。
- `dsh.bundle.patch: ./cordis.patch.yml`；`dsh.client.platform: web`；`dsh.client.inject` 声明加载顺序（不是 Cordis 服务依赖）。
- `files`：`lib`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、`docs/design`、`docs/*.md`、`README.md`、`AGENTS.md`、`LICENSE`。
- `engines.node: ^22.19.0 || >=24.0.0`，`engines.dsh: ^0.3.0-rc.2`。
- DSH 包只做 `peerDependencies`/`devDependencies`；react/react-dom 为 peer。
- scripts：`check`、`build`、`test`、`clean`。

### 2.2 Cordis 插件约定

- 函数插件：Host 导出 `name`/`inject`/`Config`/`apply(ctx)`；Client 导出 `inject` 与 `apply(ctx)`。
- 所有注册在 `ctx.effect`/`ctx.on` 中并返回清理函数；slots 通过 `ctx.slots.inject` 注册。
- 可选服务用 `ctx.get`；Host 必需服务放 `inject`。
- 用户可见文字走 locale 字典，英文 sentence case；UI 用 `--dsw-alias-*` token，不硬编码颜色。
- Client 组件不接收 Cordis ctx、不手动订阅全局 store；页面在 slot 中渲染，不向 `document.body` 挂第二棵应用树。
- 卸载安全：slot、路由、定时器、事件监听、工具、设置分区、preset 全部撤销；HMR 重载后重新注册。

### 2.3 模块边界

- `contract/` 双方可导入（纯 TS）；`core/` 只被 Host 导入；`client/` 只被 Client 构建；Client 不导入 `node:fs`/`node:path`。
- Client 状态用内置 snapshot store；不引入外部状态库。
- 样式用 DSH 主题 token；类名/数据属性前缀 `study-`/`sb-`。

## 3. 构建流水线

1. `tsc -p tsconfig.json`：类型检查 + .d.ts（`lib/types`）。
2. `tsdown`：Host esm/node（external `@deepseek-ai/*` 与 node 内置）；Client cjs/browser（external 基线模块），`window.__ModuleLoader__.load({id:'dsh-study-buddy', factory})` 包装。
3. 本地验证：`pnpm check && pnpm test && pnpm build`；再装到隔离 profile 做真实验证。

## 4. 测试与验证

- 单元测试：core 纯函数、路由请求校验、Client 组件 jsdom、工具 execute（mock service/llm）。
- 集成：临时工作区 + 临时 DSH_HOME 起真实 Host，验证注册/卸载/路由/会话创建/preset/工具。
- 真实 Web 验证：隔离 profile 安装，走完“侧问 → 追问 → 树 → 生成笔记（direct/agent）→ study preset 工具生成”，验证刷新/重开/禁用。遵循 dsh-plugin-isolated-test 与 dsh-doc。

## 5. 命名

- 包名 `dsh-study-buddy`；插件行 id `study-buddy`；右栏 Buddy 页签 key `study-buddy`；preset id `study`；工具名 `study_generate_note`。
- 样式类名/数据属性前缀 `study-`/`sb-`。
- 中文文件名只用于设计文档与知识内容；代码/测试/配置文件名用英文。
