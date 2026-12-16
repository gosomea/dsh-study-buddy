# 08 · 路线图与验收

> 状态（2026-12-16）：经多轮收敛，最终形态（D19）：**主会话留在中间原生对话；Study Buddy 是右侧栏的一个功能入口（guide 目录胶囊），点进去是统一功能页，含 侧问对话/会话树/笔记/设置 四子视图**。主会话=普通 session，无项目概念；不建主面板/专属 tab/自定义左侧栏；另有专用 study preset/工具。旧“学习伴侣标签页 / 学习管理主面板 / 平面卡片地图 / 项目页签”全部作废。

## 阶段 0：设计确认 + 关键 spike（当前）

产出：本套设计文档（含 [09-ui-spec.md](09-ui-spec.md)）；然后：

- **S1（G4/G10，关键）**：嵌套 fork 路线 A——`agents.create`+`buildForkSeed` 建任意深度 side 子会话；侧栏隐藏、父子关系、标题、模型、权限、嵌入 Chat、归档、重启恢复。不通过退 B/C 并回写 D14。
- **S2（G12/G13）**：study preset 注册机制 + `study_generate_note` 工具在 preset 内可调用、普通会话不可见。
- **S3（G14）**：Buddy 功能页“设置”子视图 + `configForms` 读写设置并生效。
- **S4**：右侧栏页签注册与嵌入 Chat（参考 sidecar）；模板与 HTML 导出可用。

验收：每个 spike 写结论到 decisions.md 与 07-gaps。

## 阶段 1：MVP（纵向切片）

- 插件骨架可安装：manifest、patch、icon、locale、Host/Client 入口。
- 原生 Chat 侧问入口（assistant-actions / selection-actions）。
- 会话树：StudyTree v2 存储、节点创建（嵌套 fork）、树页签渲染（横向树 + SVG 连线 + 节点卡片）。
- 侧问对话页签：来源条 + 路径条 + 原生 Chat + 继承历史折叠 + 原生 composer（不自动发送）。
- 笔记直接路径：模板渲染 MD/HTML + 版本目录 + 原生预览打开。
- 单测 + 构建 + 隔离 profile 加载验收。

验收：真实会话完成“侧问一轮 → 再侧问出孙节点 → 树跳转 → 生成 MD 笔记 → 刷新恢复”；主会话日志无新增消息；原生功能不受影响。

## 阶段 2：设置与笔记完善

- Buddy 功能页“设置”子视图（preset prompt / 模板 / 范围 / 只读 / 目录），`configForms` 持久化。
- 笔记子视图：版本列表、导出、模板目录；路径条兄弟下拉/翻页、树折叠/定位。
- 窄屏适配。

验收：改设置后 preset prompt/模板/范围生效；笔记可生成/预览/下载；窄屏可用。

## 阶段 3：study preset + 工具 + agent 讲义化

- study preset 注册；`study_generate_note` 工具；system prompt 分区。
- agent 路径（`ctx.llm` 一次性调用）+ `prompt.md` 模板；锚点校验与渲染；源文本可重渲染。

验收：study preset 对话里模型生成笔记成功（读取整棵树）；普通会话用右栏笔记页签；agent 失败不影响直接路径；改 prompt/模板后行为符合预期。

## 阶段 4：打磨（按用户反馈）

- 侧问结论引用回主线、树过滤/搜索/虚拟化、笔记对比旧版本、归档清理、键盘与无障碍、多语言完善、树缩放/小地图、待复习标记。

## 验证策略

1. 纯函数单测（Node）覆盖 core 与树布局。
2. Client 组件 jsdom：渲染、交互、空态/错误态。
3. Host 路由与服务：临时工作区 + fixture 会话；鉴权、路径逃逸拒绝、原子写、requestKey 幂等；工具 execute 复用 service。
4. 真实 Web 验证（隔离 DSH_HOME/profile）：安装、完整流程、控制台错误、卸载清理；截屏/快照。
5. 回归：改 UI 行为更新快照或新增断言；不把“装上就成功”当验证。

## 风险预案

- 嵌套 fork（路线 A）不可行：退路线 B/C，回写 D14 并说明取舍。
- preset 声明式注册不可行：改为运行时注册或在文档说明手动启用。
- 工具在 preset 内不可见：改为全局注册 + 在普通会话也可用（文档说明），或仅右栏生成。
- agent 效果不佳：保持可选，不阻塞直接路径。
