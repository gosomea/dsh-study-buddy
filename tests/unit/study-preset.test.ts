import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const patch = readFileSync(fileURLToPath(new URL("../../presets/study.patch.yml", import.meta.url)), "utf8")

describe("study preset patch", () => {
  it("declares the study preset with the official standard tool rows plus the Study Buddy content plugin", () => {
    expect(patch).toContain("    - id: preset-study")
    expect(patch).toContain("        id: study")
    expect(patch).toContain("            name: dsh-study-buddy/preset")
    for (const row of ["persona", "agent-instructions", "time-context", "tool-bash", "tool-fs", "tool-fs-search", "tool-jobs", "tool-schedule", "tool-skill", "tool-goal", "plan-mode", "compaction-basic", "tool-subagent", "tool-ask-user", "tool-todo", "tool-web", "tool-cordis", "present", "tool-document"]) {
      expect(patch).toContain(`          - id: ${row}`)
    }
  })

  it("uses a Chinese persona prefix instead of the coding-agent English default", () => {
    expect(patch).toContain("你是 DeepSeek Harness 驱动的学习助手")
    expect(patch).not.toContain("You are a coding agent powered by the {{model}} model.")
  })
})
