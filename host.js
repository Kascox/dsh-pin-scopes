/** Host-side persistence and HTTP handler for the pin-scope ledger. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const ROUTE = '/api/session-pin-scopes/state'
export const STORE_VERSION = 1

const MAX_BODY = 16 * 1024
const MAX_IDS = 500
const MAX_ID_LENGTH = 256

/** Keep only non-empty string ids, deduplicated in first-seen order. */
export function normalizeGlobalIds(value) {
  if (!Array.isArray(value)) return []
  const out = []
  const seen = new Set()
  for (const entry of value) {
    if (typeof entry !== 'string' || entry.length === 0 || entry.length > MAX_ID_LENGTH) continue
    if (seen.has(entry)) continue
    seen.add(entry)
    out.push(entry)
    if (out.length >= MAX_IDS) break
  }
  return out
}

/** Most recently pinned first. */
export function pinFirst(ids, sessionId) {
  return [sessionId, ...ids.filter(id => id !== sessionId)]
}

export function unpinId(ids, sessionId) {
  return ids.filter(id => id !== sessionId)
}

export function isValidSessionId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH
}

/** $DSH_HOME/session-pin-scopes/state.json, falling back to ~/.dsh. */
export function defaultStateFile(env = process.env) {
  const raw = typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim().length > 0 ? env.DSH_HOME.trim() : join(homedir(), '.dsh')
  return join(raw, 'session-pin-scopes', 'state.json')
}

export class PinScopeStore {
  constructor(file) {
    this.file = file
    this.ids = []
    this.load()
  }

  load() {
    try {
      if (!existsSync(this.file)) {
        this.ids = []
        return
      }
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'))
      this.ids = normalizeGlobalIds(parsed?.globalPinnedSessionIds)
    } catch {
      // A damaged or unreadable ledger degrades to empty; the next write repairs the file.
      this.ids = []
    }
  }

  snapshot() {
    return [...this.ids]
  }

  pin(sessionId) {
    if (!isValidSessionId(sessionId)) throw new Error('invalid sessionId')
    this.ids = pinFirst(this.ids, sessionId)
    this.persist()
    return this.snapshot()
  }

  unpin(sessionId) {
    if (!isValidSessionId(sessionId)) throw new Error('invalid sessionId')
    this.ids = unpinId(this.ids, sessionId)
    this.persist()
    return this.snapshot()
  }

  persist() {
    const dir = dirname(this.file)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    const tmp = `${this.file}.tmp-${process.pid}`
    writeFileSync(tmp, JSON.stringify({ version: STORE_VERSION, globalPinnedSessionIds: this.ids }, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    })
    renameSync(tmp, this.file)
  }
}

function json(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

/** Reject clearly cross-site browser requests; desktop bridge calls may omit Origin. */
function allowedOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers.origin
  if (origin === undefined || origin === 'null') return true
  try {
    return new URL(origin).host === req.headers.host
  } catch {
    return false
  }
}

function readJsonBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let oversized = false
    req.on('data', (chunk) => {
      if (oversized) return
      size += chunk.length
      if (size > limit) {
        oversized = true
        reject(new Error('body too large'))
        return
      }
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
    })
    req.on('end', () => {
      if (oversized) return
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw.length === 0 ? null : JSON.parse(raw))
      } catch {
        reject(new Error('invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

/** Build the single GET/POST route handler bound to one ledger. */
export function createPinScopeHandler(store) {
  return (req, res) => {
    // A client that disconnects mid-request must not crash the Host on a late write.
    res.on('error', () => {})
    if (!allowedOrigin(req)) {
      json(res, 403, { error: 'cross-origin request refused' })
      return
    }
    if (req.method === 'GET') {
      json(res, 200, { globalPinnedSessionIds: store.snapshot() })
      return
    }
    if (req.method === 'POST') {
      readJsonBody(req)
        .then((body) => {
          const action = body?.action
          const sessionId = body?.sessionId
          if (!isValidSessionId(sessionId)) {
            json(res, 400, { error: 'invalid sessionId' })
            return
          }
          if (action === 'pin') {
            json(res, 200, { globalPinnedSessionIds: store.pin(sessionId) })
            return
          }
          if (action === 'unpin') {
            json(res, 200, { globalPinnedSessionIds: store.unpin(sessionId) })
            return
          }
          json(res, 400, { error: 'unknown action' })
        })
        .catch((error) => {
          json(res, 400, { error: error instanceof Error ? error.message : 'bad request' })
        })
      return
    }
    res.setHeader('allow', 'GET, POST')
    json(res, 405, { error: 'method not allowed' })
  }
}
