import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { build, preview, type PreviewServer } from 'vite'
import { resolve } from 'node:path'
import { Client, type Session } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const rpc = async <T = unknown>(who: Session, action: string, fields: object = {}, route = 'cafe_v3') =>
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

let server: PreviewServer
const baseUrl = 'http://127.0.0.1:5177'

test.beforeAll(async () => {
  // Build in test mode so the bundled service worker and client talk strictly to isolated port 17350.
  const outDir = resolve('.local/pwa-dist')
  await build({ mode: 'test', build: { outDir, emptyOutDir: true }, logLevel: 'error' })
  server = await preview({
    mode: 'test',
    build: { outDir },
    preview: { host: '127.0.0.1', port: 5177, strictPort: true },
    logLevel: 'error'
  })
})
test.afterAll(async () => {
  await server?.close()
})

test('built PWA manifest, versioned service worker, cache privacy, offline guest shell, upgrade cleanup, and reconnect', async ({ browser }) => {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()

  // Seed an obsolete shell cache ONCE before initial SW activation so activate must purge it.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    void caches.open('datee-shell-old000').then(c => c.put(new Request('/old.txt'), new Response('stale')))
  })
  await page.goto(baseUrl + '/')
  // Mark the initial window so we verify first-time SW claim does NOT force-reload the tab.
  await page.evaluate(() => { (window as unknown as { __stay?: boolean }).__stay = true })
  // Wait synchronously for the SW to finish precaching, purging old caches, and claiming this tab.
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, { timeout: 15000 })
  expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration('/'))?.active)).toBe(true)
  expect(await page.evaluate(() => (window as unknown as { __stay?: boolean }).__stay)).toBe(true)

  // Verify manifest & icons load with 200 and valid PWA fields.
  const manifestRes = await page.evaluate(async () => {
    const r = await fetch('/manifest.webmanifest')
    return { status: r.status, body: await r.json() }
  })
  expect(manifestRes.status).toBe(200)
  expect(manifestRes.body.display).toBe('standalone')
  expect(manifestRes.body.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
  for (const icon of manifestRes.body.icons) {
    const status = await page.evaluate(async (u: string) => (await fetch(u)).status, icon.src)
    expect(status).toBe(200)
  }

  // Fresh landing must NOT show the install prompt before a meaningful action.
  await expect(page.getByRole('region', { name: 'Install DateE' })).toHaveCount(0)

  // The apartment editor is a member route. Save a draft to trigger the install card.
  const a = await makeAdult('PwaA ' + randomUUID().slice(0, 4))
  await page.evaluate(d => {
    localStorage.removeItem('datee-session-17350')
    localStorage.setItem('datee-device-17350', d)
    localStorage.setItem('datee-pilot-17350', 'yes')
  }, a.device)
  // Start a new document so the first-visit session cannot mask the pilot fixture.
  await page.goto('about:blank')
  await page.goto(baseUrl + '/#apartment')
  await page.getByRole('combobox', { name: 'Style', exact: true }).selectOption({ label: 'Sage' })
  await expect(page.getByRole('region', { name: 'Install DateE' })).toBeVisible()
  await page.locator('canvas[data-ready=true]').waitFor({ timeout: 15000 }).catch(() => {})
  await page.screenshot({ path: '.local/pwa-install.png' })

  // Schedule a visit with a second adult and verify reminder privacy.
  const b = await makeAdult('PwaB ' + randomUUID().slice(0, 4))
  const inv1 = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'south.walk' })
  await rpc(b.session, 'accept', { id: inv1.id, entrance: 'west.park' })
  await rpc(a.session, 'send', { dateId: inv1.id, text: 'SecretNotCached123', clientMsgId: randomUUID() })
  await rpc(a.session, 'postChoice', { dateId: inv1.id, choice: 'again' })
  await rpc(b.session, 'postChoice', { dateId: inv1.id, choice: 'again' })
  const sched = await rpc<{ date: { id: string } }>(a.session, 'schedule', { dateId: inv1.id, venue: 'beach', scheduledFor: 1800086400000 })

  await page.goto(baseUrl + '/#matches')
  await expect(page.getByRole('status', { name: 'In-app visit reminder' })).toBeVisible()
  // Default reminder preview is discreet (hides venue and private chat).
  await expect(page.getByRole('status', { name: 'In-app visit reminder' })).not.toContainText('Sunset Beach')
  await expect(page.getByRole('status', { name: 'In-app visit reminder' })).not.toContainText('SecretNotCached123')

  // Check reminder settings under #settings and switch discreet off.
  await page.goto(baseUrl + '/#settings')
  await page.getByLabel('Hide details in reminders').uncheck()
  await page.goto(baseUrl + '/#matches')
  await expect(page.getByRole('status', { name: 'In-app visit reminder' })).toContainText('Sunset Beach')

  // Inspect Cache Storage: approved shell exists, ZERO private endpoints or message content!
  const cacheAudit = await page.evaluate(async () => {
    const names = await caches.keys()
    const entries: string[] = []
    for (const name of names) {
      const c = await caches.open(name)
      const reqs = await c.keys()
      for (const r of reqs) entries.push(r.url)
    }
    return { names, entries }
  })
  expect(cacheAudit.names.some(n => n.startsWith('datee-shell-'))).toBe(true)
  expect(cacheAudit.names).not.toContain('datee-shell-old000')
  expect(cacheAudit.entries.some(u => u.includes('/v2/') || u.includes('17350') || u.includes('/ws') || u.includes('SecretNotCached123') || u.includes('chat') || u.includes('profile') || u.includes('family') || u.includes('photo'))).toBe(false)

  // Go OFFLINE: cached guest shell still opens and preserves apartment draft with clear offline banner!
  await page.goto(baseUrl + '/#date')
  await ctx.setOffline(true)
  await page.reload()
  await expect(page.getByText(/You’re offline/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Plan a dream date' })).toBeVisible()
  await expect(page.getByText('Reconnect to send private invitations.')).toBeVisible()
  await expect(page.getByLabel('Your invitation ID')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Make a private Secret Garden invitation' })).toHaveCount(0)
  await page.screenshot({ path: '.local/pwa-offline.png' })
  await page.goto(baseUrl + '/#apartment')
  await expect(page.getByRole('combobox', { name: 'Style', exact: true })).toHaveValue('1')

  // Reconnect ONLINE: returns cleanly to the scheduled visit without losing the guest draft!
  await ctx.setOffline(false)
  await page.goto(baseUrl + '/#cafe/' + sched.date.id)
  await expect(page.locator('[data-conn=Live]')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sunset Beach' })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('datee.room.v1') || '{}').Style)).toBe(1)

  // Mobile screenshot with install card & reminder context.
  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const mPage = await mCtx.newPage()
  await mPage.addInitScript(d => {
    localStorage.setItem('datee-device-17350', d)
    localStorage.setItem('datee-pilot-17350', 'yes')
    localStorage.setItem('datee.milestone.v1', 'yes')
  }, a.device)
  await mPage.goto(baseUrl + '/#matches')
  await expect(mPage.getByRole('status', { name: 'In-app visit reminder' })).toBeVisible()
  await mPage.screenshot({ path: '.local/pwa-mobile.png', fullPage: true })
  await mCtx.close()
  await ctx.close()
})

test('mid-date socket disconnect shows Offline and Reconnect restores live sync without reload', async ({ browser }) => {
  const a = await makeAdult('DropA ' + randomUUID().slice(0, 4))
  const b = await makeAdult('DropB ' + randomUUID().slice(0, 4))
  const inv = await rpc<{ id: string }>(a.session, 'invite', { target: b.id, entrance: 'south.walk' })
  await rpc(b.session, 'accept', { id: inv.id, entrance: 'west.park' })

  const ctxA = await browser.newContext()
  const pageA = await ctxA.newPage()
  await pageA.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
  await pageA.goto(baseUrl + '/#cafe/' + inv.id)
  await expect(pageA.locator('[data-conn=Live]')).toBeVisible()
  // Draft message in the input box must survive disconnect + reconnect!
  await pageA.getByLabel('Private message').fill('Unsent draft stays')
  await ctxA.setOffline(true)
  // Partner sends a message while A is disconnected.
  await rpc(b.session, 'send', { dateId: inv.id, text: 'While you were away', clientMsgId: randomUUID() })
  await expect(pageA.getByRole('button', { name: 'Reconnect' })).toBeVisible()
  const seat = pageA.getByRole('button', { name: 'Sit seat 1' })
  await expect(seat).toBeDisabled()
  await expect(seat).toHaveAttribute('aria-pressed', 'false')
  await ctxA.setOffline(false)
  await pageA.getByRole('button', { name: 'Reconnect' }).click()
  await expect(pageA.locator('[data-conn=Live]')).toBeVisible()
  await expect(seat).toBeEnabled()
  await expect(pageA.getByRole('log').getByText('While you were away')).toBeVisible()
  await expect(pageA.getByLabel('Private message')).toHaveValue('Unsent draft stays')
  await ctxA.close()
})
