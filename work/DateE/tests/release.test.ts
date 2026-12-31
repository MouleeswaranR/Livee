import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BACKUP_SCHEMA_VERSION,
  evaluateBudgets,
  resolveBindHost,
  validateBackupManifest,
  validateRestoreTarget,
  verifyChecksum
} from '../shared/release.ts'

test('restore target guards block dev and unconfirmed test targets while allowing isolated restore', () => {
  assert.equal(validateRestoreTarget('dev', true).ok, false)
  assert.equal(validateRestoreTarget('test', false).ok, false)
  assert.equal(validateRestoreTarget('test', true).ok, true)
  assert.equal(validateRestoreTarget('restore', false).ok, true)
  assert.equal(validateRestoreTarget('prod', true).ok, false)
})

test('backup manifest validation and SHA-256 verification enforce integrity', () => {
  const hash = 'a'.repeat(64)
  const valid = {
    version: BACKUP_SCHEMA_VERSION,
    mode: 'test',
    createdAt: '2026-12-31T06:00:00.000Z',
    dumpFile: 'dump.sql',
    dumpSha256: hash,
    dumpBytes: 4096,
    tables: { users: 4, storageTotal: 12, collections: { economy_v12: 4, residents_v2: 4 } }
  }
  assert.equal(validateBackupManifest(valid), true)
  assert.equal(validateBackupManifest({ ...valid, dumpFile: '../escape.sql' }), false)
  assert.equal(validateBackupManifest({ ...valid, dumpSha256: 'short' }), false)
  assert.equal(validateBackupManifest({ ...valid, dumpBytes: 0 }), false)
  assert.equal(validateBackupManifest({ ...valid, version: 99 }), false)

  assert.equal(verifyChecksum(hash, hash.toUpperCase()), true)
  assert.equal(verifyChecksum('b'.repeat(64), hash), false)
  assert.equal(verifyChecksum('bad', 'bad'), false)
})

test('bind host validation allows loopback and private RFC1918 LAN only', () => {
  assert.deepEqual(resolveBindHost(), { ok: true, host: '127.0.0.1', isLan: false })
  assert.deepEqual(resolveBindHost('192.168.1.42'), { ok: true, host: '192.168.1.42', isLan: true })
  assert.deepEqual(resolveBindHost('10.0.0.8'), { ok: true, host: '10.0.0.8', isLan: true })
  assert.deepEqual(resolveBindHost('172.16.5.9'), { ok: true, host: '172.16.5.9', isLan: true })
  assert.equal(resolveBindHost('0.0.0.0').ok, false)
  assert.equal(resolveBindHost('::').ok, false)
  assert.equal(resolveBindHost('8.8.8.8').ok, false)
  assert.equal(resolveBindHost('172.32.0.1').ok, false)
  assert.equal(resolveBindHost('999.0.0.1').ok, false)
})

test('budget evaluation flags external calls, slow landing, oversized initial 3D, and low-data leaks', () => {
  const pass = evaluateBudgets([
    { route: '/', loadMs: 1200, totalBytes: 1_500_000, glbBytes: 0, jsBytes: 800_000, textureBytes: 500_000, geometryBytes: 0, externalRequests: [] },
    { route: '/ (low-data)', loadMs: 400, totalBytes: 600_000, glbBytes: 0, jsBytes: 550_000, textureBytes: 0, geometryBytes: 0, externalRequests: [] }
  ])
  assert.equal(pass.ok, true)

  const fail = evaluateBudgets([
    { route: '/', loadMs: 3600, totalBytes: 13_000_000, glbBytes: 9_000_000, jsBytes: 1_000_000, textureBytes: 2_000_000, geometryBytes: 0, externalRequests: ['https://example.com/font'] },
    { route: '/ (low-data)', loadMs: 300, totalBytes: 900_000, glbBytes: 1200, jsBytes: 500_000, textureBytes: 0, geometryBytes: 100, externalRequests: [] }
  ])
  assert.equal(fail.ok, false)
  assert.equal(fail.failures.length, 4)
})
