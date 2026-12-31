import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'home8_v8') =>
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

test('shared home, guests vs private rooms, Sunday Together, co-adopted pet, async surprises, dream quiz, and separation', async ({ browser }) => {
  const a = await makeAdult('ShareA ' + randomUUID().slice(0, 4))
  const b = await makeAdult('ShareB ' + randomUUID().slice(0, 4))
  const guest = await makeAdult('GuestC ' + randomUUID().slice(0, 4))
  const outsider = await makeAdult('OutD ' + randomUUID().slice(0, 4))

  // Separate starter homes stay intact.
  const homeA = await rpc<{ home: { address: string } }>(a.session, 'claimHome', { buildingId: 'terrace' }, 'life_v6')
  const homeB = await rpc<{ home: { address: string } }>(b.session, 'claimHome', { buildingId: 'meadow' }, 'life_v6')

  // Form active agreement and open shared home combining engineer + chef rooms.
  const prop = await rpc<{ item: { id: string } }>(a.session, 'propose', { target: b.id, labels: ['cohabitation'] }, 'rel_v7')
  await rpc(b.session, 'respondProposal', { id: prop.item.id, decision: 'approve' }, 'rel_v7')
  const created = await rpc<{ home: { id: string } }>(a.session, 'createHome', {
    agreementId: prop.item.id, combinedProfessions: ['engineer', 'chef'], templates: ['rooftop', 'theatre'], lighting: 'lantern_party'
  })
  const hId = created.home.id
  await rpc(a.session, 'updateHome', { id: hId, privateNote: 'A secret diary', furniture: [{ id: 'f1', kind: 'sofa', room: 'hall', x: 1, z: 0 }] })
  await rpc(a.session, 'saveLayout', { id: hId, name: 'Lantern night' })
  await rpc(b.session, 'cook', { id: hId, dish: 'Lemon cake' })
  await rpc(a.session, 'setGuests', { id: hId, guestId: guest.id, allow: true })

  // Approved guest can view shared spaces (without privateRoom), CANNOT view private room or personal starter home!
  const guestView = await rpc<{ home: { privateRoom: unknown; cookedDishes: { dish: string }[] } }>(guest.session, 'viewHome', { id: hId })
  expect(guestView.home.privateRoom).toBeNull()
  expect(guestView.home.cookedDishes[0].dish).toBe('Lemon cake')
  expect(await rpc(guest.session, 'viewPrivateRoom', { id: hId, ownerId: a.id }).then(() => 200, e => e.status)).toBe(403)
  expect(await rpc(guest.session, 'enterHome', { target: a.id }, 'life_v6').then(() => 200, e => e.status)).toBe(403)
  expect(await rpc(outsider.session, 'viewHome', { id: hId }).then(() => 200, e => e.status)).toBe(403)
  for (const col of ['home_v8', 'pets_v8', 'mail_v8']) {
    expect((await client.listStorageObjects(outsider.session, col, undefined, 20)).objects?.length || 0).toBe(0)
  }

  // Sunday Together hides prompts until BOTH reveal.
  await rpc(a.session, 'sundayAnswer', { id: hId, answers: { breakfast: 0, weekend: 1 }, reveal: true })
  const mid = await rpc<{ home: { sunday: { bothRevealed: boolean; prompts: unknown[] } } }>(b.session, 'viewHome', { id: hId })
  expect(mid.home.sunday.bothRevealed).toBe(false)
  expect(mid.home.sunday.prompts.length).toBe(0)
  const both = await rpc<{ home: { sunday: { bothRevealed: boolean; prompts: unknown[] } } }>(b.session, 'sundayAnswer', { id: hId, answers: { breakfast: 0, weekend: 2 }, reveal: true })
  expect(both.home.sunday.bothRevealed).toBe(true)
  expect(both.home.sunday.prompts.length).toBe(7)

  // Co-adopt a pet with mutual consent!
  const adopted = await rpc<{ pet: { id: string } }>(a.session, 'adoptPet', { name: 'Pebble', species: 'fox', sharedHomeId: hId })
  await rpc(b.session, 'respondPetAdoption', { id: adopted.pet.id, accept: true })
  await rpc(a.session, 'petAction', { id: adopted.pet.id, kind: 'train', trick: 'spin' })
  await rpc(b.session, 'petAction', { id: adopted.pet.id, kind: 'walk' })

  // Async mailbox & scheduled surprise (future deliverAt hidden from recipient until due!).
  const inboxNow = (await rpc<{ now: number }>(a.session, 'inbox')).now
  await rpc(a.session, 'sendMail', { to: b.id, kind: 'fridge_note', title: 'Chai ready', body: 'On the stove!' })
  await rpc(a.session, 'sendMail', { to: b.id, kind: 'gift', title: 'Ceramic mug', body: 'For rainy days' })
  const future = await rpc<{ item: { id: string } }>(a.session, 'sendMail', {
    to: b.id, kind: 'surprise', title: 'Midnight surprise', body: 'Top secret!', deliverAt: inboxNow + 86400000
  })
  const bInbox = await rpc<{ inbox: { title: string }[] }>(b.session, 'inbox')
  expect(bInbox.inbox.some(m => m.title === 'Chai ready')).toBe(true)
  expect(bInbox.inbox.some(m => m.title === 'Ceramic mug')).toBe(true)
  expect(bInbox.inbox.some(m => m.title === 'Midnight surprise')).toBe(false)
  expect(await rpc(b.session, 'readMail', { id: future.item.id }).then(() => 200, e => e.status)).toBe(403)

  // Capture desktop & mobile screenshots.
  const ctxA = await browser.newContext()
  const pageA = await ctxA.newPage()
  await pageA.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await pageA.goto('http://127.0.0.1:5174/#shared-home')
  await expect(pageA.locator('.pill', { hasText: 'Lantern party' })).toBeVisible()
  await pageA.screenshot({ path: '.local/shared-home.png', fullPage: true })
  await pageA.goto('http://127.0.0.1:5174/#pets')
  await expect(pageA.getByRole('heading', { name: 'Pebble' })).toBeVisible()
  await pageA.screenshot({ path: '.local/pets.png', fullPage: true })

  const ctxB = await browser.newContext()
  const pageB = await ctxB.newPage()
  await pageB.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await pageB.goto('http://127.0.0.1:5174/#mailbox')
  await expect(pageB.getByText('Chai ready')).toBeVisible()
  await expect(pageB.locator('body')).not.toContainText('Midnight surprise')
  await pageB.screenshot({ path: '.local/mailbox.png', fullPage: true })

  // The quiz is behind the same member gate as the apartment studio.
  const gCtx = await browser.newContext()
  const gPage = await gCtx.newPage()
  await gPage.goto('http://127.0.0.1:5174/#dream-home')
  await expect(gPage.getByRole('heading', {name:'Sign in to unlock this'})).toBeVisible()
  await gPage.addInitScript(d => {
    localStorage.setItem('datee-device-17350', d)
    localStorage.setItem('datee-pilot-17350', 'yes')
  }, a.device)
  await gPage.reload()
  await gPage.getByRole('button', { name: 'Partner A: Reveal answers' }).click()
  await expect(gPage.getByText(/Your shared dream home/)).toHaveCount(0)
  await gPage.getByRole('button', { name: 'Partner B: Reveal answers' }).click()
  await expect(gPage.getByText(/Your shared dream home/)).toBeVisible()
  await gPage.screenshot({ path: '.local/dream-home.png', fullPage: true })

  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const mPage = await mCtx.newPage()
  await mPage.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await mPage.goto('http://127.0.0.1:5174/#shared-home')
  await expect(mPage.locator('.pill', { hasText: 'Lantern party' })).toBeVisible()
  await mPage.screenshot({ path: '.local/shared-home-mobile.png', fullPage: true })
  await mCtx.close(); await gCtx.close(); await ctxB.close(); await ctxA.close()

  // Separation immediately revokes shared home + guest pass, keeps separate homes, and splits shared pet into private copies!
  await rpc(b.session, 'leave', { id: prop.item.id }, 'rel_v7')
  expect(await rpc(guest.session, 'viewHome', { id: hId }).then(() => 200, e => e.status)).toBe(403)
  expect((await rpc<{ home: { address: string } }>(a.session, 'enterHome', {}, 'life_v6')).home.address).toBe(homeA.home.address)
  expect((await rpc<{ home: { address: string } }>(b.session, 'enterHome', {}, 'life_v6')).home.address).toBe(homeB.home.address)
  const petsA = await rpc<{ items: { name: string; owners: string[] }[] }>(a.session, 'listPets')
  const petsB = await rpc<{ items: { name: string; owners: string[]; copiedFrom: string | null }[] }>(b.session, 'listPets')
  expect(petsA.items.some(p => p.name === 'Pebble' && p.owners.length === 1 && p.owners[0] === a.id)).toBe(true)
  expect(petsB.items.some(p => p.name === 'Pebble' && p.owners.length === 1 && p.owners[0] === b.id && p.copiedFrom === adopted.pet.id)).toBe(true)
})
