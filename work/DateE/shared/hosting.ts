export type NakamaClientConfig = {
  hosted: boolean
  host: string
  port: string
  useSSL: boolean
  serverKey: string
}

const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

export function parseNakamaConfig(input: {
  mode?: string
  host?: string
  serverKey?: string
}): NakamaClientConfig {
  const mode = (input.mode || 'development').trim()
  const rawHost = (input.host || '').trim()
  const rawKey = (input.serverKey || '').trim()
  const hostedRequested = mode === 'hosted' || rawHost.length > 0

  if (!hostedRequested) {
    return {
      hosted: false,
      host: '127.0.0.1',
      port: mode === 'test' ? '17350' : '7350',
      useSSL: false,
      serverKey: rawKey || 'datee-local'
    }
  }

  if (!rawHost) {
    throw new Error('Hosted build requires VITE_NAKAMA_HOST (e.g. your-api.onrender.com without scheme or path).')
  }
  if (rawHost.includes('://') || rawHost.includes('/') || rawHost.includes(':') || rawHost.includes('?')) {
    throw new Error(`VITE_NAKAMA_HOST must be a bare hostname without scheme, port, or path (got "${rawHost}").`)
  }
  const lower = rawHost.toLowerCase()
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower === '127.0.0.1' || lower === '0.0.0.0' || !HOSTNAME_RE.test(rawHost)) {
    throw new Error(`VITE_NAKAMA_HOST must be a valid remote public hostname (got "${rawHost}").`)
  }
  if (rawKey.length < 8) {
    throw new Error('Hosted build requires VITE_NAKAMA_SERVER_KEY (at least 8 characters, matching Nakama socket.server_key).')
  }
  return {
    hosted: true,
    host: rawHost,
    port: '443',
    useSSL: true,
    serverKey: rawKey
  }
}

export function isAllowedBrowserOrigin(origin: string | undefined, allowedOrigin: string | undefined, mode: string): boolean {
  const expected = (allowedOrigin || '').trim().replace(/\/+$/, '')
  if (!origin) return true
  const actual = origin.trim().replace(/\/+$/, '')
  if (mode === 'pilot') {
    if (!expected || !expected.startsWith('https://')) return false
    return actual === expected
  }
  if (expected) return actual === expected
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(actual)
}

export function retryDelayMs(attempt: number, baseMs = 1500, maxMs = 15000): number {
  const exp = Math.max(0, Math.floor(attempt))
  return Math.min(maxMs, Math.round(baseMs * Math.pow(1.8, exp)))
}
