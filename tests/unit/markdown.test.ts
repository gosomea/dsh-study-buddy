import { describe, expect, it } from "vitest"
import { markdownToHtml, safeUrl, escapeHtmlText } from "../../src/core/markdown.ts"

describe("markdownToHtml", () => {
  it("renders GFM blocks and inline formatting", () => {
    const html = markdownToHtml("# 标题\n\n**粗** *斜* `code` ~~删~~\n\n- a\n- b\n\n| h1 | h2 |\n|---|---|\n| 1 | 2 |\n\n```js\nconst x = 1\n```\n\n> 引用\n\n[链接](https://example.com)")
    expect(html).toContain("<h1>标题</h1>")
    expect(html).toContain("<strong>粗</strong>")
    expect(html).toContain("<em>斜</em>")
    expect(html).toContain("<code>code</code>")
    expect(html).toContain("<del>删</del>")
    expect(html).toContain("<li>a</li>")
    expect(html).toContain("<table>")
    expect(html).toContain("<th>h1</th>")
    expect(html).toContain("<pre><code class=\"language-js\">")
    expect(html).toContain("<blockquote>")
    expect(html).toContain("<a href=\"https://example.com\">链接</a>")
  })

  it("escapes raw HTML instead of executing it", () => {
    const html = markdownToHtml("<script>alert(1)</script>\n\n<img src=x onerror=alert(2)>\n\n段落 <b>粗</b>")
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("<img")
    expect(html).toContain("&lt;script&gt;")
    expect(html).toContain("&lt;img src=x onerror=alert(2)&gt;")
    expect(html).toContain("段落 &lt;b&gt;粗&lt;/b&gt;")
  })

  it("drops unsafe link and image targets but keeps their text", () => {
    const html = markdownToHtml("[点我](javascript:alert(1)) ![图](data:image/png;base64,xx) [ok](https://a.com/\"x)")
    expect(html).not.toContain("javascript:")
    expect(html).not.toContain("data:image")
    expect(html).toContain("点我")
    expect(html).toContain("图")
    expect(html).toContain("https://a.com/&quot;x")
    expect(safeUrl("  javascript:alert(1)")).toBeUndefined()
    expect(safeUrl("mailto:a@b.c")).toBe("mailto:a@b.c")
    expect(safeUrl("#turn-1")).toBe("#turn-1")
    expect(escapeHtmlText("<a>\"q\"")).toBe("&lt;a&gt;&quot;q&quot;")
  })

  it("returns an empty string for blank input", () => {
    expect(markdownToHtml("   ")).toBe("")
  })
})
