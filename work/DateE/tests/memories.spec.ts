import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import { operator } from '../infra/operator.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'mem_v10') =>
  (await client.rpc(who, route, { ...fields, action })).payload as T

async function makeAdult(name: string) {
  const device = randomUUID()
  const session = await client.authenticateDevice(device, true)
  await rpc(session, 'join', { code: await issue('test'), adult: true, intent: 'Both' }, 'garden_v1')
  const self = await rpc<Account>(session, 'self', {}, 'resident_v2')
  await rpc(session, 'edit', {
    revision: self.revision,
    profile: { ...self.profile, name, discover: true, online: true }
  }, 'resident_v2')
  return { device, session, id: session.user_id! }
}

test('scrapbook, growing tree, time capsules, replay, export, revocation, and moderator-only consent audit', async ({ browser }) => {
  const a = await makeAdult('MemA ' + randomUUID().slice(0, 4))
  const b = await makeAdult('MemB ' + randomUUID().slice(0, 4))
  const outsider = await makeAdult('OutC ' + randomUUID().slice(0, 4))
  const mod = await makeAdult('ModM ' + randomUUID().slice(0, 4))
  await operator('test', { action: 'moderator', id: mod.id })

  const created = await rpc<{ book: { id: string; now: number } }>(a.session, 'createBook', { partnerId: b.id, title: 'Sunset Story' })
  const bookId = created.book.id
  const now = created.book.now

  // Outsider denied & raw collections empty.
  expect(await rpc(outsider.session, 'getBook', { bookId }).then(() => 200, e => e.status)).toBe(403)
  expect(await rpc(outsider.session, 'consentAudit').then(() => 200, e => e.status)).toBe(403)
  for (const col of ['mem_v10', 'consent_audit_v10']) {
    expect((await client.listStorageObjects(outsider.session, col, undefined, 20)).objects?.length || 0).toBe(0)
  }

  // Add approved entry + entry later removed + named landmark + anniversary + private photo.
  const b1 = await rpc<{ book: { entries: { id: string }[] } }>(a.session, 'addEntry', { bookId, category: 'first_meeting', title: 'Window table tea', note: 'Best sunset' })
  await rpc(b.session, 'approveEntry', { bookId, entryId: b1.book.entries[0].id })
  const b2 = await rpc<{ book: { entries: { id: string }[] } }>(a.session, 'addEntry', { bookId, category: 'gift', title: 'Remove me later', note: 'Gone soon' })
  const removeId = b2.book.entries[0].id
  await rpc(b.session, 'approveEntry', { bookId, entryId: removeId })
  await rpc(a.session, 'removeEntry', { bookId, entryId: removeId })
  await rpc(a.session, 'nameLandmark', { bookId, baseName: 'Lighthouse', customName: 'Lantern Point' })
  await rpc(a.session, 'addAnniversary', { bookId, title: 'First month', dateIso: '2027-02-15', surpriseNote: 'Beach picnic' })
  await rpc(a.session, 'addPhoto', { bookId, caption: 'Pier dusk', sceneRef: 'Sunset Beach' })

  // Time capsules: sealed (future) returns 403 and hides body; unlocked (past) reads cleanly.
  const futureBook = await rpc<{ book: { capsules: { id: string }[] } }>(a.session, 'addCapsule', { bookId, title: 'FutureCap', body: 'TopSecretFuture', unlockAt: now + 86400000 })
  const futureCapId = futureBook.book.capsules[0].id
  const pastBook = await rpc<{ book: { capsules: { id: string }[] } }>(a.session, 'addCapsule', { bookId, title: 'OpenCap', body: 'Hello from yesterday', unlockAt: now - 1000 })
  const pastCapId = pastBook.book.capsules.find(c => c.id !== futureCapId)!.id
  expect(await rpc(b.session, 'openCapsule', { bookId, capsuleId: futureCapId }).then(() => 200, e => e.status)).toBe(403)
  expect((await rpc<{ capsule: { body: string } }>(b.session, 'openCapsule', { bookId, capsuleId: pastCapId })).capsule.body).toBe('Hello from yesterday')

  // Replay requires BOTH approvals!
  const repBook = await rpc<{ book: { replays: { id: string }[] } }>(a.session, 'saveReplay', {
    bookId, replay: { title: 'Bloom Café #1', sceneVersion: 'sunbeam.v1.418', venueName: 'Bloom Café', weather: 'Clear', decor: 'Candles', seats: ['bloom.window.0', 'bloom.window.1'], outfits: { a: 'Coral' } }
  })
  const repId = repBook.book.replays[0].id
  expect(await rpc(b.session, 'openReplay', { bookId, replayId: repId }).then(() => 200, e => e.status)).toBe(403)
  await rpc(b.session, 'approveReplay', { bookId, replayId: repId })
  expect((await rpc<{ replay: { sceneVersion: string } }>(b.session, 'openReplay', { bookId, replayId: repId })).replay.sceneVersion).toBe('sunbeam.v1.418')

  // Browser check + real file download export + mobile 390x844 screenshot!
  const ctxB = await browser.newContext()
  const pageB = await ctxB.newPage()
  await pageB.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await pageB.goto('http://127.0.0.1:5174/#memories')
  await expect(pageB.getByText('Window table tea')).toBeVisible()
  await expect(pageB.locator('body')).not.toContainText('Remove me later')
  await expect(pageB.locator('body')).not.toContainText('TopSecretFuture')
  const dl = pageB.waitForEvent('download')
  await pageB.getByRole('button', { name: 'Export digital book' }).click()
  const exported = JSON.parse(readFileSync(await (await dl).path(), 'utf8'))
  expect(exported.entries.map((e: { title: string }) => e.title)).toEqual(['Window table tea'])
  expect(exported.unlockedCapsules.map((c: { title: string }) => c.title)).toEqual(['OpenCap'])
  expect(exported.replays[0].sceneVersion).toBe('sunbeam.v1.418')
  await pageB.screenshot({ path: '.local/memories.png', fullPage: true })

  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const mPage = await mCtx.newPage()
  await mPage.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await mPage.goto('http://127.0.0.1:5174/#memories')
  await expect(mPage.getByText('Window table tea')).toBeVisible()
  await mPage.screenshot({ path: '.local/memories-mobile.png', fullPage: true })
  await mCtx.close(); await ctxB.close()

  // Revocation closes map/timeline/replay/export/capsule routes immediately!
  await rpc(a.session, 'revokeBook', { bookId })
  expect(await rpc(b.session, 'getBook', { bookId }).then(() => 200, e => e.status)).toBe(403)
  expect(await rpc(b.session, 'openReplay', { bookId, replayId: repId }).then(() => 200, e => e.status)).toBe(403)
  expect(await rpc(b.session, 'exportBook', { bookId }).then(() => 200, e => e.status)).toBe(403)
  expect(await rpc(b.session, 'openCapsule', { bookId, capsuleId: pastCapId }).then(() => 200, e => e.status)).toBe(403)

  // Restricted consent audit history preserved for moderator ONLY!
  const audit = await rpc<{ items: { bookId: string; event: string }[] }>(mod.session, 'consentAudit')
  expect(audit.items.some(x => x.bookId === bookId && x.event === 'book_revoked')).toBe(true)
  expect(audit.items.some(x => x.bookId === bookId && x.event === 'entry_removed')).toBe(true)
  await operator('test', { action: 'moderator', id: mod.id, revoke: true })
})
