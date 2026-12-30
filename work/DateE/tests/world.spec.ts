import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import { operator } from '../infra/operator.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'world_v11') =>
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

test('districts, free transit, festivals, reviewed landmark, newspaper consent, mystery/group dates, secret admirer, dream world, and cinema', async ({ browser }) => {
  const a = await makeAdult('WorldA ' + randomUUID().slice(0, 4))
  const b = await makeAdult('WorldB ' + randomUUID().slice(0, 4))
  const c = await makeAdult('WorldC ' + randomUUID().slice(0, 4))
  const mod = await makeAdult('ModW ' + randomUUID().slice(0, 4))
  await operator('test', { action: 'moderator', id: mod.id })

  // Free public transit route & shared ride.
  const ride = await rpc<{ cost: number; sharedRide: boolean }>(a.session, 'ride', { modeId: 'metro', districtId: 'coastal', shared: true })
  expect(ride.cost).toBe(0)
  expect(ride.sharedRide).toBe(true)

  // Join Diwali festival & enforce newspaper consent.
  await rpc(a.session, 'joinEvent', { festivalId: 'diwali' })
  expect(await rpc(a.session, 'newspaperSubmit', { headline: 'No consent', consent: false }).then(() => 200, e => e.status)).toBe(400)
  await rpc(a.session, 'newspaperSubmit', { headline: 'Diwali lantern walk tonight!', consent: true })

  // Community project hidden until moderator approves it!
  const projTitle = 'Starlight Footbridge ' + randomUUID().slice(0, 4)
  const proj = await rpc<{ project: { id: string } }>(a.session, 'proposeProject', { title: projTitle, kind: 'bridge', district: 'community' })
  const beforeMod = await rpc<{ landmarks: { id: string }[] }>(b.session, 'snapshot')
  expect(beforeMod.landmarks.some(l => l.id === proj.project.id)).toBe(false)
  await rpc(mod.session, 'reviewProject', { projectId: proj.project.id, approve: true })
  const afterMod = await rpc<{ landmarks: { id: string; title: string }[] }>(b.session, 'snapshot')
  expect(afterMod.landmarks.some(l => l.title === projTitle)).toBe(true)

  // Mystery date blends both interests only after BOTH pick.
  const ms = await rpc<{ mystery: { id: string } }>(a.session, 'mysteryStart', { partnerId: b.id })
  const p1 = await rpc<{ result: unknown }>(a.session, 'mysteryPick', { mysteryId: ms.mystery.id, pick: 'Astronomy' })
  expect(p1.result).toBeNull()
  const p2 = await rpc<{ result: { destination: string } }>(b.session, 'mysteryPick', { mysteryId: ms.mystery.id, pick: 'Ocean' })
  expect(p2.result.destination).toBe('Nighttime Boat Under the Stars')

  // Secret admirer hides sender until mutual approval!
  const adm = await rpc<{ admirer: { id: string } }>(a.session, 'sendAdmirer', { to: b.id, hint: 'Window seat tea fan' })
  const bSnap = await rpc<{ admirers: { id: string; from: string | null; identityHidden: boolean }[] }>(b.session, 'snapshot')
  const seenBefore = bSnap.admirers.find(x => x.id === adm.admirer.id)!
  expect(seenBefore.identityHidden).toBe(true)
  expect(seenBefore.from).toBeNull()
  const revealed = await rpc<{ admirer: { from: string | null; identityHidden: boolean } }>(b.session, 'respondAdmirer', { admirerId: adm.admirer.id, accept: true })
  expect(revealed.admirer.identityHidden).toBe(false)
  expect(revealed.admirer.from).toBe(a.id)

  // Private dream world isolated from outsider (403)!
  const dw = await rpc<{ dreamWorld: { id: string } }>(a.session, 'createDreamWorld', { partnerId: b.id, theme: 'cloud_castle', title: 'Sky Keep' })
  expect(await rpc(c.session, 'viewDreamWorld', { id: dw.dreamWorld.id }).then(() => 200, e => e.status)).toBe(403)
  expect((await rpc<{ dreamWorld: { title: string } }>(b.session, 'viewDreamWorld', { id: dw.dreamWorld.id })).dreamWorld.title).toBe('Sky Keep')

  // Double/group date + local translation.
  const grp = await rpc<{ group: { id: string } }>(a.session, 'createGroup', { kind: 'double_date', title: 'Boardwalk evening', members: [b.id, c.id] })
  const sent = await rpc<{ translated: { text: string } }>(a.session, 'groupSend', { groupId: grp.group.id, text: 'Hello', translateTo: 'ta' })
  expect(sent.translated.text).toBe('vanakkam')

  // Synchronized cinema reel state.
  const cin = await rpc<{ cinema: { playing: boolean; offsetSec: number } }>(a.session, 'cinemaSync', { reelId: 'sunset_short', playing: true, offsetSec: 42 })
  expect(cin.cinema.playing).toBe(true)
  expect(cin.cinema.offsetSec).toBe(42)

  // Desktop & mobile screenshots.
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await page.goto('http://127.0.0.1:5174/#world')
  await expect(page.getByText(projTitle)).toBeVisible()
  await page.screenshot({ path: '.local/world.png', fullPage: true })

  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const mPage = await mCtx.newPage()
  await mPage.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, b.device)
  await mPage.goto('http://127.0.0.1:5174/#world')
  await expect(mPage.getByText(projTitle)).toBeVisible()
  await mPage.screenshot({ path: '.local/world-mobile.png', fullPage: true })
  await mCtx.close(); await ctx.close()

  await operator('test', { action: 'moderator', id: mod.id, revoke: true })
})
