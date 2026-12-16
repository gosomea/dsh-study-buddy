/** HTTP routes for the study-buddy Host service under /study-buddy/v1. One prefix route dispatches every path and method; the Web server rejects duplicate (kind, path) registrations. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { WebServer } from '@deepseek-ai/dsh-host-webserver'
import { STUDY_API_PREFIX } from '../contract/protocol.ts'
import type { CreateProjectRequest, StudyAnchor, StudyCard } from '../contract/types.ts'
import { StudyServiceError, type StudyService } from './service.ts'
import { assertJsonRequest, assertTrustedStudyRequest } from './request-trust.ts'

const MAX_BODY_BYTES = 1024 * 1024
const PATCHABLE_CARD_FIELDS = ['title', 'included', 'tags', 'anchor', 'contextMode'] as const
const PATCHABLE_PROJECT_FIELDS = ['name', 'description', 'ownerDir', 'sourceDirs', 'archived', 'mainSessionId'] as const

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) })
  res.end(body)
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new StudyServiceError('request body is too large', 413)
    chunks.push(buffer)
  }
  if (chunks.length === 0) throw new StudyServiceError('JSON body is required')
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T
  } catch {
    throw new StudyServiceError('invalid JSON body')
  }
}

function methodNotAllowed(res: ServerResponse, allow: string): void {
  res.setHeader('allow', allow)
  sendJson(res, 405, { error: 'method not allowed' })
}

function requireMethod(req: IncomingMessage, res: ServerResponse, allowed: readonly string[]): boolean {
  if (req.method !== undefined && allowed.includes(req.method)) return true
  methodNotAllowed(res, allowed.join(', '))
  return false
}

function pickFields<T extends object>(value: unknown, fields: readonly string[]): Partial<T> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new StudyServiceError('patch must be an object')
  const source = value as Record<string, unknown>
  const result: Record<string, unknown> = {}
  for (const field of fields) if (field in source) result[field] = source[field]
  return result as Partial<T>
}

function validateAnchor(value: unknown): StudyAnchor {
  if (value === null || typeof value !== 'object') throw new StudyServiceError('anchor is required')
  const anchor = value as Record<string, unknown>
  if (anchor.kind !== 'turn' && anchor.kind !== 'quote' && anchor.kind !== 'card-message') throw new StudyServiceError('invalid anchor kind')
  if (typeof anchor.turn !== 'number' || !Number.isInteger(anchor.turn) || anchor.turn < 1) throw new StudyServiceError('invalid anchor turn')
  if (typeof anchor.seq !== 'number' || !Number.isInteger(anchor.seq) || anchor.seq < 0) throw new StudyServiceError('invalid anchor seq')
  if (anchor.quote !== undefined && typeof anchor.quote !== 'string') throw new StudyServiceError('invalid anchor quote')
  if (anchor.parentCardId !== undefined && typeof anchor.parentCardId !== 'string') throw new StudyServiceError('invalid parent card')
  if (anchor.parentMessageSeq !== undefined && typeof anchor.parentMessageSeq !== 'number') throw new StudyServiceError('invalid parent message')
  return {
    kind: anchor.kind,
    turn: anchor.turn,
    seq: anchor.seq,
    ...(anchor.quote === undefined ? {} : { quote: anchor.quote }),
    ...(anchor.parentCardId === undefined ? {} : { parentCardId: anchor.parentCardId }),
    ...(anchor.parentMessageSeq === undefined ? {} : { parentMessageSeq: anchor.parentMessageSeq }),
  }
}

/**
 * Register the plugin's HTTP routes on the Web server.
 * @param webServer - DSH Web server service.
 * @param service - Study service.
 * @param resolveWorkspace - Workspace root for an explicit workspace query or session id.
 * @returns Disposer removing the route.
 */
export function registerStudyRoutes(
  webServer: WebServer,
  service: StudyService,
  resolveWorkspace: (workspace: string | undefined, sessionId?: string) => Promise<string | undefined>,
): () => void {
  const workspaceOf = async (url: URL, sessionId?: string): Promise<string> => {
    const root = await resolveWorkspace(url.searchParams.get('workspace') ?? undefined, sessionId)
    if (root === undefined) throw new StudyServiceError('workspace not found', 404)
    return root
  }
  const part = (parts: readonly string[], index: number): string => {
    const value = parts[index]
    if (value === undefined) throw new StudyServiceError('missing id', 400)
    return decodeURIComponent(value)
  }

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      assertTrustedStudyRequest(req)
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`)
      const parts = url.pathname.split('/').filter(segment => segment !== '')
      if (parts[0] !== 'study-buddy' || parts[1] !== 'v1') { sendJson(res, 404, { error: 'not found' }); return }
      const resource = parts[2] ?? ''

      if (resource === 'health' && parts.length === 3) {
        if (!requireMethod(req, res, ['GET'])) return
        sendJson(res, 200, { ok: true })
        return
      }
      if (resource === 'tree' && parts.length === 3) {
        if (!requireMethod(req, res, ['GET'])) return
        const root = await workspaceOf(url)
        const depth = Number(url.searchParams.get('depth') ?? '3')
        sendJson(res, 200, { tree: await service.readTree(root, Number.isFinite(depth) ? Math.min(Math.max(depth, 0), 8) : 3) })
        return
      }
      if (resource === 'projects' && parts.length === 3) {
        if (req.method === 'GET') {
          sendJson(res, 200, { projects: await service.listProjects(await workspaceOf(url)) })
          return
        }
        if (req.method === 'POST') {
          assertJsonRequest(req)
          const root = await workspaceOf(url)
          sendJson(res, 201, { project: await service.createProject(root, await readJson<CreateProjectRequest>(req)) })
          return
        }
        methodNotAllowed(res, 'GET, POST')
        return
      }
      if (resource === 'projects' && parts.length === 4) {
        const id = part(parts, 3)
        if (req.method === 'PATCH') {
          assertJsonRequest(req)
          const patch = pickFields<Record<string, unknown>>(await readJson(req), PATCHABLE_PROJECT_FIELDS)
          sendJson(res, 200, { project: await service.updateProject(await workspaceOf(url), id, patch) })
          return
        }
        if (req.method === 'DELETE') {
          await service.deleteProject(await workspaceOf(url), id)
          sendJson(res, 200, { ok: true })
          return
        }
        methodNotAllowed(res, 'PATCH, DELETE')
        return
      }
      if (resource === 'projects' && parts.length === 5 && parts[4] === 'session') {
        if (!requireMethod(req, res, ['POST'])) return
        assertJsonRequest(req)
        const id = part(parts, 3)
        const body = await readJson<{ sessionId?: string }>(req)
        if (typeof body.sessionId !== 'string' || body.sessionId === '') throw new StudyServiceError('sessionId is required')
        const root = await workspaceOf(url)
        sendJson(res, 200, { project: await service.bindProjectSession(root, id, body.sessionId) })
        return
      }
      if (resource === 'maps' && parts.length === 4) {
        const sessionId = part(parts, 3)
        if (req.method === 'GET') {
          sendJson(res, 200, await service.readMapDetail(sessionId))
          return
        }
        if (req.method === 'POST') {
          assertJsonRequest(req)
          const body = await readJson<{ title?: string; anchor?: unknown; contextMode?: StudyCard['contextMode']; included?: boolean; parentCardId?: string }>(req)
          const anchor = validateAnchor(body.anchor)
          sendJson(res, 201, {
            card: await service.createCard(sessionId, {
              anchor,
              ...(body.title === undefined ? {} : { title: body.title }),
              ...(body.contextMode === undefined ? {} : { contextMode: body.contextMode }),
              ...(body.included === undefined ? {} : { included: body.included }),
              ...(body.parentCardId === undefined ? {} : { parentCardId: body.parentCardId }),
            }),
          })
          return
        }
        methodNotAllowed(res, 'GET, POST')
        return
      }
      if (resource === 'maps' && parts.length === 6 && parts[4] === 'cards') {
        const sessionId = part(parts, 3)
        const cardId = part(parts, 5)
        if (req.method === 'PATCH') {
          assertJsonRequest(req)
          const body = await readJson<{ action?: 'ask' | 'followUp'; text?: string; patch?: unknown }>(req)
          if (body.action === 'ask') {
            sendJson(res, 200, { card: await service.askCard(sessionId, cardId, body.text ?? '') })
            return
          }
          if (body.action === 'followUp') {
            await service.followUp(sessionId, cardId, body.text ?? '')
            sendJson(res, 200, { ok: true })
            return
          }
          sendJson(res, 200, { card: await service.updateCard(sessionId, cardId, pickFields<Partial<StudyCard>>(body.patch, PATCHABLE_CARD_FIELDS) as never) })
          return
        }
        if (req.method === 'DELETE') {
          await service.deleteCard(sessionId, cardId)
          sendJson(res, 200, { ok: true })
          return
        }
        methodNotAllowed(res, 'PATCH, DELETE')
        return
      }
      if (resource === 'maps' && parts.length === 7 && parts[4] === 'cards' && parts[6] === 'thread') {
        if (!requireMethod(req, res, ['GET'])) return
        sendJson(res, 200, await service.readCardThread(part(parts, 3), part(parts, 5)))
        return
      }
      if (resource === 'mainline' && parts.length === 4) {
        if (!requireMethod(req, res, ['GET'])) return
        sendJson(res, 200, await service.readMainline(part(parts, 3)))
        return
      }
      if (resource === 'notes' && parts.length === 4) {
        const sessionId = part(parts, 3)
        if (req.method === 'GET') {
          sendJson(res, 200, { versions: await service.listNoteVersions(sessionId) })
          return
        }
        if (req.method === 'POST') {
          assertJsonRequest(req)
          const body = await readJson<{ action?: 'direct' | 'agent' | 'agentSource'; includeAll?: boolean; source?: string }>(req)
          const includeAll = body.includeAll === undefined ? {} : { includeAll: body.includeAll }
          if (body.action === 'agentSource' && typeof body.source === 'string') {
            sendJson(res, 201, await service.renderAgentNote(sessionId, body.source))
            return
          }
          if (body.action === 'agent') {
            sendJson(res, 201, await service.generateAgent(sessionId, includeAll))
            return
          }
          sendJson(res, 201, await service.generateDirect(sessionId, includeAll))
          return
        }
        methodNotAllowed(res, 'GET, POST')
        return
      }
      if (resource === 'notes' && parts.length === 5) {
        if (!requireMethod(req, res, ['GET'])) return
        sendJson(res, 200, await service.readNoteVersion(part(parts, 3), part(parts, 4)))
        return
      }
      sendJson(res, 404, { error: 'not found' })
    } catch (error: unknown) {
      const status = error instanceof StudyServiceError ? error.status : 400
      if (!res.headersSent) sendJson(res, status, { error: error instanceof Error ? error.message : String(error) })
      else res.end()
    }
  }

  return webServer.register({ kind: 'prefix', path: STUDY_API_PREFIX, handler: handle })
}