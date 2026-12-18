/** Pure tree-viewport math: fit, wheel pan, pointer-focused zoom. */

export interface Viewport { x: number; y: number; scale: number }

/** Smallest zoom that still keeps a card readable on the right sidebar. */
export const MIN_SCALE = 0.6
export const MAX_SCALE = 2
/** Inner margin kept by fit-to-window. */
export const FIT_MARGIN = 24

/** Clamp one candidate scale into the allowed range. */
export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(scale * 100) / 100))
}

/** Fit a content box into the viewport, up to 100%, centered when there is spare room. */
export function fitViewport(input: {
  contentWidth: number
  contentHeight: number
  viewWidth: number
  viewHeight: number
  margin?: number
}): Viewport {
  const margin = input.margin ?? FIT_MARGIN
  const availableWidth = Math.max(1, input.viewWidth - margin * 2)
  const availableHeight = Math.max(1, input.viewHeight - margin * 2)
  const scale = clampScale(Math.min(1, Math.min(availableWidth / Math.max(1, input.contentWidth), availableHeight / Math.max(1, input.contentHeight))))
  return {
    scale,
    x: Math.max(margin, (input.viewWidth - input.contentWidth * scale) / 2),
    y: Math.max(margin, (input.viewHeight - input.contentHeight * scale) / 2),
  }
}

/** Pan the canvas by one wheel delta (CSS pixels). */
export function panViewport(prev: Viewport, dx: number, dy: number): Viewport {
  return { ...prev, x: prev.x - dx, y: prev.y - dy }
}

/** Resolve the wheel delta into canvas movement, with Shift turning vertical wheel into horizontal pan. */
export function wheelDelta(event: { deltaX: number; deltaY: number; shiftKey: boolean }): { dx: number; dy: number } {
  if (event.shiftKey && event.deltaX === 0) return { dx: event.deltaY, dy: 0 }
  return { dx: event.deltaX, dy: event.deltaY }
}

/** Zoom one step around a pointer (or the viewport center when no point is given). */
export function zoomViewport(prev: Viewport, delta: number, point: { x: number; y: number } | undefined, view: { width: number; height: number }): Viewport {
  const scale = clampScale(prev.scale + delta)
  if (scale === prev.scale) return prev
  const cx = point === undefined ? view.width / 2 : point.x
  const cy = point === undefined ? view.height / 2 : point.y
  const ratio = scale / prev.scale
  return { scale, x: cx - (cx - prev.x) * ratio, y: cy - (cy - prev.y) * ratio }
}

/** Pan minimally so a content rectangle is visible without changing zoom (oversized rectangles align their top-left). */
export function revealViewport(prev: Viewport, rect: { x: number; y: number; width: number; height: number }, view: { width: number; height: number }, margin: number = FIT_MARGIN): Viewport {
  const x0 = prev.x + rect.x * prev.scale
  const y0 = prev.y + rect.y * prev.scale
  const x1 = x0 + rect.width * prev.scale
  const y1 = y0 + rect.height * prev.scale
  let dx = 0
  let dy = 0
  if (x1 - x0 >= view.width - margin * 2) dx = margin - x0
  else if (x0 < margin) dx = margin - x0
  else if (x1 > view.width - margin) dx = view.width - margin - x1
  if (y1 - y0 >= view.height - margin * 2) dy = margin - y0
  else if (y0 < margin) dy = margin - y0
  else if (y1 > view.height - margin) dy = view.height - margin - y1
  if (dx === 0 && dy === 0) return prev
  return { ...prev, x: prev.x + dx, y: prev.y + dy }
}

/** Center one content rectangle in the viewport without changing zoom. */
export function centerViewport(prev: Viewport, rect: { x: number; y: number; width: number; height: number }, view: { width: number; height: number }): Viewport {
  return {
    scale: prev.scale,
    x: view.width / 2 - (rect.x + rect.width / 2) * prev.scale,
    y: view.height / 2 - (rect.y + rect.height / 2) * prev.scale,
  }
}
