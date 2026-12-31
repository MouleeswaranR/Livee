export const REMEMBER_TTL_MS = 30 * 86_400_000

const REMEMBER_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[a-f0-9]{64}$/i

export function isRememberToken(raw: unknown): raw is string {
  return typeof raw === 'string' && REMEMBER_RE.test(raw.trim())
}

export function parseRememberToken(raw: unknown): { id: string; token: string } | null {
  if (!isRememberToken(raw)) return null
  const token = raw.trim().toLowerCase()
  const dot = token.indexOf('.')
  if (dot <= 0) return null
  return { id: token.slice(0, dot), token }
}
