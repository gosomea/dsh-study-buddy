# 笔记模板说明

模板目录默认在工作区 `.study/templates/`（插件配置 `templateDir` 可改）。首次生成笔记时若目录为空，插件把内置模板复制进去；之后不自动覆盖你修改过的文件。这些模板也可在右侧栏 Study Buddy 功能页的“设置”子视图里查看/编辑。

| 文件 | 用途 | 何时读取 |
| --- | --- | --- |
| `direct.md.hbs` | 直接路径的 Markdown 模板 | 每次“直接生成笔记” |
| `direct.html.hbs` | 直接路径的 HTML 单文件模板 | 每次“直接生成笔记” |
| `note.md.hbs` | agent 讲义源文本 → Markdown 模板 | agent 路径完成后渲染 |
| `note.html.hbs` | agent 讲义源文本 → HTML 模板 | agent 路径完成后渲染 |
| `prompt.md` | agent 讲义化提示词（含 `{{corpus}}`） | 每次 agent 生成前 |
| `prompt.md` | AI 整理提示词模板（含 `{{corpus}}`，供旧一次性 agent 路径使用）；新的“用 AI 整理”用设置里的 `organizePrompt` | 设置里手动编辑或一次性 generator |

## 直接路径变量

```
{{topic}} {{generatedAt}} {{stats.turnCount}} {{stats.cardCount}} {{stats.questionCount}} {{stats.charCount}}
{{#each main.turns}} {{turn}} {{seq}} {{question}} {{{answer}}} {{/each}}
{{#each cards}} {{cardId}} {{title}} {{anchor.turn}} {{anchor.kind}} {{anchor.quote}} {{included}} {{#each qa}}{{question}} {{{answer}}}{{/each}} {{/each}}
```

- `cards` 命名沿用，内容是**按会话树前序遍历的节点**（根固定收入，其余按 included 筛选）。
- 三个花括号 `{{{answer}}}` 不转义（回答本是 Markdown）；两个花括号转义 HTML。
- 辅助函数：`eq a b`（相等）、`json value`（转义后的 JSON）。
- HTML 模板做轻量标题/加粗/行内代码转换（完整 Markdown 渲染不是内置能力）。

## agent 讲义源文本锚点

`prompt.md` 与“整理提示词”引导模型只输出总结正文，不要节点地图、节点 ID 或引用标记。旧数据里如果仍有 `[[turn:N]]` 与 `[[card:ID]]`：

- 笔记渲染**默认直接去掉**这些标记（笔记里没有 `#turn-N` / `#card-ID` 目标，不会留下死链或堆在段落末尾的节点 ID）；
- `renderAnchors(..., { mode: 'label' | 'link' })` 仍可用于需要可读标签或真实锚点的调用方；
- 格式不合法的标记原样保留；
- 模型误输出的、与主题重复的开头一级标题会被 `stripRepeatedTitle` 去掉（标题由 `note.md.hbs` 生成）。

## study preset 的 system prompt（设置字段 presetPrompt）

学习导向指令存于 `.study/settings.json` 的 `presetPrompt` 字段，在设置页“学习模式”里编辑（不再使用模板文件 `study-preset.md`），注入 study preset 的 system prompt（`ctx.systemPrompt.section`）。它引导模型：

- 这是学习会话，鼓励用户就任何不懂的点侧问；
- 学完可调用 `study_generate_note` 工具，把整棵会话树整理成 Markdown/HTML 笔记。

改它会影响 study preset 对话里模型的行为与工具调用时机。

## 修改模板的常见做法

- 只改样式：编辑 `direct.html.hbs` 的 `<style>`，重新点“直接生成笔记”，不调用模型。
- 只改讲义结构：编辑 `prompt.md`，重新点“用 agent 整理成讲义”。
- 旧版默认 `prompt.md` 与 `organizePrompt`（引导 `[[turn:N]]` 标记的那版）在读取时会自动跟随新的默认；你自己改过的内容保持不动。
- 只改讲义版外观：编辑 `note.md.hbs`/`note.html.hbs`，对已有 `source.md` 重新渲染。
- 改学习模式行为：在设置页编辑“学习模式（Study preset）提示词”（`presetPrompt`）。
- 恢复默认：删除对应模板文件后再生成一次，插件会重新播种内置模板；不会自动修复你改过的模板。
