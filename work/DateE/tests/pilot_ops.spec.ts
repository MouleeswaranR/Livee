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
  await client.rpc(session, 'garden_v1', { action: 'join', adult: true, code: await issue('test'), intent: 'Both' })
  const self = (await client.rpc(session, 'resident_v2', { action: 'self' })).payload as Account
  await client.rpc(session, 'resident_v2', {
    action: 'edit', revision: self.revision, profile: { ...self.profile, name: label, discover: true, online: true }
  })
  return { device, session, userId: session.user_id! }
}

const rpc = async <T = Record<string, unknown>>(s: Awaited<ReturnType<typeof client.authenticateDevice>>, payload: object) =>
  (await client.rpc(s, 'pilot14_v14', payload)).payload as T

test('pilot ops, invite revoke, Razorpay HMAC webhook, disputes/payouts/sponsored, privacy, real-world plans, check-in, photos & gifts', async ({ browser }) => {
  const a = await createAdult('RealA ' + randomUUID().slice(0, 4))
  const b = await createAdult('RealB ' + randomUUID().slice(0, 4))
  const c = await createAdult('OutC ' + randomUUID().slice(0, 4))
  const mod = await createAdult('Mod14 ' + randomUUID().slice(0, 4))
  await operator('test', { action: 'moderator', id: mod.userId })

  try {
    // 1. Admission cap & pause control (mod-only).
    expect(await rpc(c.session, { action: 'setAdmission', cap: 10, paused: true }).then(() => 200, e => e.status)).toBe(403)
    const paused = await rpc<{ paused: boolean }>(mod.session, { action: 'setAdmission', cap: 10000, paused: true })
    expect(paused.paused).toBe(true)
    const adm = await rpc<{ allowed: boolean }>(a.session, { action: 'admissionStatus' })
    expect(adm.allowed).toBe(false)
    await rpc(mod.session, { action: 'setAdmission', cap: 10000, paused: false })

    // 2. Push refusal + discreet delivery outbox.
    await rpc(a.session, { action: 'registerPush', endpoint: 'local-ep', permission: 'denied', discreet: true })
    const dlv = await rpc<{ delivery: { status: string; maskedTo: string; body: string } }>(a.session, {
      action: 'queueDelivery', channel: 'web_push', address: 'maya@example.test', kind: 'invite', discreet: true
    })
    expect(dlv.delivery.status).toBe('suppressed_denied')
    expect(dlv.delivery.maskedTo).toBe('m***@example.test')
    expect(dlv.delivery.body).toBe('You have a new update inside DateE.')

    // 3. Shareable invite preview + immediate revoke.
    const pv = await rpc<{ preview: { token: string } }>(a.session, { action: 'createInvitePreview', title: 'Sunset Tea', venueLabel: 'Bloom Café', expiresInHours: 24 })
    const seen = await rpc<{ preview: { title: string; senderNote: string } }>(c.session, { action: 'viewInvitePreview', token: pv.preview.token })
    expect(seen.preview.title).toBe('Sunset Tea')
    expect(seen.preview.senderNote).toBe('Contact hidden until accepted')
    await rpc(a.session, { action: 'revokeInvitePreview', token: pv.preview.token })
    expect(await rpc(c.session, { action: 'viewInvitePreview', token: pv.preview.token }).then(() => 200, e => e.status)).toBe(403)

    // 4. Razorpay-candidate webhook HMAC verification & replay dedupe.
    const evtId = 'rzp-evt-' + randomUUID().slice(0, 8)
    const rawBody = JSON.stringify({ eventId: evtId, orderRef: 'ord-14', amountInr: 249, status: 'captured' })
    expect(await rpc(a.session, { action: 'razorpayWebhook', rawBody, signature: '0'.repeat(64) }).then(() => 200, e => e.status)).toBe(403)
    const signed = await rpc<{ signature: string }>(a.session, { action: 'signTestWebhook', rawBody })
    const wh1 = await rpc<{ duplicate: boolean }>(a.session, { action: 'razorpayWebhook', rawBody, signature: signed.signature })
    const wh2 = await rpc<{ duplicate: boolean }>(a.session, { action: 'razorpayWebhook', rawBody, signature: signed.signature })
    expect(wh1.duplicate).toBe(false)
    expect(wh2.duplicate).toBe(true)

    // 5. Disputes, payouts, sponsored event (mod-gated) & privacy export.
    const dsp = await rpc<{ dispute: { id: string } }>(a.session, { action: 'openDispute', orderRef: 'ord-14', reason: 'Duplicate check' })
    expect(await rpc(c.session, { action: 'resolveDispute', disputeId: dsp.dispute.id, status: 'resolved', resolution: 'Nope' }).then(() => 200, e => e.status)).toBe(403)
    const resolved = await rpc<{ dispute: { status: string } }>(mod.session, { action: 'resolveDispute', disputeId: dsp.dispute.id, status: 'resolved', resolution: 'Verified local' })
    expect(resolved.dispute.status).toBe('resolved')

    const pay = await rpc<{ payout: { id: string } }>(a.session, { action: 'requestPayout', amountInr: 500, note: 'Creator test' })
    const payRev = await rpc<{ payout: { status: string } }>(mod.session, { action: 'reviewPayout', payoutId: pay.payout.id, status: 'settled' })
    expect(payRev.payout.status).toBe('settled')

    const sp = await rpc<{ event: { id: string; disclosure: string } }>(a.session, { action: 'createSponsoredEvent', title: 'Rooftop Acoustic', sponsorName: 'Local Café Co' })
    expect(sp.event.disclosure).toContain('Sponsored')
    await rpc(mod.session, { action: 'reviewSponsoredEvent', eventId: sp.event.id, decision: 'approve' })

    const prv = await rpc<{ request: { status: string; exportSummary?: string } }>(a.session, { action: 'submitPrivacyRequest', type: 'export', note: 'My data' })
    expect(prv.request.status).toBe('completed')
    expect(prv.request.exportSummary).toContain(a.userId)

    // 6. Real-world offline plan private until shared, trusted-contact check-in scoped, mutual photos, gift hides address!
    const createdPlan = await rpc<{ plan: { id: string } }>(a.session, {
      action: 'createPlan', partnerId: b.userId, title: 'Botanical Walk',
      broadLocation: 'South Chennai', windowLabel: 'Sat 4 PM', venueLabel: 'Harbor Botanical Garden', reservationNote: 'Bench near pond'
    })
    const planId = createdPlan.plan.id
    expect(await rpc(b.session, { action: 'readPlan', planId }).then(() => 200, e => e.status)).toBe(403)
    await rpc(a.session, { action: 'sharePlan', planId, share: true })
    expect((await rpc<{ plan: { venueLabel: string } }>(b.session, { action: 'readPlan', planId })).plan.venueLabel).toBe('Harbor Botanical Garden')
    expect(await rpc(c.session, { action: 'readPlan', planId }).then(() => 200, e => e.status)).toBe(403)

    const chkSet = await rpc<{ plan: { checkInToken: string } }>(a.session, { action: 'setTrustedCheckIn', planId, trustedContactLabel: 'Sister K', dueInHours: 3 })
    await rpc(a.session, { action: 'markCheckIn', planId, status: 'safe' })
    const chkView = await rpc<{ checkIn: Record<string, unknown> }>(c.session, { action: 'viewCheckInToken', token: chkSet.plan.checkInToken })
    expect(chkView.checkIn.status).toBe('safe')
    expect(chkView.checkIn).not.toHaveProperty('venueLabel')
    expect(chkView.checkIn).not.toHaveProperty('reservationNote')

    const ph = await rpc<{ photo: { id: string } }>(a.session, { action: 'addMutualPhoto', partnerId: b.userId, caption: 'Garden dusk', assetRef: 'stub-1' })
    expect(await rpc(b.session, { action: 'readMutualPhoto', photoId: ph.photo.id }).then(() => 200, e => e.status)).toBe(403)
    await rpc(b.session, { action: 'approveMutualPhoto', photoId: ph.photo.id })
    expect((await rpc<{ photo: { caption: string } }>(b.session, { action: 'readMutualPhoto', photoId: ph.photo.id })).photo.caption).toBe('Garden dusk')
    await rpc(a.session, { action: 'revokeMutualPhoto', photoId: ph.photo.id })
    expect(await rpc(b.session, { action: 'readMutualPhoto', photoId: ph.photo.id }).then(() => 200, e => e.status)).toBe(403)

    const gft = await rpc<{ gift: { id: string } }>(a.session, { action: 'createGiftVoucher', recipientId: b.userId, itemLabel: 'Coffee voucher', note: 'Cheers' })
    const claimed = await rpc<{ gift: Record<string, unknown> }>(b.session, { action: 'claimGiftVoucher', giftId: gft.gift.id, deliveryPref: 'Locker', privateAddress: '42 Secret Street' })
    expect(claimed.gift).not.toHaveProperty('recipientAddressPrivate')
    const senderSnap = await rpc<{ gifts: Record<string, unknown>[] }>(a.session, { action: 'snapshot' })
    const senderGift = senderSnap.gifts.find(g => g.id === gft.gift.id)!
    expect(senderGift).not.toHaveProperty('recipientAddressPrivate')
    expect(senderGift).not.toHaveProperty('recipientDeliveryPref')

    // Raw storage stays inaccessible to outsider.
    for (const col of ['pilot14_v14', 'invites14_v14', 'realworld14_v14']) {
      expect((await client.listStorageObjects(c.session, col, undefined, 20)).objects?.length || 0).toBe(0)
    }

    // 7. Browser UI check + desktop & mobile screenshots.
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await page.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
    await page.goto('/#pilot-ops')
    await expect(page.getByRole('heading', { name: /Real-world plans, links/ })).toBeVisible()
    await expect(page.getByText('Botanical Walk')).toBeVisible()
    await page.screenshot({ path: '.local/pilot-ops.png', fullPage: true })
    await page.getByRole('tab', { name: 'Payments & privacy' }).click()
    await expect(page.getByText(/HMAC-SHA256 webhook/)).toBeVisible()

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    await mobile.addInitScript(d => { localStorage.setItem('datee-device-17350', d); localStorage.setItem('datee-pilot-17350', 'yes') }, a.device)
    await mobile.goto('/#pilot-ops')
    await expect(mobile.getByText('Botanical Walk')).toBeVisible()
    await mobile.screenshot({ path: '.local/pilot-ops-mobile.png', fullPage: true })
    await page.close(); await mobile.close()
  } finally {
    await operator('test', { action: 'moderator', id: mod.userId, revoke: true })
  }
})
