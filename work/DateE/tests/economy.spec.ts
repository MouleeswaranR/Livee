import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client } from '@heroiclabs/nakama-js'
import { issue } from '../infra/pass.mjs'
import { operator } from '../infra/operator.mjs'
import type { Account } from '../shared/resident'

const client = new Client('datee-local', '127.0.0.1', '17350', false)

async function createAdult(label: string) {
  const device = randomUUID()
  const session = await client.authenticateDevice(device, true)
  const pass = await issue('test')
  await client.rpc(session, 'garden_v1', { action: 'join', adult: true, code: pass, intent: 'Both' })
  const self = (await client.rpc(session, 'resident_v2', { action: 'self' })).payload as Account
  await client.rpc(session, 'resident_v2', {
    action: 'edit',
    revision: self.revision,
    profile: { ...self.profile, name: label, discover: true, online: true }
  })
  return { device, session, userId: session.user_id! }
}

const rpc = async <T = Record<string, unknown>>(s: Awaited<ReturnType<typeof client.authenticateDevice>>, payload: object) =>
  (await client.rpc(s, 'economy_v12', payload)).payload as T

test('virtual credits, creator moderation/commission, shops, partnerships, India-price catalog, ticket hold/recovery, and outsider isolation', async ({ browser }) => {
  const a = await createAdult('Maya ' + randomUUID().slice(0, 4))
  const b = await createAdult('Jules ' + randomUUID().slice(0, 4))
  const c = await createAdult('Outsider ' + randomUUID().slice(0, 4))
  const mod = await createAdult('Mod ' + randomUUID().slice(0, 4))
  await operator('test', { action: 'moderator', id: mod.userId })

  try {
    // 1. Earn allowance + work shift, verify idempotency & spending limit & concurrent double-spend protection.
    const allow1 = await rpc<{ balance: number; duplicate: boolean }>(a.session, { action: 'allowance', clientActionId: 'allow-once' })
    const allow2 = await rpc<{ balance: number; duplicate: boolean }>(a.session, { action: 'allowance', clientActionId: 'allow-once' })
    expect(allow1.balance).toBe(120)
    expect(allow2.duplicate).toBe(true)
    expect(allow2.balance).toBe(120)

    await rpc(a.session, { action: 'setLimit', dailyLimitCredits: 100, dailyLimitInr: 500 })
    // Simultaneous double-spend attempt of 80 each from 120 balance -> exactly ONE succeeds!
    const race = await Promise.all([
      rpc(a.session, { action: 'walletTx', kind: 'spend', credits: 80, clientActionId: 'race-1' }).then(() => 'ok', () => 'fail'),
      rpc(a.session, { action: 'walletTx', kind: 'spend', credits: 80, clientActionId: 'race-2' }).then(() => 'ok', () => 'fail')
    ])
    expect(race.filter(x => x === 'ok')).toHaveLength(1)
    await rpc(a.session, { action: 'setLimit', dailyLimitCredits: 2000, dailyLimitInr: 5000 })
    await rpc(a.session, { action: 'earn', credits: 200, clientActionId: 'earn-a1' })
    await rpc(b.session, { action: 'earn', credits: 200, clientActionId: 'earn-b1' })

    // 2. Creator submission stays hidden until moderator approves; purchase credits 80% commission!
    const title = 'Starlight Lamp ' + randomUUID().slice(0, 4)
    const sub = await rpc<{ listing: { id: string; status: string } }>(a.session, {
      action: 'submitListing',
      title,
      description: 'Cozy hand-crafted lamp',
      category: 'furniture',
      priceCredits: 50,
      rightsConfirmed: true,
      rightsNote: 'Original local design'
    })
    expect(sub.listing.status).toBe('pending')
    const beforeB = await rpc<{ listings: { id: string }[] }>(b.session, { action: 'snapshot' })
    expect(beforeB.listings.some(l => l.id === sub.listing.id)).toBe(false)
    // Non-moderator denied review
    const deniedReview = await rpc(c.session, { action: 'reviewListing', listingId: sub.listing.id, decision: 'approve' }).then(() => 200, e => e.status)
    expect(deniedReview).toBe(403)
    await rpc(mod.session, { action: 'reviewListing', listingId: sub.listing.id, decision: 'approve', reason: 'Rights checked' })

    const beforeCreator = (await rpc<{ wallet: { balance: number } }>(a.session, { action: 'snapshot' })).wallet.balance
    const buy1 = await rpc<{ duplicate: boolean; sale: { creatorCredits: number; cityFeeCredits: number } }>(b.session, {
      action: 'buyListing', listingId: sub.listing.id, clientActionId: 'buy-lamp-1'
    })
    const buy2 = await rpc<{ duplicate: boolean }>(b.session, {
      action: 'buyListing', listingId: sub.listing.id, clientActionId: 'buy-lamp-1'
    })
    expect(buy1.duplicate).toBe(false)
    expect(buy1.sale.creatorCredits).toBe(40)
    expect(buy1.sale.cityFeeCredits).toBe(10)
    expect(buy2.duplicate).toBe(true)
    const afterCreator = (await rpc<{ wallet: { balance: number } }>(a.session, { action: 'snapshot' })).wallet.balance
    expect(afterCreator).toBe(beforeCreator + 40)

    // 3. Resident shop, partnership share split, service booking, and property upgrade.
    const shop = await rpc<{ shop: { id: string } }>(a.session, { action: 'openShop', name: 'Sunset Studio', summary: 'Prints & rooms', upgradeStorefront: false })
    await rpc(a.session, { action: 'setPartnership', shopId: shop.shop.id, shares: { [a.userId]: 60, [b.userId]: 40 } })
    const svc = await rpc<{ shop: { services: { id: string }[] } }>(a.session, { action: 'addService', shopId: shop.shop.id, title: 'Portrait session', priceCredits: 50 })
    await rpc(a.session, { action: 'addPropertyUpgrade', shopId: shop.shop.id, title: 'Display awning', costCredits: 25 })
    const bBeforeSvc = (await rpc<{ wallet: { balance: number } }>(b.session, { action: 'snapshot' })).wallet.balance
    await rpc(c.session, { action: 'earn', credits: 100, clientActionId: 'earn-c1' })
    await rpc(c.session, { action: 'bookService', shopId: shop.shop.id, serviceId: svc.shop.services[0].id, clientActionId: 'bk-1' })
    const bAfterSvc = (await rpc<{ wallet: { balance: number } }>(b.session, { action: 'snapshot' })).wallet.balance
    expect(bAfterSvc).toBe(bBeforeSvc + 20)

    // 4. India-price simulated checkout (succeed, cancel, fail, duplicate callback, refund replay) + ticket hold/decline/accept!
    const cancelRes = await rpc<{ order: { status: string } }>(a.session, { action: 'checkout', skuId: 'premium_date', outcome: 'cancel', providerEventId: 'evt-c-' + randomUUID().slice(0, 6) })
    const failRes = await rpc<{ order: { status: string } }>(a.session, { action: 'checkout', skuId: 'premium_date', outcome: 'fail', providerEventId: 'evt-f-' + randomUUID().slice(0, 6) })
    expect(cancelRes.order.status).toBe('cancelled')
    expect(failRes.order.status).toBe('failed')

    const dupEvt = 'evt-pass-' + randomUUID().slice(0, 8)
    const cp1 = await rpc<{ duplicate: boolean; order: { id: string; status: string; amountInr: number; ticketIds: string[] } }>(a.session, { action: 'checkout', skuId: 'city_pass', outcome: 'succeed', providerEventId: dupEvt })
    const cp2 = await rpc<{ duplicate: boolean }>(a.session, { action: 'webhookCallback', skuId: 'city_pass', outcome: 'succeed', providerEventId: dupEvt })
    expect(cp1.order.amountInr).toBe(249)
    expect(cp1.order.ticketIds).toHaveLength(2)
    expect(cp2.duplicate).toBe(true)

    // Ticket hold -> decline returns ticket to buyer A!
    const inv1 = await rpc<{ invite: { id: string }; ticket: { id: string; status: string } }>(a.session, { action: 'sendPremiumInvite', to: b.userId, venueId: 'underwater_dinner' })
    expect(inv1.ticket.status).toBe('held')
    const dec = await rpc<{ ticketReturned: boolean; invite: { status: string } }>(b.session, { action: 'respondPremiumInvite', inviteId: inv1.invite.id, decision: 'decline' })
    expect(dec.invite.status).toBe('declined')
    expect(dec.ticketReturned).toBe(true)

    // Refund standalone ₹99 order & verify duplicate refund stays idempotent.
    const lone = await rpc<{ order: { id: string } }>(a.session, { action: 'checkout', skuId: 'premium_date', outcome: 'succeed', providerEventId: 'evt-lone-' + randomUUID().slice(0, 6) })
    const ref1 = await rpc<{ duplicate: boolean; order: { status: string } }>(a.session, { action: 'refundOrder', orderId: lone.order.id })
    const ref2 = await rpc<{ duplicate: boolean }>(a.session, { action: 'refundOrder', orderId: lone.order.id })
    expect(ref1.order.status).toBe('refunded')
    expect(ref2.duplicate).toBe(true)

    // Accept fresh premium invite with recovered City Pass ticket -> admits both!
    const inv2 = await rpc<{ invite: { id: string } }>(a.session, { action: 'sendPremiumInvite', to: b.userId, venueId: 'mountain_train' })
    const acc = await rpc<{ invite: { status: string; sessionId: string | null } }>(b.session, { action: 'respondPremiumInvite', inviteId: inv2.invite.id, decision: 'accept' })
    expect(acc.invite.status).toBe('accepted')
    expect(acc.invite.sessionId).toBeTruthy()

    // 5. Outsider denied private economy reads and raw storage!
    const deniedRead = await rpc(c.session, { action: 'readPrivate', userId: a.userId }).then(() => 200, e => e.status)
    expect(deniedRead).toBe(403)
    const raw = await client.readStorageObjects(c.session, { object_ids: [{ collection: 'economy_v12', key: a.userId }] })
    expect(raw.objects).toHaveLength(0)

    // 6. Browser UI walkthrough & screenshots (desktop + mobile)
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await page.addInitScript(d => localStorage.setItem('datee-device-17350', d), a.device)
    await page.addInitScript(() => localStorage.setItem('datee-pilot-17350', 'yes'))
    await page.goto('/#economy')
    await expect(page.getByRole('heading', { name: /Economy, shops/ })).toBeVisible()
    await expect(page.getByText('City Pass Active')).toBeVisible()
    await page.screenshot({ path: '.local/economy.png', fullPage: true })
    await page.getByRole('tab', { name: 'India-price catalog' }).click()
    await expect(page.getByText('₹249/mo')).toBeVisible()
    await page.getByRole('tab', { name: 'Premium dates' }).click()
    await expect(page.getByText('mountain train', { exact: true })).toBeVisible()

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    await mobile.addInitScript(d => localStorage.setItem('datee-device-17350', d), a.device)
    await mobile.addInitScript(() => localStorage.setItem('datee-pilot-17350', 'yes'))
    await mobile.goto('/#economy')
    await expect(mobile.getByRole('heading', { name: /Economy, shops/ })).toBeVisible()
    await expect(mobile.getByText('City Pass Active')).toBeVisible()
    await mobile.screenshot({ path: '.local/economy-mobile.png', fullPage: true })
    await page.close(); await mobile.close()
  } finally {
    await operator('test', { action: 'moderator', id: mod.userId, revoke: true })
  }
})
