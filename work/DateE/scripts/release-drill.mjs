import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { Client } from '@heroiclabs/nakama-js'
import { createBackup } from '../infra/backup.mjs'
import { restoreBackup } from '../infra/restore.mjs'

const stack = (action) =>
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', './infra/stack.ps1', '-Mode', 'restore', '-Action', action, '-Time', '1800000000000'],
    { stdio: 'inherit', windowsHide: true }
  )

async function issueRestore(mode = 'restore') {
  const cfg = readFileSync(`.local/${mode}/nakama.yml`, 'utf8')
  const key = cfg.match(/http_key: "([a-f0-9]+)"/)[1]
  const res = await globalThis.fetch(`http://127.0.0.1:27350/v2/rpc/issue_v1?http_key=${key}&unwrap=true`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}'
  })
  assert.equal(res.ok, true, `issue_v1 failed: ${res.status}`)
  return (await res.json()).code
}

async function operatorRestore(request) {
  const cfg = readFileSync('.local/restore/nakama.yml', 'utf8')
  const key = cfg.match(/http_key: "([a-f0-9]+)"/)[1]
  const res = await globalThis.fetch(`http://127.0.0.1:27350/v2/rpc/operator_v2?http_key=${key}&unwrap=true`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request)
  })
  assert.equal(res.ok, true, `operator_v2 failed: ${res.status}`)
  return res.json()
}

const restoreLocalDir = resolve('.local/restore')
const restoreDataDir = join(restoreLocalDir, 'data')
let backupDir = ''

try {
  // 0. Ensure guard refuses dev restore outright.
  assert.throws(() => restoreBackup('.local/nonexistent', 'dev', { confirmTarget: true }), /Refusing destructive restore onto dev/)

  // 1. Fresh empty installation on isolated datee-restore (port 27350).
  try { stack('stop') } catch { /* may not exist yet */ }
  if (existsSync(restoreLocalDir)) rmSync(restoreLocalDir, { recursive: true, force: true })
  stack('start')

  const client = new Client('datee-local', '127.0.0.1', '27350', false)
  async function mkAdult(name) {
    const device = randomUUID()
    const session = await client.authenticateDevice(device, true)
    await client.rpc(session, 'garden_v1', { action: 'join', adult: true, code: await issueRestore(), intent: 'Both' })
    const self = (await client.rpc(session, 'resident_v2', { action: 'self' })).payload
    await client.rpc(session, 'resident_v2', {
      action: 'edit',
      revision: self.revision,
      profile: { ...self.profile, name, discover: true, online: true }
    })
    return { device, session, userId: session.user_id }
  }

  // 2. Populate accounts, checkpoint, home ownership, wallet/inventory/City Pass, creator listing, and private memory/photo.
  const a = await mkAdult('BackupA')
  const b = await mkAdult('BackupB')
  const c = await mkAdult('OutsiderC')
  const mod = await mkAdult('ModR')
  await operatorRestore({ action: 'moderator', id: mod.userId })

  const call = async (label, session, id, body) => {
    try {
      return (await client.rpc(session, id, body)).payload
    } catch (e) {
      const text = e && typeof e.text === 'function' ? await e.text().catch(() => '') : ''
      throw new Error(`RPC failed at [${label}] (${id} ${body.action}): status=${e?.status} ${text || e?.message || e}`)
    }
  }
  const initialPlaza = await call('plaza.read', a.session, 'plaza_v1', { action: 'read' })
  const savePos = { x: initialPlaza.scene.spawn.x + 0.5, z: initialPlaza.scene.spawn.z }
  await call('plaza.save', a.session, 'plaza_v1', { action: 'save', scene: initialPlaza.scene.id, position: savePos })
  const homeRes = await call('life.claimHome', a.session, 'life_v6', { action: 'claimHome', buildingId: 'terrace' })
  await call('econ.allowance', a.session, 'economy_v12', { action: 'allowance', clientActionId: 'bk-allow-a' })
  await call('econ.earnB', b.session, 'economy_v12', { action: 'earn', credits: 150, clientActionId: 'bk-earn-b' })
  const sub = await call('econ.submitListing', a.session, 'economy_v12', {
    action: 'submitListing', title: 'Lantern Charm', description: 'Restore drill item',
    category: 'furniture', priceCredits: 40, rightsConfirmed: true, rightsNote: 'Synthetic'
  })
  await call('econ.reviewListing', mod.session, 'economy_v12', { action: 'reviewListing', listingId: sub.listing.id, decision: 'approve', reason: 'Verified' })
  await call('econ.buyListing', b.session, 'economy_v12', { action: 'buyListing', listingId: sub.listing.id, clientActionId: 'bk-buy-1' })
  await call('econ.checkout', a.session, 'economy_v12', { action: 'checkout', skuId: 'city_pass', outcome: 'succeed', providerEventId: 'bk-pass-1' })

  // Private memory & photo permission check across restore.
  const rel = await call('rel.propose', a.session, 'rel_v7', {
    action: 'propose', target: b.userId, labels: ['marriage', 'virtual_only'], visibility: 'private'
  })
  await call('rel.respond', b.session, 'rel_v7', { action: 'respondProposal', id: rel.item.id, decision: 'approve' })
  const book = (await call('mem.createBook', a.session, 'mem_v10', { action: 'createBook', partnerId: b.userId, title: 'Restore Story' })).book
  const bookId = book.id
  const entryBook = (await call('mem.addEntry', a.session, 'mem_v10', {
    action: 'addEntry', bookId, category: 'first_meeting', title: 'Harbor Photo', note: 'Private harbor moment'
  })).book
  await call('mem.approveEntry', b.session, 'mem_v10', { action: 'approveEntry', bookId, entryId: entryBook.entries[0].id })
  await call('mem.addPhoto', a.session, 'mem_v10', { action: 'addPhoto', bookId, caption: 'Pier dusk', sceneRef: 'Sunset Beach' })
  const capBook = (await call('mem.addCapsule', a.session, 'mem_v10', {
    action: 'addCapsule', bookId, title: 'RestoreCap', body: 'LockedSecret', unlockAt: 1800000000000 + 86400000
  })).book
  const capId = capBook.capsules[0].id

  const beforeSnapA = (await client.rpc(a.session, 'economy_v12', { action: 'snapshot' })).payload
  const beforeSnapB = (await client.rpc(b.session, 'economy_v12', { action: 'snapshot' })).payload
  const beforeHomeA = (await client.rpc(a.session, 'life_v6', { action: 'self' })).payload.home

  // 3. Create SHA-256 verified backup.
  const backup = createBackup('restore')
  backupDir = backup.backupDir
  assert.ok(backup.manifest.tables.users >= 4)

  // 4. Verify tampered manifest checksum is rejected BEFORE touching DB.
  const origManifest = readFileSync(join(backupDir, 'manifest.json'), 'utf8')
  const badManifest = JSON.parse(origManifest)
  badManifest.dumpSha256 = '0'.repeat(64)
  writeFileSync(join(backupDir, 'manifest.json'), JSON.stringify(badManifest, null, 2))
  assert.throws(() => restoreBackup(backupDir, 'restore'), /Checksum mismatch/)
  writeFileSync(join(backupDir, 'manifest.json'), origManifest)

  // 5. Simulate total DB loss & fresh target: wipe .local/restore/data, recreate empty DB, restore dump, run migrate up/upgrade!
  stack('stop')
  if (existsSync(restoreDataDir)) rmSync(restoreDataDir, { recursive: true, force: true })
  stack('start')
  const restored = restoreBackup(backupDir, 'restore')
  // Restart Nakama so migrations run idempotently on the restored database (upgrade verification).
  stack('start')

  // 6. Verify accounts, checkpoint, home ownership, wallet, inventory, tickets, private memories, and unauthorized denials!
  const afterClient = new Client('datee-local', '127.0.0.1', '27350', false)
  let ra
  for (let i = 0; i < 5; i++) {
    try { ra = await afterClient.authenticateDevice(a.device, false); break }
    catch (err) { if (i === 4) throw err; await new Promise(r => globalThis.setTimeout(r, 1000)) }
  }
  const rb = await afterClient.authenticateDevice(b.device, false)
  const rc = await afterClient.authenticateDevice(c.device, false)

  const plazaA = (await afterClient.rpc(ra, 'plaza_v1', { action: 'read' })).payload
  assert.deepEqual(plazaA.checkpoint.position, savePos)

  const homeAfter = (await afterClient.rpc(ra, 'life_v6', { action: 'self' })).payload.home
  assert.deepEqual(homeAfter, beforeHomeA)
  assert.deepEqual(homeAfter, homeRes.home)

  const snapAfterA = (await afterClient.rpc(ra, 'economy_v12', { action: 'snapshot' })).payload
  const snapAfterB = (await afterClient.rpc(rb, 'economy_v12', { action: 'snapshot' })).payload
  assert.equal(snapAfterA.wallet.balance, beforeSnapA.wallet.balance)
  assert.equal(snapAfterA.cityPassActive, true)
  assert.equal(snapAfterA.tickets.length, 2)
  assert.equal(snapAfterB.wallet.balance, beforeSnapB.wallet.balance)
  assert.equal(snapAfterB.wallet.inventory.some(i => i.title === 'Lantern Charm'), true)

  const memAfterA = (await afterClient.rpc(ra, 'mem_v10', { action: 'getBook', bookId })).payload.book
  assert.equal(memAfterA.entries.some(e => e.title === 'Harbor Photo'), true)
  assert.equal(memAfterA.photos.some(p => p.caption === 'Pier dusk'), true)
  assert.equal(await afterClient.rpc(rb, 'mem_v10', { action: 'openCapsule', bookId, capsuleId: capId }).then(() => 200, e => e.status), 403)

  // Outsider C stays strictly denied across restored DB!
  assert.equal(await afterClient.rpc(rc, 'economy_v12', { action: 'readPrivate', userId: a.userId }).then(() => 200, e => e.status), 403)
  assert.equal(await afterClient.rpc(rc, 'mem_v10', { action: 'getBook', bookId }).then(() => 200, e => e.status), 403)
  assert.equal((await afterClient.readStorageObjects(rc, { object_ids: [{ collection: 'economy_v12', key: a.userId }] })).objects.length, 0)
  assert.equal((await afterClient.listStorageObjects(rc, 'mem_v10', undefined, 20)).objects?.length || 0, 0)

  console.log('RELEASE_DRILL_OK:', JSON.stringify({
    users: restored.restored.users,
    storageTotal: restored.restored.storageTotal,
    collections: Object.keys(restored.restored.collections).length,
    dumpBytes: restored.manifest.dumpBytes,
    dumpSha256: restored.manifest.dumpSha256,
    home: homeAfter.address || homeAfter.unit || homeAfter.buildingId,
    balanceA: snapAfterA.wallet.balance,
    balanceB: snapAfterB.wallet.balance,
    ticketsA: snapAfterA.tickets.length,
    cityPassActive: snapAfterA.cityPassActive,
    outsiderDenied: true
  }))
} finally {
  try { stack('stop') } catch { /* ignore cleanup error */ }
  if (existsSync(restoreLocalDir)) rmSync(restoreLocalDir, { recursive: true, force: true })
  if (backupDir && existsSync(backupDir)) rmSync(backupDir, { recursive: true, force: true })
}
