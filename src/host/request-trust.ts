import type { IncomingMessage } from 'node:http'

function isLoopbackHostname(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4 && parts[0] === '127' && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

function isLoopbackAddress(address: string | undefined): boolean {
  if (address === undefined) return false
  if (address === '::1') return true
  const ipv4 = address.startsWith('::ffff:') ? address.slice('::ffff:'.length) : address
  return isLoopbackHostname(ipv4)
}

/** Browser trust fence equivalent to the Harness loopback-only API boundary. */
export function assertTrustedStudyRequest(req: IncomingMessage): void {
  if (!isLoopbackAddress(req.socket.remoteAddress)) throw new Error('only loopback clients are allowed')
  let parsedHost: URL
  try { parsedHost = new URL(`http://${req.headers.host ?? ''}`) } catch { throw new Error('untrusted Host header') }
  if (!isLoopbackHostname(parsedHost.hostname)) throw new Error('untrusted Host header')
  if (req.headers['sec-fetch-site'] === 'cross-site') throw new Error('cross-site requests are not allowed')
  const origin = req.headers.origin
  if (origin === undefined) return
  let parsedOrigin: URL
  try { parsedOrigin = new URL(origin) } catch { throw new Error('cross-origin requests are not allowed') }
  if ((parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') || parsedOrigin.host !== parsedHost.host) {
    throw new Error('cross-origin requests are not allowed')
  }
}

export function assertJsonRequest(req: IncomingMessage): void {
  const mediaType = req.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase()
  if (mediaType !== 'application/json') throw new Error('content type must be application/json')
}
