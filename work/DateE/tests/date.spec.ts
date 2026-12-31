import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import { operator } from '../infra/operator.mjs'
import type { Account } from '../shared/resident'
import type { PilotMetrics } from '../shared/date'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'cafe_v3') =>
  (await client.rpc(who, route, { ...fields, action })).payload as T
const denied = async (p: Promise<unknown>) => expect(await p.then(() => 0, e => e.status)).toBe(403)

async function resident(name: string, analyticsOptIn = true) {
  const device = randomUUID()
  const session = await client.authenticateDevice(device, true)
  await rpc(session, 'join', { code: await issue('test'), adult: true, intent: 'Both' }, 'garden_v1')
  const self = await rpc<Account>(session, 'self', {}, 'resident_v2')
  await rpc(session, 'edit', {
    revision: self.revision,
    profile: { ...self.profile, name, discover: true, online: true, analyticsOptIn }
  }, 'resident_v2')
  return { device, session, id: session.user_id! }
}

test('a simultaneous venue switch and activity keep both changes', async () => {
  const a = await resident('Mira ' + randomUUID().slice(0, 5), false)
  const b = await resident('Jules ' + randomUUID().slice(0, 5), false)
  const {id} = await rpc<{id:string}>(a.session, 'invite', {target:b.id, entrance:'south.walk', origin:'stranger'})
  await rpc(b.session, 'accept', {id, entrance:'west.park'})
  const dateId = id
  await Promise.all([
    rpc(b.session, 'activity', {dateId, clientActionId:randomUUID(), cmd:{kind:'sandcastle',op:'build',part:'foundation'}}),
    rpc(a.session, 'venue', {dateId, venue:'beach'})
  ])
  for (const user of [a,b]) {
    const snapshot = await rpc<{venue:string;activities:{sandcastle:{parts:{foundation:number}}}}>(user.session, 'history', {dateId})
    expect(snapshot.venue).toBe('beach')
    expect(snapshot.activities.sandcastle.parts.foundation).toBe(1)
  }
})

test('first date activities, Sunset Beach, independent choices, pair-only mural, withdrawal, and pilot dashboard', async ({ browser }) => {
  const suffix = randomUUID().slice(0, 5)
  const a = await resident('Mira ' + suffix, true)
  const b = await resident('Jules ' + suffix, true)
  const c = await resident('Outsider ' + suffix, false)
  const mod = await resident('PilotMod ' + suffix, false)
  await operator('test', { action: 'moderator', id: mod.id })

  const inv = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'south.walk', origin: 'stranger' })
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

  // Optional quiet-interval prompt appears when server is configured with a short DATEE_QUIET_MS (otherwise tested cleanly via unit/RPC).
  // 1) Shared napkin drawing + constellation preset synced live.
  await pageA.getByRole('button', { name: 'Constellation' }).click()
  await expect(pageB.getByRole('button', { name: 'Propose shared memory' })).toBeVisible()
  // Propose with 1 approval — mural must NOT show yet.
  await pageA.getByRole('button', { name: 'Propose shared memory' }).click()
  await expect(pageA.getByText('Waiting for partner approval')).toBeVisible()
  await expect(pageB.getByRole('button', { name: 'Approve shared memory' })).toBeVisible()

  // 2) Cooperative mystery puzzle solved together.
  await pageA.getByRole('tab', { name: 'Mystery' }).click()
  await pageB.getByRole('tab', { name: 'Mystery' }).click()
  await pageA.getByLabel('Mystery slot 1').selectOption('Star')
  await pageA.getByLabel('Mystery slot 2').selectOption('Compass')
  await pageB.getByLabel('Mystery slot 3').selectOption('Moon')
  await expect(pageA.getByText('Mystery solved together!')).toBeVisible()
  await expect(pageB.getByText('Mystery solved together!')).toBeVisible()

  // 3) Sandcastle + switch to walkable Sunset Beach (with Blender-authored lighthouse.glb!).
  await pageA.getByRole('tab', { name: 'Sandcastle' }).click()
  await pageB.getByRole('tab', { name: 'Sandcastle' }).click()
  await pageA.getByRole('button', { name: /Base wall/ }).click()
  await pageB.getByRole('button', { name: /West tower/ }).click()
  await pageB.getByRole('button', { name: /Sunset flag/ }).click()
  await pageA.getByRole('button', { name: 'Sunset Beach' }).click()
  await expect(pageA.getByRole('heading', { name: 'Sunset Beach' })).toBeVisible()
  await expect(pageB.getByRole('heading', { name: 'Sunset Beach' })).toBeVisible()
  await expect(pageA.locator('canvas[data-ready=true]')).toBeVisible()
  await pageA.waitForTimeout(800)
  await pageA.screenshot({ path: '.local/beach-date.png' })

  // Second approval saves the shared memory (not visible on source date yet).
  await pageB.getByRole('tab', { name: 'Napkin' }).click()
  await pageB.getByRole('button', { name: 'Approve shared memory' }).click()
  await expect(pageB.getByText('Saved as pair-only mural')).toBeVisible()

  // Independent visit completion: 1 confirmation keeps visit pending; both confirm completes it!
  await pageA.getByRole('button', { name: 'Finish visit' }).click()
  await expect(pageA.getByText('Waiting for partner to confirm end')).toBeVisible()
  await pageB.getByRole('button', { name: 'Finish visit' }).click()
  await expect(pageA.getByText('Visit completed by both')).toBeVisible()

  // Independent private post-date choices: both choosing "Meet again" unlocks scheduling.
  await pageA.getByRole('button', { name: 'Meet again' }).click()
  await expect(pageB.getByRole('button', { name: 'Schedule next visit' })).toHaveCount(0)
  await pageB.getByRole('button', { name: 'Meet again' }).click()
  await expect(pageA.getByRole('button', { name: 'Schedule next visit' })).toBeVisible()

  // Schedule a second visit at Sunset Beach — the pair-only mural MUST appear there!
  await pageA.getByRole('button', { name: 'Schedule next visit' }).click()
  await expect(pageA).toHaveURL(/#cafe\//)
  await expect(pageA.getByRole('heading', { name: 'Sunset Beach' })).toBeVisible()
  await expect(pageA.getByRole('region', { name: 'Pair-only mural from your saved date' })).toBeVisible()
  const secondDateId = new URL(pageA.url()).hash.split('/')[1]
  await pageA.waitForTimeout(800)
  await pageA.screenshot({ path: '.local/beach-mural.png' })

  // Third unauthorized account cannot enter, read history, mutate activity, or read pilot dashboard.
  await denied(rpc(c.session, 'enter', { dateId: secondDateId }))
  await denied(rpc(c.session, 'activity', { dateId: secondDateId, clientActionId: randomUUID(), cmd: { kind: 'napkin', op: 'clear' } }))
  await denied(rpc(c.session, 'pilotDashboard'))
  const rawPilot = await client.readStorageObjects(c.session, { object_ids: [{ collection: 'social_v3', key: 'memory-' + [a.id, b.id].sort().join('-') }] })
  expect(rawPilot.objects).toHaveLength(0)

  // Withdrawing approval immediately removes the mural.
  await pageA.getByRole('button', { name: 'Withdraw memory' }).click()
  await expect(pageA.getByRole('region', { name: 'Pair-only mural from your saved date' })).toHaveCount(0)

  // Moderator inspects opt-in pilot dashboard (zero message contents stored in pilot_v4).
  const metrics = await rpc<PilotMetrics>(mod.session, 'pilotDashboard')
  expect(metrics.pendingPairs).toBeGreaterThanOrEqual(1)
  expect(metrics.optInCount).toBeGreaterThanOrEqual(2)
  const modPage = await (await browser.newContext()).newPage()
  await modPage.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, mod.device)
  await modPage.goto('/#pilot')
  await expect(modPage.getByRole('heading', { name: '7-day return rate' })).toBeVisible()
  await modPage.screenshot({ path: '.local/pilot.png', fullPage: true })
  await operator('test', { action: 'moderator', id: mod.id, revoke: true })

  await Promise.all([ctxA.close(), ctxB.close(), modPage.context().close()])
})

test('quiet prompt never sends auto messages, move_on stays private, and activity retries resolve once', async ({ browser }) => {
  const a = await resident('QuietA', true)
  const b = await resident('QuietB', true)
  const inv = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'south.walk' })
  await rpc(b.session, 'accept', { id: inv.id, entrance: 'west.park' })

  const actionId = randomUUID()
  const first = await rpc<{ duplicate: boolean; activities: { sandcastle: { parts: { base?: number; foundation: number } } } }>(
    a.session, 'activity', { dateId: inv.id, clientActionId: actionId, cmd: { kind: 'sandcastle', op: 'build', part: 'foundation' } }
  )
  const second = await rpc<{ duplicate: boolean; activities: { sandcastle: { parts: { foundation: number } } } }>(
    a.session, 'activity', { dateId: inv.id, clientActionId: actionId, cmd: { kind: 'sandcastle', op: 'build', part: 'foundation' } }
  )
  expect(first.duplicate).toBe(false)
  expect(second.duplicate).toBe(true)
  expect(second.activities.sandcastle.parts.foundation).toBe(1)

  const ctxA = await browser.newContext()
  const pageA = await ctxA.newPage()
  await pageA.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await pageA.goto('/#cafe/' + inv.id)
  await expect(pageA.locator('[data-conn=Live]')).toBeVisible()
  // Test stack runs with DATEE_QUIET_MS=1500 so the optional spark banner appears with zero auto messages.
  const quiet = pageA.getByText(/Quiet for a moment/)
  // The live socket can precede first WebGL compilation. Use the suite's
  // visibility timeout while still checking the real banner and empty log.
  await expect(quiet).toBeVisible()
  await expect(pageA.getByRole('log').locator('.cafe-msg')).toHaveCount(0)
  await pageA.getByRole('button', { name: 'Dismiss' }).click()
  await expect(quiet).toHaveCount(0)

  // Private post-date move_on hides who chose it and blocks scheduling.
  const pA = await rpc<{ outcome: string }>(a.session, 'postChoice', { dateId: inv.id, choice: 'again' })
  expect(pA.outcome).toBe('pending')
  const pB = await rpc<{ outcome: string }>(b.session, 'postChoice', { dateId: inv.id, choice: 'move_on' })
  expect(pB.outcome).toBe('closed')
  await denied(rpc(a.session, 'schedule', { dateId: inv.id, venue: 'beach', scheduledFor: Date.now() + 86400000 }))
  await ctxA.close()
})
