/** Built-in note templates copied into a workspace `.study/templates` on first use. */

/** Built-in note templates copied into a workspace `.study/templates` on first use. */

export const LEGACY_DIRECT_MD = `# {{topic}}

> 生成方式：直接模板渲染（无 agent） · {{generatedAt}}
> 主线 {{stats.turnCount}} 轮 · 追问 {{stats.cardCount}} 张 · 约 {{stats.charCount}} 字

{{#each main.turns}}
## 第 {{turn}} 轮 · {{question}}

{{{answer}}}

{{#each ../cards}}
{{#if (eq anchor.turn ../turn)}}
### 追问：{{title}}

{{#each qa}}
**Q：{{question}}**

{{{answer}}}

{{/each}}
{{/if}}
{{/each}}

{{/each}}
`

export const LEGACY_DIRECT_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{topic}}</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; padding: 32px auto; max-width: 860px; font: 16px/1.7 system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: #1f2328; background: #fff; }
@media (prefers-color-scheme: dark) { body { color: #e6edf3; background: #0d1117; } .card { border-color: #30363d; background: #161b22; } }
main { padding: 0 24px; }
h1 { font-size: 26px; margin: 0 0 8px; }
.meta { color: #6e7781; font-size: 13px; margin-bottom: 24px; }
.turn { margin: 28px 0; }
.turn h2 { font-size: 19px; border-left: 4px solid #0969da; padding-left: 10px; }
.qa q { font-weight: 600; }
.card { border: 1px solid #d0d7de; border-radius: 10px; padding: 14px 16px; margin: 12px 0; background: #f6f8fa; }
.card h3 { margin: 0 0 8px; font-size: 16px; color: #0969da; }
.anchor { color: #0969da; text-decoration: none; }
footer { color: #6e7781; font-size: 12px; margin-top: 40px; }
</style>
</head>
<body>
<main>
<h1>{{topic}}</h1>
<div class="meta">直接模板渲染 · {{generatedAt}} · 主线 {{stats.turnCount}} 轮 · 追问 {{stats.cardCount}} 张</div>
{{#each main.turns}}
<section class="turn" id="turn-{{turn}}">
<h2>第 {{turn}} 轮 · {{question}}</h2>
<div class="answer">{{{answer}}}</div>
{{#each ../cards}}
{{#if (eq anchor.turn ../turn)}}
<article class="card" id="card-{{cardId}}">
<h3>{{title}}</h3>
{{#each qa}}
<div class="qa"><p><q>{{question}}</q></p>{{{answer}}}</div>
{{/each}}
</article>
{{/if}}
{{/each}}
</section>
{{/each}}
<footer>由 dsh-study-buddy 生成 · 不含工具调用与推理过程</footer>
</main>
</body>
</html>
`

export const LEGACY_NOTE_MD = `# {{topic}}

{{{source}}}
`

export const LEGACY_NOTE_HTML = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{topic}}</title>
<style>:root { color-scheme: light dark; } body { margin: 32px auto; max-width: 860px; padding: 0 24px; font: 16px/1.7 system-ui, "PingFang SC", sans-serif; }</style></head>
<body><main><h1>{{topic}}</h1>{{{source}}}</main></body></html>
`

const DIRECT_MD = `# {{topic}}

> 生成方式：直接模板渲染（无 agent） · {{generatedAt}}
> 主线 {{stats.turnCount}} 轮 · 追问 {{stats.cardCount}} 张 · 约 {{stats.charCount}} 字

{{#*inline "card"}}
{{mdHeading depth}} 追问：{{title}}

{{#each qa}}
**Q：{{question}}**

{{{answer}}}

{{/each}}
{{#each children}}
{{> card}}
{{/each}}
{{/inline}}

{{#each main.turns}}
## 第 {{turn}} 轮 · {{question}}

{{{answer}}}

{{#each cards}}
{{> card}}
{{/each}}

{{/each}}
{{#if otherCards.length}}
## 其他追问

{{#each otherCards}}
{{> card}}
{{/each}}
{{/if}}
`

const DIRECT_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{topic}}</title>
<style>
:root { color-scheme: light dark; --fg:#1f2328; --bg:#fff; --muted:#6e7781; --line:#d0d7de; --panel:#f6f8fa; --accent:#0969da; --code:#eff1f3; }
@media (prefers-color-scheme: dark) { :root { --fg:#e6edf3; --bg:#0d1117; --muted:#8b949e; --line:#30363d; --panel:#161b22; --accent:#58a6ff; --code:#1f2630; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px auto; max-width: 860px; font: 16px/1.7 system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: var(--fg); background: var(--bg); }
main { padding: 0 24px; }
h1 { font-size: 26px; margin: 0 0 8px; }
h2 { font-size: 19px; border-left: 4px solid var(--accent); padding-left: 10px; }
h3 { font-size: 16px; color: var(--accent); margin: 0 0 8px; }
h4 { font-size: 15px; color: var(--accent); margin: 12px 0 4px; }
.meta { color: var(--muted); font-size: 13px; margin-bottom: 24px; }
.turn { margin: 28px 0; }
.qa q { font-weight: 600; }
.answer p:first-child, .qa p:first-child { margin-top: 0; }
.card { border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; margin: 12px 0; background: var(--panel); }
.card .card { background: transparent; margin: 10px 0 4px; border-left: 3px solid var(--accent); border-radius: 6px; }
.card h4 { margin-top: 10px; }
.anchor { color: var(--accent); text-decoration: none; }
blockquote { margin: 12px 0; padding: 2px 12px; border-left: 3px solid var(--line); color: var(--muted); }
code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; background: var(--code); border-radius: 4px; padding: 1px 4px; }
pre { background: var(--code); border-radius: 8px; padding: 12px 14px; overflow-x: auto; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; width: 100%; margin: 12px 0; }
th, td { border: 1px solid var(--line); padding: 6px 10px; text-align: left; vertical-align: top; }
th { background: var(--panel); }
img { max-width: 100%; }
ul, ol { padding-left: 24px; }
hr { border: 0; border-top: 1px solid var(--line); margin: 20px 0; }
footer { color: var(--muted); font-size: 12px; margin-top: 40px; }
@media print { body { background: #fff; color: #000; padding: 0; max-width: none; } .card { break-inside: avoid; } }
</style>
</head>
<body>
<main>
{{#*inline "card"}}
<article class="card" id="card-{{nodeId}}">
<h3>{{title}}</h3>
{{#each qa}}
<div class="qa"><p><q>{{question}}</q></p>{{{answer}}}</div>
{{/each}}
{{#each children}}
{{> card}}
{{/each}}
</article>
{{/inline}}
<h1>{{topic}}</h1>
<div class="meta">直接模板渲染 · {{generatedAt}} · 主线 {{stats.turnCount}} 轮 · 追问 {{stats.cardCount}} 张</div>
{{#each main.turns}}
<section class="turn" id="turn-{{turn}}">
<h2>第 {{turn}} 轮 · {{question}}</h2>
<div class="answer">{{{answer}}}</div>
{{#each cards}}
{{> card}}
{{/each}}
</section>
{{/each}}
{{#if otherCards.length}}
<section class="turn" id="other-cards">
<h2>其他追问</h2>
{{#each otherCards}}
{{> card}}
{{/each}}
</section>
{{/if}}
<footer>由 dsh-study-buddy 生成 · 不含工具调用与推理过程</footer>
</main>
</body>
</html>
`

const NOTE_MD = `# {{topic}}

{{{source}}}
`

const NOTE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{topic}}</title>
<style>
:root { color-scheme: light dark; --fg:#1f2328; --bg:#fff; --muted:#6e7781; --line:#d0d7de; --panel:#f6f8fa; --accent:#0969da; --code:#eff1f3; }
@media (prefers-color-scheme: dark) { :root { --fg:#e6edf3; --bg:#0d1117; --muted:#8b949e; --line:#30363d; --panel:#161b22; --accent:#58a6ff; --code:#1f2630; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px auto; max-width: 860px; font: 16px/1.7 system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: var(--fg); background: var(--bg); }
main { padding: 0 24px; }
h1 { font-size: 26px; margin: 0 0 16px; }
h2 { font-size: 21px; border-left: 4px solid var(--accent); padding-left: 10px; margin-top: 28px; }
h3 { font-size: 17px; margin-top: 22px; }
a { color: var(--accent); }
blockquote { margin: 12px 0; padding: 2px 12px; border-left: 3px solid var(--line); color: var(--muted); }
code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; background: var(--code); border-radius: 4px; padding: 1px 4px; }
pre { background: var(--code); border-radius: 8px; padding: 12px 14px; overflow-x: auto; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; width: 100%; margin: 12px 0; }
th, td { border: 1px solid var(--line); padding: 6px 10px; text-align: left; vertical-align: top; }
th { background: var(--panel); }
img { max-width: 100%; }
ul, ol { padding-left: 24px; }
li.task-list-item { list-style: none; }
hr { border: 0; border-top: 1px solid var(--line); margin: 20px 0; }
@media print { body { background: #fff; color: #000; padding: 0; max-width: none; } h2, h3 { break-after: avoid; } pre, table, blockquote { break-inside: avoid; } }
</style>
</head>
<body><main><h1>{{topic}}</h1>{{{source}}}</main></body>
</html>
`
const PROMPT_MD = `你是一位严谨的学习笔记整理者。下面是一个学习会话的素材（主线问答与所有追问）。请把学习内容提炼成一份可复习的总结笔记。

要求：
- 只输出总结正文：按主题重新组织知识点、关键结论、公式、数字、反例、易错点与类比等；
- 不要罗列节点清单或“节点地图”，不要输出节点 ID、内部路径或引用标记；
- 不要重复输出标题（标题由笔记模板生成），直接从章节正文开始；
- 保留所有关键结论与数字，不确定的内容明确标注“待核实”；
- 只输出 Markdown 正文，不要输出 HTML 骨架，不要包含工具调用。
- 语言与素材保持一致（中文素材输出中文）。

素材：
{{corpus}}
`

export const BUILTIN_TEMPLATES: Record<'direct.md.hbs' | 'direct.html.hbs' | 'note.md.hbs' | 'note.html.hbs' | 'prompt.md', string> = {
  'direct.md.hbs': DIRECT_MD,
  'direct.html.hbs': DIRECT_HTML,
  'note.md.hbs': NOTE_MD,
  'note.html.hbs': NOTE_HTML,
  'prompt.md': PROMPT_MD,
}
