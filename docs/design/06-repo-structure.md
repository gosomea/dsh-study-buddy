# 06 · 仓库结构（符合 DSH 插件风格）

> 参考：DSH 官方包布局（`packages/client/*` 的 src/client 与 tsdown 约定）、外部插件 dsh-sidecar-conversation / dsh-opencode-go / dsh-godot-ai 的已验证做法。目标 DSH `0.3.0-rc.2`，React 19 类型，最终包面向 npm / 本地目录安装。

## 1. 目录布局

```text
dsh-study-buddy/
├─ package.json                  名称、dsh.bundle/dsh.client、exports、files、scripts、engines.dsh
├─ cordis.patch.yml              bundle patch：插入 Host 插件行
├─ tsconfig.json                 strict，outDir lib/types，rootDir src，jsx react-jsx
├─ tsdown.config.ts              Host（esm/node）与 Client（cjs/browser + ModuleLoader 包装）
├─ vitest.config.ts              node 单测；jsdom 用于 Client 组件测试
├─ README.md  README.zh.md       安装、使用、限制、版本兼容性（Model Experience / Known Limitations）
├─ LICENSE  NOTICE               Apache-2.0；若复用第三方素材列出
├─ AGENTS.md                     仅本项目的开发约定（设计先行、验证命令）
├─ icon.svg                      插件图标（Plugin Manager 与侧栏面板图标共用或各一份）
├─ locale/                       插件元数据（en.json / zh.json）：title、description、detail 可选
│  └─ docs/DETAIL.md + preview.svg   可选；仅当提供一张特性图时
├─ docs/
│  ├─ design/                    本目录（设计文档 + design 图）
│  ├─ NOTE-TEMPLATES.md          模板变量说明（用户可读）
│  └─ VERIFICATION.md            各版本验证记录
├─ src/
│  ├─ index.ts                   Host 插件入口：name / inject / Config / apply
│  ├─ config.ts                  Config schema（schemastery / zod）：模板目录、阈值、生成模型
│  ├─ contract/                  纯类型与纯函数；Host 与 Client 共享（无 node/browser 专属导入）
│  │  ├─ types.ts                StudyProject、StudyMap、StudyCard、StudyCorpus…
│  │  ├─ protocol.ts             HTTP 路径常量与请求/响应类型
│  │  └─ anchors.ts              锚点标记 [[turn:n]] / [[card:id]] 的解析与格式化
│  ├─ core/                      与 DSH 无关的领域逻辑（可独立单测）
│  │  ├─ corpus.ts               从事件序列抽取主线 turns 与卡片问答
│  │  ├─ store.ts                项目/地图 JSON 存储（原子写、合并）
│  │  ├─ templates.ts            Handlebars 模板加载、编译、错误定位
│  │  ├─ note.ts                 直接路径 renderDirect；锚点替换；HTML 组装
│  │  ├─ tree.ts                 目录树读取与项目节点合并（Host 侧）
│  │  └─ prompts.ts              prompt.md 渲染与讲义源文本校验
│  ├─ host/                      DSH Host 适配层
│  │  ├─ service.ts              StudyService：对外方法（项目 CRUD、卡片创建、生成笔记）
│  │  ├─ routes.ts               webServer 前缀路由 /study-buddy/v1/*
│  │  ├─ request-trust.ts        同源/loopback/请求体校验（参考 sidecar）
│  │  ├─ sessions.ts             侧问线程 fork/create/prompt 与读取（Session Controller 适配）
│  │  ├─ notes.ts                agent 路径执行（独立会话 + 预设）与进度
│  │  └─ watcher.ts              地图文件/项目变更通知（可选的 SSE 或轮询替代）
│  └─ client/                    DSH Client 插件
│     ├─ index.ts                Client 入口：inject / apply
│     ├─ locales.ts              zh/en 字典（必需）
│     ├─ api.ts                  fetch / 事件源的薄封装
│     ├─ store.ts                客户端状态（项目、地图、笔记版本；snapshot store）
│     ├─ views/
│     │  ├─ CompanionView.tsx    conversation.view 注册项（左对话 + 右地图/笔记）
│     │  ├─ ChatPane.tsx         复用 conversation.content 工厂（views=chat）的嵌入式对话
│     │  ├─ MapPane.tsx          主线轮次 + 卡片 + SVG 连线
│     │  ├─ NotePane.tsx         笔记版本列表、预览、导出、生成
│     │  └─ SideAskAction.tsx    assistant-actions / selection-actions 的两个入口
│     ├─ manager/
│     │  ├─ StudyManager.tsx     main 主面板（目录树 + 项目表单）
│     │  ├─ DirectoryTree.tsx    懒加载目录树、复选框/半选态、项目节点
│     │  └─ ProjectForm.tsx      新建/编辑项目
│     └─ styles/                 全局与模块样式（主题 token）
└─ tests/
   ├─ unit/                      core/ 纯函数：corpus、templates、note、store、tree
   ├─ host/                      routes、service（fixture 会话与临时工作区）
   ├─ client/                    views/components（jsdom）
   ├─ fixtures/                  脱敏小会话事件与示例 StudyCorpus
   └─ live/                      手动/隔离 DSH_HOME 的真实加载验证（不在默认 test 中）
```

## 2. 遵循 DSH 风格的要点

### 2.1 包清单（package.json）

```json
{
  "name": "dsh-study-buddy",
  "version": "0.1.0",
  "type": "module",
  "main": "lib/index.js",
  "types": "lib/types/index.d.ts",
  "exports": {
    ".": { "types": "./lib/types/index.d.ts", "default": "./lib/index.js" },
    "./client": { "types": "./lib/types/client/index.d.ts", "default": "./lib/client.js" },
    "./package.json": "./package.json",
    "./cordis.patch.yml": "./cordis.patch.yml"
  },
  "files": ["lib", "cordis.patch.yml", "locale", "icon.svg", "docs/*.md", "README.md", "README.zh.md", "LICENSE"],
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",
      "inject": [
        "@deepseek-ai/dsh-client-ui-conversation",
        "@deepseek-ai/dsh-client-locale",
        "@deepseek-ai/dsh-client-ui-layout",
        "@deepseek-ai/dsh-client-ui-sidebar"
      ]
    }
  },
  "engines": { "node": "^22.19.0 || >=24.0.0" },
  "scripts": {
    "check": "tsc --noEmit",
    "build": "pnpm clean && tsc -p tsconfig.json && tsdown",
    "test": "vitest run",
    "clean": "node -e \"require('node:fs').rmSync('lib',{recursive:true,force:true})\""
  }
}
```

- `cordis.patch.yml`：`- insert: [{ id: study-buddy, name: dsh-study-buddy }]`（与 sidecar/bigfish 一致）。
- `dsh.client.inject` 只声明加载顺序信息，**不是** Cordis 服务依赖；真正的服务请求写 Client 入口的 `inject` 数组。
- 不引入 DSH 源码包作为运行依赖；DSH 包只做 `peerDependencies`/`devDependencies`（peer 范围按实现时验证的版本；dev 固定 `0.3.0-rc.2` 便于类型检查）。React/ReactDOM 作为 peer，由宿主的 module table 提供。
- Client 产物必须是 `window.__ModuleLoader__.load({id, factory})` 闭包工厂形式，非基线外部模块走 `require`（tsdown 配置参考 dsh-opencode-go；基线模块 react、react/jsx-runtime、@deepseek-ai/cordis、@deepseek-ai/dsh-client-ui-slots、ui-primitives 等由宿主提供）。

### 2.2 Cordis 插件约定

- 函数插件：Host 导出 `name`、`inject`、`Config`、`apply(ctx)`（不要 default 导出）；Client 导出 `inject` 与 `apply(ctx)`。
- 所有注册在 `ctx.effect`/`ctx.on` 中，并返回清理函数；slots 通过 `ctx.slots.inject(name, () => ctx.slots.register(...))` 注册，避免在声明前注册。
- 可选服务用 `ctx.get('name')`（而非直接`ctx.name`）；Host 的必需服务（webServer、sessionController 等）放 `inject`。
- 用户可见文字走 locale 字典，英文标题 sentence case；UI 不硬编码颜色，使用 `--dsw-alias-*` 主题 token。
- Client 组件不接收 Cordis ctx，不手动订阅全局 store（用框架 hooks / 传入的 snapshot store）；页面在 slot 中渲染，不向 `document.body` 追加第二棵应用树。
- 卸载安全：插件卸载后 slot、路由、定时器、事件监听、工作区文件 watcher 全部撤销；HMR 重载后重新注册。

### 2.3 模块边界

- `contract/` 可被双方导入（纯 TS）；`core/` 只被 Host 导入（可被 Node 单测）；`client/` 只被 Client 构建；Client 不导入 `node:fs`/`node:path`。
- Client 状态通过 `createSnapshotStore` 或框架 hooks 管理，不引入外部状态库（除非必要；v0.1 用内置 snapshot store）。
- 样式：优先 CSS Modules（构建时内联为 style 注入，参考 sidecar 的 tsdown 虚拟 CSS 插件）或普通 `<style>` 元素；用 DSH 主题 token。若使用 CSS Modules，需要写自己的 tsdown 插件（照搬 sidecar 做法并改名）。

## 3. 构建流水线

1. `tsc -p tsconfig.json`：类型检查与 .d.ts 输出（`lib/types`）。
2. `tsdown`：
   - Host：`entry: src/index.ts → lib/index.js`，ESM，platform node，external 所有 `@deepseek-ai/*` 与 node 内置模块。
   - Client：`entry: src/client/index.ts → lib/client.js`，CJS 工厂，platform browser，external 基线模块（react、react/jsx-runtime、cordis、ui-slots、ui-primitives 等），加 `window.__ModuleLoader__.load({ id: 'dsh-study-buddy', factory: (require) => {...} })` banner/footer/intro（照抄 dsh-opencode-go 的写法）。
3. 本地验证：`pnpm check && pnpm test && pnpm build`；然后用插件管理器安装本地目录到隔离/当前 profile，在新的真实会话中验证。测试分层见 [08-roadmap.md](08-roadmap.md)。

## 4. 测试与验证

- **单元测试（默认 test）**：core 纯函数（语料抽取、模板渲染、锚点解析、原子写、目录树合并）、HTTPS 路由的请求校验、Client 组件的 jsdom 行为测试（渲染、点击侧问回调、目录树勾选）。
- **集成（可选 script）**：用临时工作区 + 临时 DSH_HOME 启动一个真实 Host（或直接构造 ctx fixture）加载插件，验证注册与卸载、路由、会话创建。
- **真实 Web 验证**：在独立 profile 安装，打开真实会话，走完“侧问 → 追问 → 地图 → 生成笔记（direct）→ agent 讲义化”的流程，并验证刷新、重开、插件禁用后的行为。遵循 dsh-plugin-isolated-test 与 dsh-doc 的 verification 指南。
- 快照：使用脱敏 fixture（来自样例会话的 8 轮问答 + 3 张卡片）固定 MD/HTML 输出；模型生成部分用 mock 保持确定性。

## 5. 命名

- 包名 `dsh-study-buddy`（不带 scope，除非发布时另有约定）；插件行 id `study-buddy`；视图 id `study-companion`；面板 id / main key `study-manager`。
- 文档、样式类名、data 属性的前缀统一用 `study-` 或 `sb-` 避免冲突；CSS Modules 自动散列即可。
- 中文文件名只用于设计文档和知识内容；代码、测试、配置文件名用英文（符合仓库约定）。
