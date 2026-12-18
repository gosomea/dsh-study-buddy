import { describe, expect, it } from "vitest"
import { FIT_MARGIN, MAX_SCALE, MIN_SCALE, centerViewport, clampScale, fitViewport, panViewport, revealViewport, wheelDelta, zoomViewport } from "../../src/client/tree/viewport.ts"

describe("clampScale", () => {
  it("keeps the readable minimum and the 200% maximum", () => {
    expect(clampScale(0.1)).toBe(MIN_SCALE)
    expect(clampScale(5)).toBe(MAX_SCALE)
    expect(clampScale(0.87)).toBe(0.87)
  })
})

describe("fitViewport", () => {
  it("fits a large tree at the minimum scale and pins the margin", () => {
    const view = fitViewport({ contentWidth: 2000, contentHeight: 1200, viewWidth: 600, viewHeight: 700 })
    expect(view.scale).toBe(MIN_SCALE)
    expect(view.x).toBe(24)
    expect(view.y).toBeGreaterThanOrEqual(24)
  })
  it("centers a small tree at 100% without zooming past it", () => {
    const view = fitViewport({ contentWidth: 300, contentHeight: 200, viewWidth: 600, viewHeight: 700 })
    expect(view.scale).toBe(1)
    expect(view.x).toBe(150)
    expect(view.y).toBe(250)
  })
})

describe("panViewport / wheelDelta", () => {
  it("pans against the wheel direction", () => {
    expect(panViewport({ x: 10, y: 20, scale: 1 }, 0, 120)).toEqual({ x: 10, y: -100, scale: 1 })
  })
  it("turns shift+vertical wheel into horizontal pan", () => {
    expect(wheelDelta({ deltaX: 0, deltaY: 50, shiftKey: true })).toEqual({ dx: 50, dy: 0 })
    expect(wheelDelta({ deltaX: 5, deltaY: 50, shiftKey: false })).toEqual({ dx: 5, dy: 50 })
  })
})

describe("zoomViewport", () => {
  it("keeps the point under the pointer fixed while zooming", () => {
    const before = { x: 0, y: 0, scale: 1 }
    const after = zoomViewport(before, 0.5, { x: 100, y: 50 }, { width: 600, height: 700 })
    expect(after.scale).toBe(1.5)
    expect(after.x + 100 * after.scale).toBeCloseTo(100)
    expect(after.y + 50 * after.scale).toBeCloseTo(50)
  })
  it("stops at the scale limits", () => {
    expect(zoomViewport({ x: 0, y: 0, scale: MIN_SCALE }, -0.1, undefined, { width: 600, height: 700 })).toEqual({ x: 0, y: 0, scale: MIN_SCALE })
    expect(zoomViewport({ x: 0, y: 0, scale: MAX_SCALE }, 0.1, undefined, { width: 600, height: 700 })).toEqual({ x: 0, y: 0, scale: MAX_SCALE })
  })
})

describe("centerViewport", () => {
  it("puts the rectangle center in the middle of the viewport", () => {
    const after = centerViewport({ x: 0, y: 0, scale: 2 }, { x: 100, y: 50, width: 40, height: 20 }, { width: 600, height: 700 })
    expect(after.x).toBe(60)
    expect(after.y).toBe(230)
  })
})
describe("revealViewport", () => {
  it("pans minimally to bring an off-screen rect back inside the margin", () => {
    const view = { width: 600, height: 700 }
    const rect = { x: 1000, y: 100, width: 100, height: 50 }
    const after = revealViewport({ x: 0, y: 0, scale: 1 }, rect, view)
    expect(after.x).toBe(view.width - FIT_MARGIN - (rect.x + rect.width))
    expect(after.y).toBe(0)
  })
  it("keeps a rect that is already visible unchanged and handles oversized rects from the top-left", () => {
    const view = { width: 600, height: 700 }
    expect(revealViewport({ x: 0, y: 0, scale: 1 }, { x: 100, y: 100, width: 100, height: 50 }, view)).toEqual({ x: 0, y: 0, scale: 1 })
    const huge = revealViewport({ x: 0, y: 0, scale: 1 }, { x: 50, y: 80, width: 2000, height: 2000 }, view)
    expect(huge.x).toBe(FIT_MARGIN - 50)
    expect(huge.y).toBe(FIT_MARGIN - 80)
  })
})
