import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { validateBackupManifest, validateRestoreTarget, verifyChecksum } from '../shared/release.ts'
import { readDbSummary } from './backup.mjs'

export function restoreBackup(backupDir, targetMode = 'restore', { confirmTarget = false } = {}) {
  const targetCheck = validateRestoreTarget(targetMode, confirmTarget)
  if (!targetCheck.ok) throw new Error(targetCheck.reason)

  const dir = resolve(backupDir)
  const manifestPath = join(dir, 'manifest.json')
  if (!existsSync(manifestPath)) throw new Error(`Missing manifest.json in ${dir}`)
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (!validateBackupManifest(manifest)) throw new Error(`Invalid backup manifest in ${dir}`)

  const dumpPath = join(dir, manifest.dumpFile)
  if (!existsSync(dumpPath)) throw new Error(`Missing dump file ${dumpPath}`)
  const actualHash = createHash('sha256').update(readFileSync(dumpPath)).digest('hex')
  if (!verifyChecksum(actualHash, manifest.dumpSha256)) {
    throw new Error(`Checksum mismatch for ${dumpPath}: expected ${manifest.dumpSha256}, got ${actualHash}`)
  }

  const container = `datee-${targetMode}-postgres-1`
  const fd = openSync(dumpPath, 'r')
  try {
    const res = spawnSync(
      'docker',
      ['exec', '-i', container, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'datee', '-d', 'datee'],
      { stdio: [fd, 'pipe', 'pipe'], windowsHide: true }
    )
    if (res.status !== 0) {
      throw new Error(`psql restore failed on ${container}: ${String(res.stderr || '').trim()}`)
    }
  } finally {
    closeSync(fd)
  }

  const after = readDbSummary(targetMode)
  if (after.users !== manifest.tables.users || after.storageTotal !== manifest.tables.storageTotal) {
    throw new Error(
      `Restored row counts differ from manifest: expected users=${manifest.tables.users} storage=${manifest.tables.storageTotal}, got users=${after.users} storage=${after.storageTotal}`
    )
  }
  for (const [col, count] of Object.entries(manifest.tables.collections)) {
    if (after.collections[col] !== count) {
      throw new Error(`Restored collection ${col} mismatch: expected ${count}, got ${after.collections[col] ?? 0}`)
    }
  }
  return { manifest, restored: after }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const backupDir = args[0]
  const targetMode = args[1] || 'restore'
  const confirmTarget = args.includes('--confirm-target')
  if (!backupDir) throw new Error('Usage: node infra/restore.mjs <backup-dir> [restore|test] [--confirm-target]')
  const res = restoreBackup(backupDir, targetMode, { confirmTarget })
  console.log(`Restored ${res.manifest.dumpBytes} bytes into datee-${targetMode} (SHA-256 verified).`)
  console.log(`Verified users=${res.restored.users} | storage=${res.restored.storageTotal}`)
}
