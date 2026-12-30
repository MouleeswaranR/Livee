import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'rel_v7') =>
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

test('relationships, CNM multi-party consent, gestures, free ceremony, immediate exit, settlement, and block revocation', async ({ browser }) => {
  const a = await makeAdult('RelA ' + randomUUID().slice(0, 4))
  const b = await makeAdult('RelB ' + randomUUID().slice(0, 4))
  const c = await makeAdult('RelC ' + randomUUID().slice(0, 4))
  const outsider = await makeAdult('OutD ' + randomUUID().slice(0, 4))

  // CNM proposal requiring BOTH b (partner) and c (existing affected partner) to approve!
  const cnm = await rpc<{ item: { id: string; status: string; sharedKeyActive: boolean } }>(a.session, 'propose', {
    target: b.id,
    existingAffected: [c.id],
    labels: ['serious_dating', 'consensual_non_monogamy', 'child_free'],
    customLabel: 'Kind triad',
    visibility: 'private'
  })
  expect(cnm.item.status).toBe('pending')
  expect(cnm.item.sharedKeyActive).toBe(false)
  // Outsider denied reading private agreement or raw rel_v7 storage!
  expect(await rpc(outsider.session, 'get', { id: cnm.item.id }).then(() => 200, e => e.status)).toBe(403)
  expect((await client.listStorageObjects(outsider.session, 'rel_v7', undefined, 20)).objects?.length || 0).toBe(0)

  // Only B approves -> STILL pending until C approves!
  const afterB = await rpc<{ item: { status: string } }>(b.session, 'respondProposal', { id: cnm.item.id, decision: 'approve' })
  expect(afterB.item.status).toBe('pending')
  const afterC = await rpc<{ item: { status: string; sharedKeyActive: boolean } }>(c.session, 'respondProposal', { id: cnm.item.id, decision: 'approve' })
  expect(afterC.item.status).toBe('active')
  expect(afterC.item.sharedKeyActive).toBe(true)

  // Two-person marriage/ceremony agreement between A and B.
  const prop = await rpc<{ item: { id: string } }>(a.session, 'propose', {
    target: b.id,
    labels: ['marriage', 'virtual_only'],
    visibility: 'friends'
  })
  await rpc(b.session, 'respondProposal', { id: prop.item.id, decision: 'approve' })
  const cer = await rpc<{ item: { ceremony: { venue: string; cost: number } } }>(a.session, 'ceremony', {
    id: prop.item.id, ceremony: { venue: 'garden', theme: 'lanterns', vowNote: 'Tea every Sunday', cost: 500 }
  })
  expect(cer.item.ceremony.venue).toBe('garden')
  expect(cer.item.ceremony.cost).toBe(0)

  // Per-interaction affection consent: accept kiss_hearts, decline hug, revoke pending dance.
  const gKiss = await rpc<{ item: { gestures: { id: string }[] } }>(a.session, 'requestGesture', { id: prop.item.id, to: b.id, kind: 'kiss_hearts' })
  await rpc(b.session, 'respondGesture', { id: prop.item.id, gestureId: gKiss.item.gestures[0].id, decision: 'accept' })
  const gHug = await rpc<{ item: { gestures: { id: string }[] } }>(a.session, 'requestGesture', { id: prop.item.id, to: b.id, kind: 'hug' })
  await rpc(b.session, 'respondGesture', { id: prop.item.id, gestureId: gHug.item.gestures[0].id, decision: 'decline' })
  const gDance = await rpc<{ item: { gestures: { id: string }[] } }>(a.session, 'requestGesture', { id: prop.item.id, to: b.id, kind: 'dance' })

  // Record every ownership class.
  await rpc(a.session, 'addAsset', { id: prop.item.id, kind: 'individual_purchase', title: 'Espresso machine', recordedBuyerId: a.id })
  await rpc(a.session, 'addAsset', { id: prop.item.id, kind: 'gift', title: 'Knit scarf', recipientId: b.id })
  await rpc(a.session, 'addAsset', { id: prop.item.id, kind: 'date_ticket', title: 'Island ferry ticket', recordedBuyerId: a.id })
  await rpc(a.session, 'addAsset', { id: prop.item.id, kind: 'joint_property', title: 'Coastal loft', shares: { [a.id]: 60, [b.id]: 40 } })
  await rpc(a.session, 'addAsset', { id: prop.item.id, kind: 'free_shared_design', title: 'Shared hall draft' })
  await rpc(a.session, 'addAsset', { id: prop.item.id, kind: 'pet', title: 'Mochi the cat' })
  await rpc(a.session, 'addAsset', { id: prop.item.id, kind: 'family_storyline', title: 'Private storyline' })

  // Visual desktop & mobile check while active.
  const ctxA = await browser.newContext()
  const pageA = await ctxA.newPage()
  await pageA.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await pageA.goto('http://127.0.0.1:5174/#relationships')
  await expect(pageA.getByText('Espresso machine')).toBeVisible()
  await pageA.screenshot({ path: '.local/relationships.png', fullPage: true })

  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const mPage = await mCtx.newPage()
  await mPage.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await mPage.goto('http://127.0.0.1:5174/#relationships')
  await expect(mPage.getByText('Knit scarf')).toBeVisible()
  await mPage.screenshot({ path: '.local/relationships-mobile.png', fullPage: true })
  await mCtx.close(); await ctxA.close()

  // Immediate exit revokes keys, pending gesture, and memory/photo access BEFORE settlement!
  const left = await rpc<{ item: { status: string; sharedKeyActive: boolean; memoryAccessRevoked: boolean; photoAccessRevoked: boolean; settlementStatus: string; gestures: { id: string; status: string }[] } }>(b.session, 'leave', { id: prop.item.id })
  expect(left.item.status).toBe('ended')
  expect(left.item.sharedKeyActive).toBe(false)
  expect(left.item.memoryAccessRevoked).toBe(true)
  expect(left.item.photoAccessRevoked).toBe(true)
  expect(left.item.settlementStatus).toBe('pending')
  expect(left.item.gestures.find(g => g.id === gDance.item.gestures[0].id)?.status).toBe('revoked')

  // Apply default buyer/recipient/share/copy rules.
  const settled = await rpc<{ item: { settlementStatus: string; resolution: { title: string; ownerId?: string; shares?: Record<string, number>; copies?: string[]; separateStorylines?: boolean }[] } }>(a.session, 'settleDefault', { id: prop.item.id })
  expect(settled.item.settlementStatus).toBe('settled')
  const byTitle = Object.fromEntries(settled.item.resolution.map(r => [r.title, r]))
  expect(byTitle['Espresso machine'].ownerId).toBe(a.id)
  expect(byTitle['Knit scarf'].ownerId).toBe(b.id)
  expect(byTitle['Island ferry ticket'].ownerId).toBe(a.id)
  expect(byTitle['Coastal loft'].shares).toEqual({ [a.id]: 60, [b.id]: 40 })
  expect(byTitle['Shared hall draft'].copies?.sort()).toEqual([a.id, b.id].sort())
  expect(byTitle['Mochi the cat'].copies?.sort()).toEqual([a.id, b.id].sort())
  expect(byTitle['Private storyline'].separateStorylines).toBe(true)

  // Block closes the remaining active CNM agreement immediately!
  await rpc(a.session, 'block', { target: b.id }, 'resident_v2')
  const cnmAfter = await rpc<{ item: { status: string; sharedKeyActive: boolean } }>(a.session, 'get', { id: cnm.item.id })
  expect(cnmAfter.item.status).toBe('ended')
  expect(cnmAfter.item.sharedKeyActive).toBe(false)
})
