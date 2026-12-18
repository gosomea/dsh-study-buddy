/** Pure local-time formatting for node cards. */

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** Parse an ISO timestamp; invalid input yields undefined. */
function parse(iso: string): Date | undefined {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? undefined : date
}

/** Compact card time: today HH:mm, this year MM-DD HH:mm, earlier YYYY-MM-DD. */
export function formatNodeTime(iso: string, now: Date = new Date()): string {
  const date = parse(iso)
  if (date === undefined) return ''
  const hm = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
  if (sameDay) return hm
  if (date.getFullYear() === now.getFullYear()) return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${hm}`
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Full local timestamp for the card tooltip. */
export function formatNodeTimeFull(iso: string): string {
  const date = parse(iso)
  if (date === undefined) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}
