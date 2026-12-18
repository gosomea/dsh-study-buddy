/** HTTP routes for the study-buddy Host service under /study-buddy/v1. One prefix route dispatches every path and method. */
import type { IncomingMessage, ServerResponse } from "node:http"
import type { WebServer } from "@deepseek-ai/dsh-host-webserver"
import { STUDY_API_PREFIX } from "../contract/protocol.ts"
import type { CreateNodeRequest, StudyAnchor } from "../contract/types.ts"
import { StudyServiceError, type StudyService } from "./service.ts"
import { assertJsonRequest, assertTrustedStudyRequest } from "./request-trust.ts"

const MAX_BODY_BYTES = 1024 * 1024

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body) })
  res.end(body)
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new StudyServiceError("request body is too large", 413)
    chunks.push(buffer)
  }
  if (chunks.length === 0) throw new StudyServiceError("JSON body is required")
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T
  } catch {
    throw new StudyServiceError("invalid JSON body")
  }
}

function methodNotAllowed(res: ServerResponse, allow: string): void {
  res.setHeader("allow", allow)
  sendJson(res, 405, { error: "method not allowed" })
}

function requireMethod(req: IncomingMessage, res: ServerResponse, allowed: readonly string[]): boolean {
  if (req.method !== undefined && allowed.includes(req.method)) return true
  methodNotAllowed(res, allowed.join(", "))
  return false
}

function validateAnchor(value: unknown): StudyAnchor {
  if (value === null || typeof value !== "object") throw new StudyServiceError("anchor is required")
  const anchor = value as Record<string, unknown>
  if (anchor.kind !== "turn" && anchor.kind !== "quote") throw new StudyServiceError("invalid anchor kind")
  if (typeof anchor.turn !== "number" || !Number.isInteger(anchor.turn) || anchor.turn < 1) throw new StudyServiceError("invalid anchor turn")
  if (typeof anchor.seq !== "number" || !Number.isInteger(anchor.seq) || anchor.seq < 0) throw new StudyServiceError("invalid anchor seq")
  if (anchor.quote !== undefined && typeof anchor.quote !== "string") throw new StudyServiceError("invalid anchor quote")
  return {
    kind: anchor.kind,
    turn: anchor.turn,
    seq: anchor.seq,
    ...(anchor.quote === undefined ? {} : { quote: anchor.quote }),
  }
}

/** Register the plugin's HTTP routes on the Web server. */
export function registerStudyRoutes(
  webServer: WebServer,
  service: StudyService,
): () => void {
  const part = (parts: readonly string[], index: number): string => {
    const value = parts[index]
    if (value === undefined) throw new StudyServiceError("missing id", 400)
    return decodeURIComponent(value)
  }

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      assertTrustedStudyRequest(req)
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`)
      const parts = url.pathname.split("/").filter(segment => segment !== "")
      if (parts[0] !== "study-buddy" || parts[1] !== "v1") { sendJson(res, 404, { error: "not found" }); return }
      const resource = parts[2] ?? ""

      if (resource === "health" && parts.length === 3) {
        if (!requireMethod(req, res, ["GET"])) return
        sendJson(res, 200, { ok: true })
        return
      }

      // GET /trees/<mainSessionId>  → StudyTreeView
      if (resource === "trees" && parts.length === 4) {
        if (!requireMethod(req, res, ["GET"])) return
        sendJson(res, 200, await service.readTreeView(part(parts, 3)))
        return
      }

      // POST /trees/<mainSessionId>/nodes  → create child node
      if (resource === "trees" && parts.length === 5 && parts[4] === "nodes") {
        if (!requireMethod(req, res, ["POST"])) return
        assertJsonRequest(req)
        const mainSessionId = part(parts, 3)
        const body = await readJson<{ parentNodeId?: string; anchor?: unknown; requestKey?: string; title?: string; agentPreset?: string; kind?: string }>(req)
        if (typeof body.parentNodeId !== "string" || body.parentNodeId === "") throw new StudyServiceError("parentNodeId is required")
        if (typeof body.requestKey !== "string" || body.requestKey === "") throw new StudyServiceError("requestKey is required")
        const request: CreateNodeRequest = {
          parentNodeId: body.parentNodeId,
          anchor: validateAnchor(body.anchor),
          requestKey: body.requestKey,
          ...(body.title === undefined ? {} : { title: body.title }),
          ...(body.agentPreset === undefined ? {} : { agentPreset: body.agentPreset }),
          ...(body.kind === "organize" ? { kind: "organize" as const } : {}),
        }
        sendJson(res, 201, { node: await service.createNode(mainSessionId, request) })
        return
      }

      // PATCH/DELETE /trees/<mainSessionId>/nodes/<nodeId>
      if (resource === "trees" && parts.length === 6 && parts[4] === "nodes") {
        const mainSessionId = part(parts, 3)
        const nodeId = part(parts, 5)
        if (req.method === "PATCH") {
          assertJsonRequest(req)
          const body = await readJson<{ title?: string; included?: boolean }>(req)
          sendJson(res, 200, { node: await service.updateNode(mainSessionId, nodeId, body) })
          return
        }
        if (req.method === "DELETE") {
          await service.deleteNode(mainSessionId, nodeId)
          sendJson(res, 200, { ok: true })
          return
        }
        methodNotAllowed(res, "PATCH, DELETE")
        return
      }

      // GET /mainline/<mainSessionId>
      if (resource === "mainline" && parts.length === 4) {
        if (!requireMethod(req, res, ["GET"])) return
        sendJson(res, 200, await service.readMainline(part(parts, 3)))
        return
      }

      // GET/POST /notes/<mainSessionId>
      if (resource === "notes" && parts.length === 4) {
        const mainSessionId = part(parts, 3)
        if (req.method === "GET") {
          sendJson(res, 200, { versions: await service.listNoteVersions(mainSessionId) })
          return
        }
        if (req.method === "POST") {
          assertJsonRequest(req)
          const body = await readJson<{ action?: "direct" | "agent"; includeAll?: boolean }>(req)
          const includeAll = body.includeAll === true
          if (body.action === "agent") {
            sendJson(res, 201, await service.generateAgent(mainSessionId, { includeAll }))
            return
          }
          sendJson(res, 201, await service.generateDirect(mainSessionId, { includeAll }))
          return
        }
        methodNotAllowed(res, "GET, POST")
        return
      }

      // GET/PATCH /settings/<mainSessionId>
      if (resource === "settings" && parts.length === 4) {
        const sessionId = part(parts, 3)
        if (req.method === "GET") {
          sendJson(res, 200, { settings: await service.readSettingsFor(sessionId) })
          return
        }
        if (req.method === "PATCH") {
          assertJsonRequest(req)
          const body = await readJson<Record<string, unknown>>(req)
          const patch: Record<string, unknown> = {}
          for (const key of ["presetPrompt", "organizePrompt", "templateDir", "notesDir"] as const) {
            if (key in body) patch[key] = body[key]
          }
          sendJson(res, 200, { settings: await service.updateSettingsFor(sessionId, patch as never) })
          return
        }
        methodNotAllowed(res, "GET, PATCH")
        return
      }

      // GET /notes/<mainSessionId>/<versionId>
      if (resource === "notes" && parts.length === 5) {
        if (!requireMethod(req, res, ["GET"])) return
        sendJson(res, 200, await service.readNoteVersion(part(parts, 3), part(parts, 4)))
        return
      }

      // POST /organize/<mainSessionId>  → create the Study mock node with the organize prompt pre-filled
      if (resource === "organize" && parts.length === 4) {
        if (!requireMethod(req, res, ["POST"])) return
        assertJsonRequest(req)
        sendJson(res, 201, await service.createOrganizeNode(part(parts, 3)))
        return
      }

      // GET /templates/<mainSessionId>  → list template files with content
      if (resource === "templates" && parts.length === 4) {
        if (!requireMethod(req, res, ["GET"])) return
        sendJson(res, 200, { files: await service.listTemplatesFor(part(parts, 3)) })
        return
      }

      // PUT /templates/<mainSessionId>/<name>  → save one template file
      if (resource === "templates" && parts.length === 5) {
        const sessionId = part(parts, 3)
        const name = part(parts, 4)
        if (req.method === "PUT") {
          assertJsonRequest(req)
          const body = await readJson<{ content?: string }>(req)
          if (typeof body.content !== "string") throw new StudyServiceError("content is required")
          sendJson(res, 200, { file: await service.saveTemplateFor(sessionId, name, body.content) })
          return
        }
        methodNotAllowed(res, "PUT")
        return
      }

      // POST /templates/<mainSessionId>/<name>/reset  → restore the built-in template
      if (resource === "templates" && parts.length === 6 && parts[5] === "reset") {
        if (!requireMethod(req, res, ["POST"])) return
        assertJsonRequest(req)
        sendJson(res, 200, { file: await service.resetTemplateFor(part(parts, 3), part(parts, 4)) })
        return
      }

      sendJson(res, 404, { error: "not found" })
    } catch (error: unknown) {
      const status = error instanceof StudyServiceError ? error.status : 400
      if (!res.headersSent) sendJson(res, status, { error: error instanceof Error ? error.message : String(error) })
      else res.end()
    }
  }

  return webServer.register({ kind: "prefix", path: STUDY_API_PREFIX, handler: handle })
}
