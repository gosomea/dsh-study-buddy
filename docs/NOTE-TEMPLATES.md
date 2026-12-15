# 笔记模板说明

模板目录默认在工作区的 `.study/templates/`（插件配置 `templateDir` 可改）。首次使用时若目录为空，插件会把内置模板复制进去；之后不会自动覆盖你修改过的文件。

| 文件 | 用途 | 何时读取 |
| --- | --- | --- |
| `direct.md.hbs` | 直接路径的 Markdown 模板 | 每次“直接生成笔记” |
| `direct.html.hbs` | 直接路径的 HTML 单文件模板 | 每次“直接生成笔记” |
| `note.md.hbs` | agent 讲义源文本 → Markdown 模板 | agent 路径完成后渲染 |
| `note.html.hbs` | agent 讲义源文本 → HTML 模板 | agent 路径完成后渲染 |
| `prompt.md` | agent 讲义化提示词（含 `{{corpus}}`） | 每次 agent 生成前 |

## 直接路径变量

```
{{topic}} {{generatedAt}} {{stats.turnCount}} {{stats.cardCount}} {{stats.questionCount}} {{stats.charCount}}
{{#each main.turns}} {{turn}} {{seq}} {{question}} {{{answer}}} {{/each}}
{{#each cards}} {{cardId}} {{title}} {{anchor.turn}} {{anchor.kind}} {{anchor.quote}} {{included}} {{#each qa}}{{question}} {{{answer}}}{{/each}} {{/each}}
```

- 三个花括号 `{{{answer}}}` 不转义（回答本来就是 Markdown）；两个花括号会转义 HTML。
- 可用辅助函数：`eq a b`（相等比较）、`json value`（转义后的 JSON）。
- 直接路径下 `{{{answer}}}` 原样输出 Markdown；HTML 模板做了轻量的标题/加粗/行内代码转换（完整 Markdown 渲染不是 v0.1 内置能力）。

## agent 讲义源文本锚点

在 `prompt.md` 引导 agent 输出 `[[turn:N]]` 与 `[[card:ID]]`。渲染时：

- Markdown 输出变成 `[第 N 轮](#turn-N)`、`[追问 ID](#card-ID)`；
- HTML 输出变成 `<a class="study-anchor" href="#...">`；
- 不认识的标记原样保留，不会悄悄消失。

## 修改模板的常见做法

- 只改样式：编辑 `direct.html.hbs` 的 `<style>`，重新点“直接生成笔记”，不调用模型。
- 只改讲义结构：编辑 `prompt.md`，重新点“用 agent 整理成讲义”。
- 只改讲义版外观：编辑 `note.md.hbs` / `note.html.hbs`，对已有 `source.md` 重新渲染（v0.1 的 API 已有 `renderAgentNote`，UI 的重渲染按钮在路线图阶段 3）。
- 恢复默认：删除对应模板文件后再生成一次，或手动从 [设计图](../docs/design/) 之外的内置模板复制；插件不会自动修复用户修改过的模板。
