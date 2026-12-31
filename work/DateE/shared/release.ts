export const BACKUP_SCHEMA_VERSION = 1
export const STACK_MODES = ['dev', 'test', 'restore'] as const
export type StackMode = (typeof STACK_MODES)[number]

export type BackupManifest = {
  version: number
  mode: StackMode
  createdAt: string
  dumpFile: string
  dumpSha256: string
  dumpBytes: number
  tables: {
    users: number
    storageTotal: number
    collections: Record<string, number>
  }
}

export type PerfRouteReport = {
  route: string
  loadMs: number
  totalBytes: number
  glbBytes: number
  jsBytes: number
  textureBytes: number
  geometryBytes: number
  externalRequests: string[]
  fps?: number
}

export const RELEASE_BUDGETS = {
  landingMs: 3000,
  initial3dBytes: 10 * 1024 * 1024
} as const

export function validateRestoreTarget(target: string, confirmTarget: boolean): { ok: true } | { ok: false; reason: string } {
  if (!STACK_MODES.includes(target as StackMode)) {
    return { ok: false, reason: `Unknown restore target: ${target}` }
  }
  if (target === 'dev') {
    return { ok: false, reason: 'Refusing destructive restore onto dev stack. Restore into isolated "restore" mode instead.' }
  }
  if (target === 'test' && !confirmTarget) {
    return { ok: false, reason: 'Restoring onto test requires explicit --confirm-target flag.' }
  }
  return { ok: true }
}

export function verifyChecksum(actualHex: string, expectedHex: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(actualHex) || !/^[a-f0-9]{64}$/i.test(expectedHex)) return false
  return actualHex.toLowerCase() === expectedHex.toLowerCase()
}

export function validateBackupManifest(raw: unknown): raw is BackupManifest {
  if (!raw || typeof raw !== 'object') return false
  const m = raw as Partial<BackupManifest>
  if (m.version !== BACKUP_SCHEMA_VERSION) return false
  if (!m.mode || !STACK_MODES.includes(m.mode)) return false
  if (typeof m.createdAt !== 'string' || Number.isNaN(Date.parse(m.createdAt))) return false
  if (typeof m.dumpFile !== 'string' || !/^[a-zA-Z0-9._-]+\.sql$/.test(m.dumpFile)) return false
  if (typeof m.dumpSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(m.dumpSha256)) return false
  if (typeof m.dumpBytes !== 'number' || !Number.isInteger(m.dumpBytes) || m.dumpBytes <= 0) return false
  if (!m.tables || typeof m.tables !== 'object') return false
  if (typeof m.tables.users !== 'number' || m.tables.users < 0) return false
  if (typeof m.tables.storageTotal !== 'number' || m.tables.storageTotal < 0) return false
  if (!m.tables.collections || typeof m.tables.collections !== 'object') return false
  for (const [k, v] of Object.entries(m.tables.collections)) {
    if (!k || typeof v !== 'number' || v < 0) return false
  }
  return true
}

export function resolveBindHost(raw?: string): { ok: true; host: string; isLan: boolean } | { ok: false; reason: string } {
  const host = (raw ?? '127.0.0.1').trim()
  if (!host || host === '127.0.0.1') return { ok: true, host: '127.0.0.1', isLan: false }
  if (host === '0.0.0.0' || host === '::') {
    return { ok: false, reason: 'Wildcard bind (0.0.0.0 / ::) is refused. Use 127.0.0.1 or a specific private LAN IPv4 address.' }
  }
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!match) return { ok: false, reason: `Invalid IPv4 bind address: ${host}` }
  const octets = match.slice(1).map(Number)
  if (octets.some(o => o < 0 || o > 255)) return { ok: false, reason: `IPv4 octet out of range: ${host}` }
  const [a, b] = octets
  const isPrivate =
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  if (!isPrivate) {
    return { ok: false, reason: `Public IPv4 bind refused (${host}). Only loopback or RFC1918 private LAN addresses are allowed.` }
  }
  return { ok: true, host, isLan: true }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function evaluateBudgets(routes: readonly PerfRouteReport[]): {
  ok: boolean
  failures: string[]
} {
  const failures: string[] = []
  for (const r of routes) {
    if (r.externalRequests.length > 0) {
      failures.push(`${r.route}: unexpected external requests (${r.externalRequests.join(', ')})`)
    }
    if (r.route === '/' && r.loadMs > RELEASE_BUDGETS.landingMs) {
      failures.push(`/: load ${Math.round(r.loadMs)} ms exceeds ${RELEASE_BUDGETS.landingMs} ms target`)
    }
    if ((r.route === '/' || r.route === '/#plaza') && r.glbBytes + r.textureBytes > RELEASE_BUDGETS.initial3dBytes) {
      failures.push(`${r.route}: initial 3D media ${formatBytes(r.glbBytes + r.textureBytes)} exceeds 10.00 MB budget`)
    }
    if (r.route === '/ (low-data)' && (r.glbBytes > 0 || r.geometryBytes > 0)) {
      failures.push(`/ (low-data): loaded ${r.glbBytes} GLB bytes and ${r.geometryBytes} geometry bytes`)
    }
  }
  return { ok: failures.length === 0, failures }
}
