# 04 · 数据模型与持久化

> 以 D14/D16 为准：StudyMap v1（cards）→ **StudyTree v2（nodes）**；**取消项目实体**，一个主会话一棵树。旧 v1 数据直接重置，不迁移（插件未发布）。

## 1. 原则

- **会话内容是 Session 日志的事实**：根会话与各节点会话的问答、锚点 seq 都来自 DSH 会话。
- **插件只存结构与用户编辑**：树（节点父子关系、锚点、收入、用户标题）、笔记版本元数据、模板，写在工作区 `.study/` 下，不写 Session 事件类型。
- **派生数据不落盘**：节点状态、自动标题、最后回答摘要、来源条进度由 Host 从会话事件实时计算。
- **设置**走 `configForms`（全局/工作区配置），不进树文件。
- id 不透明；路径存相对工作区根 POSIX；原子写；解析失败保留文件并报错。

## 2. 文件布局（工作区）

```text
<workspace>/
└─ .study/
   ├─ trees/
   │  └─ <mainSessionId>.json      一个主会话的会话树（version 2，nodes）
   ├─ templates/                   用户可编辑模板（首次生成时播种内置）
   │  ├─ direct.md.hbs  direct.html.hbs
   │  ├─ note.md.hbs    note.html.hbs
   │  ├─ prompt.md                 agent 讲义化提示词
   │  └─ study-preset.md           study preset 的 system prompt 模板
   └─ notes/
      └─ <mainSessionId>/<versionId>/   每次生成一份
         ├─ corpus.json            StudyCorpus 快照
         ├─ meta.json              id/mode/templateHash/includedCards/stats
         ├─ source.md              agent 路径讲稿源文本（若有）
         ├─ note.md
         └─ note.html
```

不再有 `projects.json`。

## 3. 类型（v2）

```ts
export interface StudyTree {
  version: 2
  mainSessionId: SessionId
  rootNodeId: string                  // 根节点 id
  nodes: StudyNode[]                  // 含根节点
  updatedAt: string
}

export interface StudyNode {
  id: string                          // 'node_' + uuid
  sessionId: SessionId                // 该节点的真实 DSH 会话；根=主会话
  parentNodeId?: string               // 根无
  anchor?: StudyAnchor                // 根无；指向父会话某轮最终回答
  title?: string                      // 用户重命名，优先展示
  included: boolean                   // 是否进笔记，默认 true；根固定 true
  createdAt: string
  updatedAt: string
}

export interface StudyAnchor {
  kind: 'turn' | 'quote'              // turn=整轮；quote=选中句（落在该轮 turn/end）
  turn: number                        // 父会话轮次
  seq: number                         // 父会话锚定事件 seq（定位依据）
  quote?: string                      // 选中句，仅展示
}

// 派生（Host 实时计算，不落盘）
export type StudyNodeStatus = 'draft'|'running'|'done'|'failed'|'stopped'|'missing'
export interface StudyNodeView extends StudyNode {
  status: StudyNodeStatus
  displayTitle: string                // title > DSH 会话标题 > 首问摘要
  lastAnswerExcerpt?: string
  ownTurns?: StudyNodeTurn[]           // D24：自身回合（继承轮号），供树回合行
  childCount: number
  forkSourceTurn?: number             // 来源条：Fork 自第 N 轮
  lagCount?: number                   // 来源条：父会话分叉后新增轮数
}

export interface StudyNodeTurn {
  turn: number                        // 会话的真实轮号（侧问继承全局计数）
  question: string                    // 该轮首个人类问题（去掉 study_reference 标签）
  seq?: number                        // D26：该轮 turn/start 的事件 seq（跳回主会话该轮用）
}
```

### 3.1 为什么锚点存 `turn + seq`

- `seq` 是事件日志唯一位置，重载/压缩/分页后仍可定位与校验。
- `turn` 便于显示与提取摘要；seq 失效时退化为“第 N 轮”提示。
- `quote` 不是定位依据，仅展示。
- fork 边界取锚点所在轮 `turn/end`；quote 仍取该轮 `turn/end`，引用句放子节点首条输入。

## 4. StudyCorpus（详见 05）

- `main.turns[]`：根会话每轮提问与最终回答。
- `cards[]`（命名沿用）：按**树前序遍历**、含 included 标记；每节点 `qa[]` 只取自己问答（`ownEvents` 切掉 `session/end-seed{inherited:true}` 之前的继承前缀）。
- `cards[].parentNodeId` / `parentTitle`（D24）：最近的在语料中的祖先节点；直接挂主线时省略。`depth` 为距根深度。
- 体积预算（D24）：默认 512 KB（按不含 `truncated`/`warnings` 的语料 JSON 计）；超限依次丢最早主线轮次（至少 1 轮）、树末追问连同子树、最长文本减半（下限 200 字符）；`corpus.truncated`/`corpus.warnings` 记录并随结果与 `meta.json` 暴露。
- 不含工具调用、推理块、系统注入。

## 5. 节点会话与 fork

| 项 | 说明 |
| --- | --- |
| 上下文模式 | 只有 `fork` |
| 子节点创建 | 插件自建 fork（`agents.create`+`buildForkSeed`，D14 路线 A），因公开 fork 拒绝 side 源 |
| origin | `side`（不进侧栏/搜索），`parentSession`=父节点会话 |
| 首问 | 原生 composer 发出，不自动发送；选文预填 quote |
| 权限 | 默认只读预设 |
| 删除 | 只删树记录，保留会话日志 |

## 6. 并发、恢复与一致性

- 一个主会话一个 `trees/<mainSessionId>.json`；串行写队列 + 原子 rename；创建带 requestKey 幂等。
- 节点状态以会话事件实时派生；会话不存在 → `missing`。
- 删除节点只删树记录。
- 插件卸载/重装：`.study/` 与会话保留，树从文件恢复。

## 7. 恢复路径与校验

- 树版本：读 `version`；遇 v1 直接重置为空 v2（保留 mainSessionId）；未知高版本只读并提示升级。
- 笔记版本目录不自动删除，便于对比与回滚。
- 设置损坏：`configForms` 回退默认值并提示。
