import { describe, expect, it } from "vitest"
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { renderDirect, renderAgentSource } from "../../src/core/note.ts"
import { BUILTIN_TEMPLATES, LEGACY_DIRECT_HTML, LEGACY_DIRECT_MD, LEGACY_NOTE_HTML } from "../../src/core/builtin-templates.ts"
import { loadTemplates } from "../../src/core/templates.ts"
import type { StudyCorpus } from "../../src/contract/types.ts"

function corpus(): StudyCorpus {
  return {
    format: "study-buddy-corpus/1",
    topic: "KV Cache 主题",
    generatedAt: "2026-12-18T00:00:00.000Z",
    main: {
      sessionId: "session-main" as never,
      title: "KV Cache 主题",
      turns: [
        { turn: 1, seq: 0, question: "什么是 KV Cache？", answer: "**要点**：`K` 与 `V`。\n\n| a | b |\n|---|---|\n| 1 | 2 |" },
        { turn: 2, seq: 5, question: "怎么复用？", answer: "按前缀复用。" },
      ],
    },
    cards: [
      { nodeId: "card_a", anchor: { kind: "turn", turn: 1, seq: 0 }, title: "顶层追问", included: true, depth: 1, qa: [{ question: "q1", answer: "**答**\n\n- x\n- y\n\n```js\nconst a = 1\n```" }], status: "done" },
      { nodeId: "card_a1", parentNodeId: "card_a", parentTitle: "顶层追问", anchor: { kind: "turn", turn: 7, seq: 9 }, title: "嵌套追问", included: true, depth: 2, qa: [{ question: "q2", answer: "嵌套答" }], status: "done" },
      { nodeId: "card_orphan", anchor: { kind: "turn", turn: 99, seq: 99 }, title: "挂不上主线的追问", included: true, depth: 1, qa: [{ question: "q3", answer: "其他答" }], status: "done" },
    ],
    stats: { turnCount: 2, cardCount: 3, questionCount: 6, charCount: 10 },
  }
}

describe("direct templates with card hierarchy", () => {
  it("nests cards under their parent and attaches top-level cards to the anchored mainline turn", () => {
    const rendered = renderDirect(corpus(), BUILTIN_TEMPLATES)
    // top-level card under turn 1
    expect(rendered.markdown.indexOf("## 第 1 轮")).toBeLessThan(rendered.markdown.indexOf("追问：顶层追问"))
    // nested card comes after its parent, not attached by its own (parent-session) turn 7
    const parentIndex = rendered.markdown.indexOf("追问：顶层追问")
    const childIndex = rendered.markdown.indexOf("追问：嵌套追问")
    expect(childIndex).toBeGreaterThan(parentIndex)
    expect(rendered.markdown).toContain("#### 追问：顶层追问")
    expect(rendered.markdown).toContain("##### 追问：嵌套追问")
    expect(rendered.markdown).toContain("## 其他追问")
    expect(rendered.markdown).toContain("追问：挂不上主线的追问")
    // no node ids or anchors leak into the note
    expect(rendered.markdown).not.toContain("card_a")
    expect(rendered.markdown).not.toContain("[[turn:")
  })

  it("renders full Markdown to HTML and escapes raw HTML", () => {
    const c = corpus()
    ;(c.main.turns[0] as { answer: string }).answer += "\n\n<script>alert(1)</script> [坏](javascript:alert(1))"
    const rendered = renderDirect(c, BUILTIN_TEMPLATES)
    expect(rendered.html).toContain("<table>")
    expect(rendered.html).toContain('<pre><code class="language-js">')
    expect(rendered.html).toContain("<strong>要点</strong>")
    expect(rendered.html).toContain("<code>K</code>")
    expect(rendered.html).toContain("<li>x</li>")
    expect(rendered.html).not.toContain("<script>")
    expect(rendered.html).not.toContain('href="javascript:')
    expect(rendered.html).toContain("&lt;script&gt;")
    // card html gets the same full Markdown render
    expect(rendered.html).toContain("<li>x</li>")
    // nesting order in HTML: nested article inside parent article
    const parentStart = rendered.html.indexOf('id="card-card_a"')
    const childStart = rendered.html.indexOf('id="card-card_a1"')
    expect(childStart).toBeGreaterThan(parentStart)
    expect(rendered.html).toContain("其他追问")
  })

  it("renders the agent source Markdown to full HTML and keeps Markdown source intact", () => {
    const source = "# KV Cache 主题\n\n## 要点\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- 列表项\n\n**粗体** 与 `code` 与 [[turn:1]]"
    const rendered = renderAgentSource(source, corpus(), BUILTIN_TEMPLATES)
    expect(rendered.markdown).not.toContain("[[turn:1]]")
    expect(rendered.markdown).toContain("| a | b |")
    expect(rendered.html).toContain("<table>")
    expect(rendered.html).toContain("<li>列表项</li>")
    expect(rendered.html).toContain("<strong>粗体</strong>")
    expect(rendered.html).not.toContain("[[turn:1]]")
  })
})

describe("legacy template migration", () => {
  for (const [file, legacy] of [
    ["direct.md.hbs", LEGACY_DIRECT_MD],
    ["direct.html.hbs", LEGACY_DIRECT_HTML],
    ["note.html.hbs", LEGACY_NOTE_HTML],
  ] as const) {
    it(`replaces an untouched legacy ${file} with the new built-in`, async () => {
      const dir = await mkdtemp(join(tmpdir(), "sb-tpl-mig-"))
      await mkdir(join(dir, ".study/templates"), { recursive: true })
      await writeFile(join(dir, ".study/templates", file), legacy, "utf8")
      const templates = await loadTemplates(join(dir, ".study/templates"), true)
      expect(templates[file]).toBe(BUILTIN_TEMPLATES[file])
      expect(await readFile(join(dir, ".study/templates", file), "utf8")).toBe(BUILTIN_TEMPLATES[file])
      await rm(dir, { recursive: true, force: true })
    })
  }
  it("keeps a user-edited template", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sb-tpl-custom-"))
    await mkdir(join(dir, ".study/templates"), { recursive: true })
    await writeFile(join(dir, ".study/templates/direct.html.hbs"), "my custom {{topic}}", "utf8")
    const templates = await loadTemplates(join(dir, ".study/templates"), true)
    expect(templates["direct.html.hbs"]).toBe("my custom {{topic}}")
    await rm(dir, { recursive: true, force: true })
  })
})
