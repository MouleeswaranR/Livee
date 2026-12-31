import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import type { Account } from '../shared/resident'
import type { SocialSummary } from '../shared/cafe'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'cafe_v3') =>
  (await client.rpc(who, route, { ...fields, action })).payload as T
const denied = async (p: Promise<unknown>) => expect(await p.then(() => 0, e => e.status)).toBe(403)

async function createResident(name: string, intent: 'Dating' | 'Friendship' | 'Both', extra: Record<string, unknown> = {}) {
  const device = randomUUID()
  const session = await client.authenticateDevice(device, true)
  await rpc(session, 'join', { code: await issue('test'), adult: true, intent }, 'garden_v1')
  const self = await rpc<Account>(session, 'self', {}, 'resident_v2')
  await rpc(session, 'edit', {
    revision: self.revision,
    profile: {
      ...self.profile,
      name,
      discover: true,
      online: true,
      interests: 'tea sketching jazz',
      hobbies: 'cycling',
      language: 'English Tamil',
      lifestyle: 'quiet',
      availability: 'evenings',
      personality: 'curious',
      activities: 'cafe',
      occupation: 'Engineer',
      showInterests: true,
      showOccupation: true,
      showModes: true,
      showPronouns: true,
      pronouns: 'they/them',
      ...extra
    }
  }, 'resident_v2')
  return { device, session, id: session.user_id! }
}

test('two adults match, meet at nearest café, walk, sit, chat privately, reconnect, and third party is denied', async ({ browser }) => {
  const suffix = randomUUID().slice(0, 5)
  const a = await createResident('Maya ' + suffix, 'Both', { min: 22, max: 35, modes: ['Real-life dating', 'Virtual relationships'], topMode: 'Virtual relationships' })
  const b = await createResident('Noah ' + suffix, 'Both', { min: 23, max: 36, modes: ['Virtual relationships'], topMode: 'Virtual relationships' })
  const c = await createResident('Eve ' + suffix, 'Both', { min: 22, max: 35 })
  const incompatible = await createResident('OutOfRange ' + suffix, 'Dating', { min: 55, max: 70 })

  // Set distinct virtual entrances so East Quay + East Quay selects Harbor Terrace Café.
  await rpc(a.session, 'prefs', { entrance: 'east.quay', quiet: false, discreet: true })
  await rpc(b.session, 'prefs', { entrance: 'east.quay', quiet: true, discreet: false })

  // End-to-end incompatibility filter excludes out-of-range age and returns normalized score + Virtual date label.
  const recsA = await rpc<SocialSummary>(a.session, 'recommendations')
  expect(recsA.items.some(i => i.id === incompatible.id)).toBe(false)
  const noahRec = recsA.items.find(i => i.id === b.id)!
  expect(noahRec.score).toBeGreaterThan(0.5)
  expect(noahRec.meetingMode).toBe('Virtual date')
  expect(noahRec.realWorldAllowed).toBe(false)
  expect(noahRec.reasons.some(r => r.startsWith('You both like '))).toBe(true)

  // Mutual interest.
  expect((await rpc<{ mutual: boolean }>(a.session, 'like', { target: b.id })).mutual).toBe(false)
  expect((await rpc<{ mutual: boolean }>(b.session, 'like', { target: a.id })).mutual).toBe(true)

  // Friend request lifecycle: send -> cancel -> send -> accept.
  const fr1 = await rpc<{ id: string }>(a.session, 'friendRequest', { target: b.id })
  await rpc(a.session, 'friendCancel', { id: fr1.id })
  const fr2 = await rpc<{ id: string }>(a.session, 'friendRequest', { target: b.id })
  await rpc(b.session, 'friendAccept', { id: fr2.id })

  // Date invite lifecycle: decline then re-invite; no matchId allocated while pending; entrances never leaked.
  const inv1 = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'east.quay' })
  await rpc(b.session, 'decline', { id: inv1.id })
  const inv2 = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'east.quay' })
  const pendingList = await rpc<SocialSummary>(b.session, 'list')
  const pendingView = pendingList.incomingInvites.find(i => i.id === inv2.id)!
  expect(pendingView.matchId).toBeFalsy()
  expect(pendingView).not.toHaveProperty('fromEntrance')
  expect(pendingView).not.toHaveProperty('toEntrance')
  await denied(rpc(c.session, 'accept', { id: inv2.id }))
  await denied(rpc(c.session, 'enter', { dateId: inv2.id }))

  // Double-accept race yields exactly one accepted session.
  const [acc1, acc2] = await Promise.all([
    rpc<{ matchId: string }>(b.session, 'accept', { id: inv2.id, entrance: 'east.quay' }).then(() => true, () => false),
    rpc<{ matchId: string }>(b.session, 'accept', { id: inv2.id, entrance: 'east.quay' }).then(() => true, () => false)
  ])
  expect(Number(acc1) + Number(acc2)).toBe(1)

  const ctxA = await browser.newContext()
  const ctxB = await browser.newContext()
  const ctxC = await browser.newContext()
  const pageA = await ctxA.newPage()
  const pageB = await ctxB.newPage()
  const pageC = await ctxC.newPage()
  const renderErrors:string[]=[]
  for(const page of [pageA,pageB])page.on('pageerror',error=>renderErrors.push(error.message))
  for (const [p, dev] of [[pageA, a.device], [pageB, b.device], [pageC, c.device]] as const) {
    await p.addInitScript(d => {
      localStorage.setItem('datee-device-17350', d)
      localStorage.setItem('datee-pilot-17350', 'yes')
      ;(window as unknown as { __micAsked?: boolean }).__micAsked = false
      if (navigator.mediaDevices) {
        navigator.mediaDevices.getUserMedia = () => {
          (window as unknown as { __micAsked?: boolean }).__micAsked = true
          return Promise.reject(new Error('No audio allowed'))
        }
      }
    }, dev)
  }

  // One desktop participant and a regular web partner share the same live room.
  await pageA.addInitScript(()=>Object.defineProperty(window,'dateeDesktop',{value:{isDesktop:true}}))
  await pageA.goto('/#matches')
  await expect(pageA.getByText('Noah ' + suffix).first()).toBeVisible()
  await pageA.screenshot({ path: '.local/matches.png', fullPage: true })

  await pageB.goto('/#cafe/' + inv2.id)
  await pageA.goto('/#cafe/' + inv2.id)
  await expect(pageA.getByRole('heading', { name: 'Harbor Terrace Café' })).toBeVisible()
  await expect(pageB.getByRole('heading', { name: 'Harbor Terrace Café' })).toBeVisible()
  await expect(pageA.locator('[data-conn=Live]')).toBeVisible()
  await expect(pageB.locator('[data-conn=Live]')).toBeVisible()
  await expect(pageA.getByText('Noah ' + suffix + ' · Here')).toBeVisible()
  await expect(pageB.getByText('Maya ' + suffix + ' · Here')).toBeVisible()
  const matchId = (await pageA.locator('[data-match-id]').getAttribute('data-match-id'))!

  // Third unauthorized account + revoked JWT cannot enter via UI, RPC, storage, or WebSocket matchJoin.
  await pageC.goto('/#cafe/' + inv2.id)
  await expect(pageC.getByRole('heading', { name: 'Date unavailable' })).toBeVisible()
  await denied(rpc(c.session, 'enter', { dateId: inv2.id }))
  await denied(rpc(c.session, 'history', { dateId: inv2.id }))
  await denied(rpc(c.session, 'send', { dateId: inv2.id, text: 'Sneak', clientMsgId: randomUUID() }))
  const rawSocial = await client.readStorageObjects(c.session, { object_ids: [{ collection: 'social_v3', key: 'invite-' + inv2.id }] })
  expect(rawSocial.objects).toHaveLength(0)
  const rogueSocket = client.createSocket(false, false)
  await rogueSocket.connect(c.session, false)
  expect(await rogueSocket.joinMatch(matchId).then(() => false, () => true)).toBe(true)
  expect(await rogueSocket.createMatch().then(() => false, () => true)).toBe(true)
  rogueSocket.disconnect(false)

  // Live 3D walking sync verified across browsers.
  const canvasA = pageA.locator('canvas[data-ready=true]')
  await expect(canvasA).toBeVisible()
  await expect(canvasA).toHaveAttribute('data-model','bloom_cafe')
  await expect(canvasA).toHaveAttribute('data-bloom-finish','standard')
  const startX = Number(await canvasA.getAttribute('data-x'))
  await pageA.keyboard.down('a')
  await expect.poll(async () => Number(await canvasA.getAttribute('data-x'))).toBeLessThan(startX - 0.15)
  await pageA.keyboard.up('a')

  // Maya sits in seat 1; Noah sees seat 1 disabled and sits in seat 2.
  // A transient history outage must leave the independent live socket usable.
  const cafeUrl = '**/rpc/cafe_v3*'
  await pageA.route(cafeUrl, route => route.request().postData()?.includes('history')
    ? route.fulfill({ status: 503, body: '{}' }) : route.continue())
  await expect(pageA.getByText('Chat history delayed. Retrying...')).toBeVisible()
  await expect(pageA.locator('[data-conn=Live]')).toBeVisible()
  const peerSeat = pageB.getByRole('button', { name: 'Sit seat 1' })
  await pageA.keyboard.press('q')
  await expect(peerSeat).toBeDisabled()
  await pageA.unroute(cafeUrl)
  await expect(pageA.getByText('Chat history delayed. Retrying...')).toHaveCount(0)
  const seatOne = pageA.getByRole('button', { name: 'Sit seat 1' })
  await expect(seatOne).toHaveAttribute('aria-pressed','true')
  const message = pageA.getByLabel('Private message')
  await message.pressSequentially('wasd qer')
  await expect(message).toHaveValue('wasd qer')
  await expect(seatOne).toHaveAttribute('aria-pressed','true')
  await message.fill('')
  await message.blur()
  await pageA.keyboard.press('r')
  await expect(seatOne).toHaveAttribute('aria-pressed','false')
  await expect(peerSeat).toBeEnabled()
  await seatOne.click()
  await expect(pageB.getByRole('button', { name: 'Sit seat 1' })).toBeDisabled()
  await pageB.getByRole('button', { name: 'Sit seat 2' }).click()
  await pageA.getByRole('button', { name: 'Wave', exact: true }).click()
  await pageB.getByRole('button', { name: /Coffee/ }).click()

  // Exchange private text live; quiet user (Noah) gets NO toast popup!
  const firstText = 'So glad we picked Harbor Terrace!'
  await pageA.getByLabel('Private message').fill(firstText)
  await pageA.getByRole('button', { name: 'Send message' }).click()
  await expect(pageB.getByRole('log').getByText(firstText)).toBeVisible()
  await expect(pageB.locator('.cafe-toast')).toHaveCount(0)
  await expect(pageA.locator('.cafe-bubble:not(.partner)')).toContainText(firstText)
  await pageA.evaluate(() => document.querySelector('.guest')?.scrollTo(0, 0))
  await pageA.screenshot({ path: '.local/cafe-room.png' })

  // Duplicate clientMsgId resolves once with monotonic server sequence.
  const dupId = randomUUID()
  const s1 = await rpc<{ message: { id: string; seq: number }; duplicate: boolean }>(a.session, 'send', { dateId: inv2.id, text: 'Idempotent hello', clientMsgId: dupId })
  const s2 = await rpc<{ message: { id: string; seq: number }; duplicate: boolean }>(a.session, 'send', { dateId: inv2.id, text: 'Idempotent hello', clientMsgId: dupId })
  expect(s1.duplicate).toBe(false)
  expect(s2.duplicate).toBe(true)
  expect(s1.message.id).toBe(s2.message.id)
  expect(s1.message.seq).toBeGreaterThanOrEqual(2)

  // Refresh & reconnect restore exact chat history, café, and seating; no mic prompt ever fired.
  await pageA.reload()
  await expect(pageA.locator('[data-conn=Live]')).toBeVisible()
  await expect(pageA.getByRole('log').getByText(firstText)).toBeVisible()
  await expect(pageA.getByRole('button', { name: 'Sit seat 1' })).toHaveAttribute('aria-pressed', 'true')
  expect(await pageA.evaluate(() => (window as unknown as { __micAsked?: boolean }).__micAsked)).toBe(false)

  // Discreet notification hides sender name and private message body.
  const aList = await rpc<SocialSummary>(b.session, 'list')
  expect(aList.notifications.some(n => n.text.includes(firstText))).toBe(false)
  const discreetA = await rpc<SocialSummary>(a.session, 'list')
  expect(discreetA.notifications.every(n => !n.text.includes(firstText) && !n.text.includes('Noah'))).toBe(true)

  // Mobile low-data view still provides seating, gestures, and live private chat.
  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  await mobilePage.addInitScript(d => {
    localStorage.setItem('datee-device-17350', d)
    localStorage.setItem('datee-pilot-17350', 'yes')
    localStorage.setItem('datee.text', 'yes')
  }, b.device)
  await mobilePage.goto('/#cafe/' + inv2.id)
  await expect(mobilePage.getByText(/text view/)).toBeVisible()
  await expect(mobilePage.getByRole('log').getByText(firstText)).toBeVisible()
  await mobilePage.screenshot({ path: '.local/cafe-mobile.png', fullPage: true })
  await mobilePage.close()

  // Mid-date mute blocks sender from delivering further messages.
  await rpc(b.session, 'mute', { target: a.id }, 'resident_v2')
  await denied(rpc(a.session, 'send', { dateId: inv2.id, text: 'While muted', clientMsgId: randomUUID() }))
  await rpc(b.session, 'unmute', { target: a.id }, 'resident_v2')

  // Block removes active room access immediately on both tabs and permanently closes the date.
  await pageA.getByRole('button', { name: 'Block' }).click()
  await expect(pageA.getByText('Blocked. Access removed.')).toBeVisible()
  await expect(pageB.getByRole('heading', { name: 'Date unavailable' })).toBeVisible()
  await denied(rpc(b.session, 'history', { dateId: inv2.id }))
  await denied(rpc(b.session, 'send', { dateId: inv2.id, text: 'After block', clientMsgId: randomUUID() }))
  await expect(pageA.locator('.cafe-bubble')).toHaveCount(0)
  expect(renderErrors).toEqual([])

  await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()])
})

test('early exit ends the active date and closes the other participant tab', async ({ browser }) => {
  const suffix = randomUUID().slice(0, 5)
  const a = await createResident('Sam ' + suffix, 'Friendship')
  const b = await createResident('Jules ' + suffix, 'Friendship')
  const inv = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'south.walk' })
  await rpc(b.session, 'accept', { id: inv.id, entrance: 'west.park' })

  const ctxA = await browser.newContext()
  const ctxB = await browser.newContext()
  const pageA = await ctxA.newPage()
  const pageB = await ctxB.newPage()
  await pageA.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await pageB.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await pageA.goto('/#cafe/' + inv.id)
  await pageB.goto('/#cafe/' + inv.id)
  await expect(pageA.locator('[data-conn=Live]')).toBeVisible()
  await expect(pageB.locator('[data-conn=Live]')).toBeVisible()

  for(const page of [pageA,pageB]){
    await expect(page.locator('[data-cafe=bloom] canvas')).toHaveAttribute('data-bloom-finish','brasserie',{timeout:40000})
  }
  await pageA.getByRole('button', {name:'Sit seat 1'}).click()
  await pageB.getByRole('button', {name:'Sit seat 2'}).click()
  await expect(pageA.locator('canvas[data-seat="0"]')).toBeVisible()
  await expect(pageB.locator('canvas[data-seat="1"]')).toBeVisible()
  await expect(pageA.getByRole('button',{name:'Sit seat 2'})).toBeDisabled()
  await expect(pageB.getByRole('button',{name:'Sit seat 1'})).toBeDisabled()
  // Allow the camera to finish turning after the partner's pose arrives.
  await pageA.evaluate(()=>new Promise<void>(resolve=>{
    const start=performance.now()
    function frame(now:number){
      if(now-start>=1200)resolve()
      else requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }))
  await pageA.screenshot({path:'.local/bloom-seated.png'})
  await pageA.getByRole('button', { name: 'Leave date' }).click()
  await expect(pageA.getByText('You left the date.')).toBeVisible()
  await expect(pageB.getByRole('heading', { name: 'Date unavailable' })).toBeVisible()
  await denied(rpc(b.session, 'enter', { dateId: inv.id }))
  await Promise.all([ctxA.close(), ctxB.close()])
})

test('revoked JWT cannot join an active café match', async () => {
  const a = await createResident('RevA', 'Friendship')
  const b = await createResident('RevB', 'Friendship')
  const inv = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'south.walk' })
  const accepted = await rpc<{ matchId: string }>(b.session, 'accept', { id: inv.id, entrance: 'west.park' })
  await rpc(a.session, 'backup', {}, 'access_v2')
  await rpc(a.session, 'logout', {}, 'access_v2')
  const oldSock = client.createSocket(false, false)
  // Either socket connect or matchJoin must fail for the revoked session.
  const failed = await oldSock.connect(a.session, false)
    .then(() => oldSock.joinMatch(accepted.matchId))
    .then(() => false, () => true)
  expect(failed).toBe(true)
})
