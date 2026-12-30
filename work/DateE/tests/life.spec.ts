import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'life_v6') =>
  (await client.rpc(who, route, { ...fields, action })).payload as T

async function makeAdult(name: string, showOccupation = false) {
  const device = randomUUID()
  const session = await client.authenticateDevice(device, true)
  await rpc(session, 'join', { code: await issue('test'), adult: true, intent: 'Both' }, 'garden_v1')
  const self = await rpc<Account>(session, 'self', {}, 'resident_v2')
  await rpc(session, 'edit', {
    revision: self.revision,
    profile: { ...self.profile, name, discover: true, online: true, showOccupation }
  }, 'resident_v2')
  return { device, session, id: session.user_id! }
}

test('server assigns 200 distinct homes, arbitrates unit-200 race, rejects 201st, and allocates second building', async () => {
  test.setTimeout(90000)
  const admin = await makeAdult('ResetAdmin ' + randomUUID().slice(0, 4))
  await rpc(admin.session, 'resetHomesTest')
  try {
    const assigned = new Set<string>()
  for (let batch = 0; batch < 199; batch += 10) {
    const size = Math.min(10, 199 - batch)
    const created = await Promise.all(Array.from({ length: size }, async () => {
      const s = await client.authenticateDevice(randomUUID(), true)
      await rpc(s, 'join', { code: await issue('test'), adult: true, intent: 'Friendship' }, 'garden_v1')
      return s
    }))
    // Claim sequentially inside batch to guarantee deterministic 199 fills without retry exhaustion.
    for (const s of created) {
      const res = await rpc<{ home: { address: string } }>(s, 'claimHome', { buildingId: 'terrace' })
      assigned.add(res.home.address)
    }
  }
  expect(assigned.size).toBe(199)

    // Competing concurrent claims on the final vacancy (unit 200)!
    const racerA = await makeAdult('RacerA ' + randomUUID().slice(0, 4))
    const racerB = await makeAdult('RacerB ' + randomUUID().slice(0, 4))
    const results = await Promise.allSettled([
      rpc<{ home: { address: string; unit: number } }>(racerA.session, 'claimHome', { buildingId: 'terrace' }),
      rpc<{ home: { address: string; unit: number } }>(racerB.session, 'claimHome', { buildingId: 'terrace' })
    ])
    const winners = results.filter(r => r.status === 'fulfilled') as PromiseFulfilledResult<{ home: { address: string; unit: number } }>[]
    const losers = results.filter(r => r.status === 'rejected')
    expect(winners.length).toBe(1)
    expect(losers.length).toBe(1)
    expect(winners[0].value.home.address).toBe('sunbeam/terrace/200')
    assigned.add(winners[0].value.home.address)
    expect(assigned.size).toBe(200)

    // 201st claim on Sunset Terrace is rejected cleanly.
    const extra = await makeAdult('Extra ' + randomUUID().slice(0, 4))
    const status201 = await rpc(extra.session, 'claimHome', { buildingId: 'terrace' }).then(() => 200, e => e.status)
    expect(status201).toBeGreaterThanOrEqual(400)

    // Allocation in second standard building (Meadow Court) in the SAME city succeeds!
    const meadow = await rpc<{ home: { city: string; buildingId: string; address: string } }>(extra.session, 'claimHome', { buildingId: 'meadow' })
    expect(meadow.home.city).toBe('sunbeam')
    expect(meadow.home.address).toBe('sunbeam/meadow/001')

    const status = await rpc<{ buildings: { id: string; occupied: number; capacity: number }[] }>(extra.session, 'buildings')
    expect(status.buildings.find(b => b.id === 'terrace')?.occupied).toBe(200)
    expect(status.buildings.find(b => b.id === 'meadow')?.occupied).toBe(1)
  } finally {
    await rpc(admin.session, 'resetHomesTest')
  }
})

test('4-room apartment, preserved guest hall, career switching, showroom privacy, and zero-match solo city life', async ({ browser }) => {
  test.setTimeout(60000)
  const a = await makeAdult('HomeA ' + randomUUID().slice(0, 4), true)
  const b = await makeAdult('HomeB ' + randomUUID().slice(0, 4), true)
  const c = await makeAdult('SoloC ' + randomUUID().slice(0, 4), false)
  await rpc(a.session, 'resetHomesTest')

  const ctxA = await browser.newContext()
  const pageA = await ctxA.newPage()
  // Seed guest hall design (Style: Sage = 1, Rug: Lagoon = 1, Decor: Lamp = 1) before claiming home.
  await pageA.addInitScript(d => {
    localStorage.setItem('datee-device-17350', d)
    localStorage.setItem('datee-pilot-17350', 'yes')
    localStorage.setItem('datee.room.v1', JSON.stringify({ Profession: 1, View: 0, Style: 1, Shelf: 0, Pet: 0, Weather: 0, Rug: 1, Decor: 1 }))
  }, a.device)

  // Save guest room design into A's account first so claimHome imports it automatically.
  await rpc(a.session, 'designs', {
    designs: {
      avatar: { Face: 0, Complexion: 0, Height: 0, Build: 0, Hair: 0, Outfit: 0, Accessory: 0 },
      room: { Profession: 1, View: 0, Style: 1, Shelf: 0, Pet: 0, Weather: 0, Rug: 1, Decor: 1 }
    }
  }, 'resident_v2')

  await pageA.goto('http://127.0.0.1:5174/#home')
  await pageA.getByRole('button', { name: 'Claim in Sunset Terrace' }).click()
  await expect(pageA.locator('[data-unit="sunbeam/terrace/001"]')).toBeVisible()

  // Verify saved guest hall decorations were preserved!
  await pageA.locator('summary', { hasText: 'Decorate hall' }).click()
  await expect(pageA.getByRole('combobox', { name: 'Style', exact: true })).toHaveValue('1')
  await expect(pageA.getByRole('combobox', { name: 'Rug', exact: true })).toHaveValue('1')
  await expect(pageA.getByRole('combobox', { name: 'Decor', exact: true })).toHaveValue('1')

  // Walk inside all 4 rooms (hall -> bedroom -> kitchen -> restroom -> exit to city lobby -> back).
  await pageA.getByRole('button', { name: 'Walk inside 4 rooms' }).click()
  await pageA.locator('canvas[data-ready=true]').waitFor({ timeout: 15000 })
  await pageA.locator('.life-room-frame').scrollIntoViewIfNeeded()
  await pageA.screenshot({ path: '.local/home-4room.png' })
  await pageA.getByRole('button', { name: 'Bedroom', exact: true }).click()
  await expect(pageA.locator('.apt-shell')).toHaveAttribute('data-room', 'bedroom')
  await pageA.getByRole('button', { name: 'Kitchen', exact: true }).click()
  await expect(pageA.locator('.apt-shell')).toHaveAttribute('data-room', 'kitchen')
  await pageA.getByRole('button', { name: 'Restroom', exact: true }).click()
  await expect(pageA.locator('.apt-shell')).toHaveAttribute('data-room', 'restroom')
  await pageA.getByRole('button', { name: 'Exit to city' }).click()
  await expect(pageA.getByRole('heading', { name: /City hub/ })).toBeVisible()

  // Profession switching preserves belongings & milestones!
  await rpc(a.session, 'setProfession', { mode: 'real', professionId: 'engineer', employer: 'SecretCorp', showEmployer: false })
  await rpc(a.session, 'doActivity', { professionId: 'engineer', choices: [0, 1, 2], idempotencyKey: 'eng-1' })
  const dup = await rpc<{ duplicate: boolean }>(a.session, 'doActivity', { professionId: 'engineer', choices: [0, 1, 2], idempotencyKey: 'eng-1' })
  expect(dup.duplicate).toBe(true)
  await rpc(a.session, 'setProfession', { mode: 'dream', professionId: 'chef', employer: 'SecretCorp', showEmployer: false })
  const afterCook = await rpc<{ belongings: { kind: string }[]; milestones: string[] }>(a.session, 'doActivity', { professionId: 'chef', choices: [1, 0, 2], idempotencyKey: 'chef-1' })
  expect(afterCook.belongings.some(x => x.kind === 'engineer')).toBe(true)
  expect(afterCook.belongings.some(x => x.kind === 'chef')).toBe(true)
  expect(afterCook.milestones).toContain('activity_engineer')
  expect(afterCook.milestones).toContain('activity_chef')

  // B claims equal starter home in Meadow Court with a different profession.
  const bHome = await rpc<{ home: { address: string } }>(b.session, 'claimHome', { buildingId: 'meadow' })
  expect(bHome.home.address).toBe('sunbeam/meadow/001')
  await rpc(b.session, 'setProfession', { mode: 'dream', professionId: 'photographer' })

  // Showroom starts OFF -> B denied (403).
  expect(await rpc(b.session, 'viewShowroom', { target: a.id }).then(() => 200, e => e.status)).toBe(403)
  // Private home access by B is ALWAYS denied (403), even after showroom opens!
  await rpc(a.session, 'saveShowroom', {
    enabled: true,
    experienceEnabled: true,
    inviteText: 'Try my signature dish!',
    items: [{ id: 'it-1', category: 'books', title: 'Salt Fat Acid Heat', note: 'Favorite kitchen read' }]
  })
  expect(await rpc(b.session, 'enterHome', { target: a.id }).then(() => 200, e => e.status)).toBe(403)
  // Raw storage read on homes_v6 / life_v6 / community_v6 returns zero objects.
  for (const col of ['homes_v6', 'life_v6', 'community_v6']) {
    const raw = await client.listStorageObjects(b.session, col, undefined, 20)
    expect(raw.objects?.length || 0).toBe(0)
  }

  const ctxB = await browser.newContext()
  const pageB = await ctxB.newPage()
  await pageB.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await pageB.goto('http://127.0.0.1:5174/#showroom/' + a.id)
  await expect(pageB.getByText('Salt Fat Acid Heat')).toBeVisible()
  await expect(pageB.getByRole('heading', { name: /HomeA / })).toBeVisible()
  await expect(pageB.getByText(/Experience my life/)).toBeVisible()
  // Employer and private unit address MUST stay hidden!
  await expect(pageB.locator('body')).not.toContainText('SecretCorp')
  await expect(pageB.locator('body')).not.toContainText('sunbeam/terrace/001')
  await pageB.screenshot({ path: '.local/showroom.png' })

  // Blocking B revokes showroom access immediately!
  await rpc(a.session, 'block', { target: b.id }, 'resident_v2')
  expect(await rpc(b.session, 'viewShowroom', { target: a.id }).then(() => 200, e => e.status)).toBe(403)

  // Career-free zero-match solo resident C enjoys allowance, free transport, library, clubs, landmarks, and photo contest!
  await rpc(c.session, 'setProfession', { mode: 'skip', professionId: null })
  const al1 = await rpc<{ claimed: boolean; coins: number }>(c.session, 'claimAllowance')
  const al2 = await rpc<{ claimed: boolean; coins: number }>(c.session, 'claimAllowance')
  expect(al1.claimed).toBe(true)
  expect(al1.coins).toBe(100)
  expect(al2.claimed).toBe(false)
  const travel = await rpc<{ cost: number }>(c.session, 'travel', { venueId: 'library' })
  expect(travel.cost).toBe(0)
  await rpc(c.session, 'libraryPost', { title: 'Invisible Cities', note: 'Wonder-filled short chapters' })
  await rpc(c.session, 'clubToggle', { clubId: 'reading' })
  await rpc(c.session, 'clubPost', { clubId: 'reading', text: 'Starting chapter 1 tonight!' })
  const disc = await rpc<{ rewarded: number; coins: number }>(c.session, 'discover', { landmarkId: 'alcove' })
  expect(disc.rewarded).toBe(15)
  const entry = await rpc<{ entry: { id: string } }>(c.session, 'contestSubmit', { title: 'Rain on the fountain', venue: 'Bloom Café', lens: '35mm prime', light: 'Soft rain' })
  const v1 = await rpc<{ duplicate: boolean; voteCount: number }>(b.session, 'contestVote', { entryId: entry.entry.id })
  const v2 = await rpc<{ duplicate: boolean; voteCount: number }>(b.session, 'contestVote', { entryId: entry.entry.id })
  expect(v1.duplicate).toBe(false)
  expect(v1.voteCount).toBe(1)
  expect(v2.duplicate).toBe(true)
  expect(v2.voteCount).toBe(1)

  const ctxC = await browser.newContext()
  const pageC = await ctxC.newPage()
  await pageC.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, c.device)
  await pageC.goto('http://127.0.0.1:5174/#city')
  await expect(pageC.getByText('115')).toBeVisible()
  await pageC.screenshot({ path: '.local/city-life.png', fullPage: true })

  // Mobile 390x844 touch + reduced motion check on #home.
  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const mPage = await mCtx.newPage()
  await mPage.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await mPage.goto('http://127.0.0.1:5174/#home')
  await expect(mPage.locator('[data-unit="sunbeam/terrace/001"]')).toBeVisible()
  await mPage.screenshot({ path: '.local/home-mobile.png', fullPage: true })

  await mCtx.close(); await ctxC.close(); await ctxB.close(); await ctxA.close()
  await rpc(a.session, 'resetHomesTest')
})
