import { describe, expect, it } from "vitest"
import { formatNodeTime, formatNodeTimeFull } from "../../src/core/time.ts"

describe("formatNodeTime", () => {
  const now = new Date(2026, 11, 18, 18, 30)
  const iso = (y: number, m: number, d: number, hh: number, mm: number): string => new Date(y, m, d, hh, mm).toISOString()
  it("shows HH:mm for today", () => {
    expect(formatNodeTime(iso(2026, 11, 18, 9, 5), now)).toBe("09:05")
  })
  it("shows MM-DD HH:mm for this year", () => {
    expect(formatNodeTime(iso(2026, 10, 2, 7, 40), now)).toBe("11-02 07:40")
  })
  it("shows YYYY-MM-DD for past years", () => {
    expect(formatNodeTime(iso(2025, 0, 3, 7, 40), now)).toBe("2025-01-03")
  })
  it("returns empty for invalid input", () => {
    expect(formatNodeTime("not a date", now)).toBe("")
  })
  it("formats the full tooltip time", () => {
    expect(formatNodeTimeFull(iso(2026, 11, 18, 9, 5))).toBe("2026-12-18 09:05")
  })
})
