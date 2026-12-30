import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'family_v9') =>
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

test('private family paths, 3% idempotent attempts, accelerated timeline, kiss isolation, privacy, and withdrawal separation', async ({ browser }) => {
  const a = await makeAdult('FamA ' + randomUUID().slice(0, 4))
  const b = await makeAdult('FamB ' + randomUUID().slice(0, 4))
  const outsider = await makeAdult('OutC ' + randomUUID().slice(0, 4))

  // Proposal + mutual consent required.
  const prop = await rpc<{ item: { id: string; status: string } }>(a.session, 'proposeFamily', { partnerId: b.id, path: 'child_free' })
  expect(prop.item.status).toBe('pending')
  const fid = prop.item.id
  // Outsider denied reading private family & zero raw family_v9 objects.
  expect(await rpc(outsider.session, 'get', { id: fid }).then(() => 200, e => e.status)).toBe(403)
  expect((await client.listStorageObjects(outsider.session, 'family_v9', undefined, 20)).objects?.length || 0).toBe(0)

  await rpc(b.session, 'respondFamily', { id: fid, accept: true })

  // Ordinary kiss gesture in rel_v7 has ZERO family effect!
  const rel = await rpc<{ item: { id: string } }>(a.session, 'propose', { target: b.id, labels: ['serious_dating'] }, 'rel_v7')
  await rpc(b.session, 'respondProposal', { id: rel.item.id, decision: 'approve' }, 'rel_v7')
  const kiss = await rpc<{ item: { gestures: { id: string }[] } }>(a.session, 'requestGesture', { id: rel.item.id, to: b.id, kind: 'kiss_hearts' }, 'rel_v7')
  await rpc(b.session, 'respondGesture', { id: rel.item.id, gestureId: kiss.item.gestures[0].id, decision: 'accept' }, 'rel_v7')
  const afterKiss = await rpc<{ item: { attempts: unknown[]; children: unknown[] } }>(a.session, 'get', { id: fid })
  expect(afterKiss.item.attempts.length).toBe(0)
  expect(afterKiss.item.children.length).toBe(0)

  // Inclusive adoption creates private simulated character (never inside discovery!).
  const adopted = await rpc<{ item: { children: { name: string; isSimulatedCharacter: boolean; hasDatingAccount: boolean }[] } }>(a.session, 'adopt', { id: fid, name: 'Kavi' })
  expect(adopted.item.children[0].name).toBe('Kavi')
  expect(adopted.item.children[0].isSimulatedCharacter).toBe(true)
  expect(adopted.item.children[0].hasDatingAccount).toBe(false)
  const dir = await rpc<{ items: { name: string }[] }>(outsider.session, 'directory', {}, 'resident_v2')
  expect(dir.items.some(x => x.name === 'Kavi')).toBe(false)

  // Separate simulated pregnancy path: test BOTH outcomes + idempotent retry!
  await rpc(a.session, 'choosePath', { id: fid, path: 'pregnancy' })
  await rpc(a.session, 'proposeAttempt', { id: fid, attemptId: 'att-miss', childName: 'Sky' })
  const miss1 = await rpc<{ item: { attempts: { attemptId: string; outcome: string }[] } }>(b.session, 'confirmAttempt', { id: fid, attemptId: 'att-miss', testForceRoll: 0.5 })
  const miss2 = await rpc<{ item: { attempts: { attemptId: string; outcome: string }[] } }>(b.session, 'confirmAttempt', { id: fid, attemptId: 'att-miss', testForceRoll: 0.001 })
  expect(miss1.item.attempts.find(x => x.attemptId === 'att-miss')?.outcome).toBe('not_pregnant')
  // Retry MUST return the exact stored outcome (never re-roll!).
  expect(miss2.item.attempts.find(x => x.attemptId === 'att-miss')?.outcome).toBe('not_pregnant')

  await rpc(a.session, 'proposeAttempt', { id: fid, attemptId: 'att-hit', childName: 'Aria' })
  const hit = await rpc<{ item: { attempts: { attemptId: string; outcome: string }[] } }>(b.session, 'confirmAttempt', { id: fid, attemptId: 'att-hit', testForceRoll: 0.01 })
  expect(hit.item.attempts.find(x => x.attemptId === 'att-hit')?.outcome).toBe('pregnant')
  expect(await rpc(a.session, 'completePregnancy', { id: fid, attemptId: 'att-hit' }).then(() => 200, e => e.status)).toBe(400)

  // Nursery, milestone, album, parenting, optional visual aging!
  await rpc(a.session, 'decorateNursery', { id: fid, nursery: { theme: 'stars', crib: 'Cedar crib' } })
  await rpc(a.session, 'addAlbumEntry', { id: fid, caption: 'First lullaby night' })
  await rpc(a.session, 'parentingActivity', { id: fid, kind: 'bedtime_story', note: 'Read about constellations' })
  await rpc(a.session, 'setAdultAging', { id: fid, enabled: true })

  // Desktop & mobile visual inspection.
  const ctxA = await browser.newContext()
  const pageA = await ctxA.newPage()
  await pageA.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await pageA.goto('http://127.0.0.1:5174/#family')
  await expect(pageA.locator('strong', { hasText: 'Kavi' })).toBeVisible()
  await pageA.screenshot({ path: '.local/family.png', fullPage: true })

  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const mPage = await mCtx.newPage()
  await mPage.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await mPage.goto('http://127.0.0.1:5174/#family')
  await expect(mPage.locator('strong', { hasText: 'Kavi' })).toBeVisible()
  await mPage.screenshot({ path: '.local/family-mobile.png', fullPage: true })
  await mCtx.close(); await ctxA.close()

  // Withdrawal separates into independent private storylines (cross-access denied 403!).
  const sep = await rpc<{ separated: boolean; privateCopy: { id: string; members: string[]; copiedFrom: string } }>(a.session, 'withdraw', { id: fid })
  expect(sep.separated).toBe(true)
  expect(sep.privateCopy.members).toEqual([a.id])
  expect(sep.privateCopy.copiedFrom).toBe(fid)
  expect(await rpc(b.session, 'get', { id: sep.privateCopy.id }).then(() => 200, e => e.status)).toBe(403)
  const bFam = await rpc<{ items: { id: string; status: string; copiedFrom: string | null }[] }>(b.session, 'self')
  expect(bFam.items.some(x => x.status === 'active' && x.copiedFrom === fid)).toBe(true)
})
