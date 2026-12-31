import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { closeSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { BACKUP_SCHEMA_VERSION, STACK_MODES } from '../shared/release.ts'

function queryPsql(container, sql) {
  const res = spawnSync('docker', ['exec', container, 'psql', '-U', 'datee', '-d', 'datee', '-t', '-A', '-F', '\t', '-c', sql], {
    encoding: 'utf8',
    windowsHide: true
  })
  if (res.status !== 0) {
    throw new Error(`psql count query failed on ${container}: ${(res.stderr || '').trim()}`)
  }
  return res.stdout.trim()
}

export function readDbSummary(mode) {
  const container = `datee-${mode}-postgres-1`
  const users = Number(queryPsql(container, 'SELECT count(*) FROM users;'))
  const storageTotal = Number(queryPsql(container, 'SELECT count(*) FROM storage;'))
  const rawCollections = queryPsql(container, 'SELECT collection, count(*) FROM storage GROUP BY collection ORDER BY collection;')
  const collections = {}
  if (rawCollections) {
    for (const line of rawCollections.split(/\r?\n/)) {
      const [col, cnt] = line.split('\t')
      if (col) collections[col] = Number(cnt)
    }
  }
  return { users, storageTotal, collections }
}

export function createBackup(mode = 'dev', outRoot = '.local/backups') {
  if (!STACK_MODES.includes(mode)) throw new Error(`Unknown stack mode: ${mode}`)
  const container = `datee-${mode}-postgres-1`
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupDir = resolve(outRoot, `${mode}-${stamp}`)
  mkdirSync(backupDir, { recursive: true })
  const dumpFile = 'dump.sql'
  const dumpPath = join(backupDir, dumpFile)

  const fd = openSync(dumpPath, 'w')
  try {
    const res = spawnSync(
      'docker',
      ['exec', container, 'pg_dump', '-U', 'datee', '-d', 'datee', '--clean', '--if-exists', '--no-owner', '--no-privileges'],
      { stdio: ['ignore', fd, 'pipe'], windowsHide: true }
    )
    if (res.status !== 0) {
      throw new Error(`pg_dump failed on ${container}: ${String(res.stderr || '').trim()}`)
    }
  } finally {
    closeSync(fd)
  }

  const dumpBytes = statSync(dumpPath).size
  const dumpSha256 = createHash('sha256').update(readFileSync(dumpPath)).digest('hex')
  const tables = readDbSummary(mode)
  const manifest = {
    version: BACKUP_SCHEMA_VERSION,
    mode,
    createdAt: new Date().toISOString(),
    dumpFile,
    dumpSha256,
    dumpBytes,
    tables
  }
  writeFileSync(join(backupDir, 'manifest.json'), JSON.stringify(manifest, null, 2))
  return { backupDir, manifest }
}

if (import.meta.main) {
  const mode = process.argv[2] || 'dev'
  const { backupDir, manifest } = createBackup(mode)
  console.log(`Backup created: ${backupDir}`)
  console.log(`SHA-256: ${manifest.dumpSha256}`)
  console.log(`Size: ${manifest.dumpBytes} bytes | users=${manifest.tables.users} | storage=${manifest.tables.storageTotal}`)
}
