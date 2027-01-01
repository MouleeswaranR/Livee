export const REMEMBER_TTL_MS = 30 * 86_400_000
export const REMEMBER_JWT_TYP = 'datee_remember'

const LEGACY_REMEMBER_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[a-f0-9]{64}$/i
const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export function decodeBase64Url(input: string): string | null {
  if (typeof input !== 'string' || !input || /[^A-Za-z0-9\-_=]/.test(input)) return null
  const clean = input.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  if (clean.length % 4 === 1) return null
  const bytes: number[] = []
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_CHARS.indexOf(clean[i])
    const b = B64_CHARS.indexOf(clean[i + 1])
    const c = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]) : -1
    const d = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]) : -1
    if (a < 0 || b < 0) return null
    bytes.push((a << 2) | (b >> 4))
    if (c >= 0) bytes.push(((b & 15) << 4) | (c >> 2))
    if (d >= 0) bytes.push(((c & 3) << 6) | d)
  }
  try {
    let pct = ''
    for (let i = 0; i < bytes.length; i++) pct += '%' + bytes[i].toString(16).padStart(2, '0')
    return decodeURIComponent(pct)
  } catch {
    return null
  }
}

export type ParsedRememberToken = {
  id: string
  token: string
  format: 'jwt' | 'legacy'
  sub?: string
  exp?: number
}

export function parseRememberToken(raw: unknown): ParsedRememberToken | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (LEGACY_REMEMBER_RE.test(trimmed)) {
    const token = trimmed.toLowerCase()
    return { id: token.slice(0, token.indexOf('.')), token, format: 'legacy' }
  }
  const parts = trimmed.split('.')
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null
  const headerRaw = decodeBase64Url(parts[0])
  const payloadRaw = decodeBase64Url(parts[1])
  if (!headerRaw || !payloadRaw) return null
  try {
    const header = JSON.parse(headerRaw) as { alg?: unknown }
    const payload = JSON.parse(payloadRaw) as { jti?: unknown; sub?: unknown; exp?: unknown; typ?: unknown }
    if (header.alg !== 'HS256' || payload.typ !== REMEMBER_JWT_TYP) return null
    if (typeof payload.jti !== 'string' || !UUID_RE.test(payload.jti)) return null
    if (typeof payload.sub !== 'string' || !UUID_RE.test(payload.sub)) return null
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null
    return { id: payload.jti.toLowerCase(), token: trimmed, format: 'jwt', sub: payload.sub.toLowerCase(), exp: payload.exp }
  } catch {
    return null
  }
}

export function isRememberToken(raw: unknown): raw is string {
  return parseRememberToken(raw) !== null
}
