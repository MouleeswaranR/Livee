import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildDiscreetPush,
  canAdmitSignup,
  canViewMutualPhoto,
  canViewRealWorldPlan,
  estimatePilotCapacity,
  formatOfflineShareText,
  maskContact,
  sanitizeCheckInView,
  sanitizeGiftVoucher,
  sanitizeInvitePreview
} from '../shared/pilot_ops.ts'

test('admission cap, pause gate, contact masking, and discreet push payload', () => {
  assert.equal(canAdmitSignup(10, 50, false).allowed, true)
  assert.equal(canAdmitSignup(50, 50, false).allowed, false)
  assert.equal(canAdmitSignup(1, 50, true).allowed, false)

  assert.equal(maskContact('resident@example.test'), 'r***@example.test')
  assert.equal(maskContact('+919876543210'), '+9****10')

  assert.equal(buildDiscreetPush('invite', true).body, 'You have a new update inside DateE.')
  assert.equal(buildDiscreetPush('invite', false).body.includes('invitation'), true)
})

test('invite preview strips contact info and blocks revoked or expired tokens', () => {
  const base = {
    token: 'inv14-1',
    ownerId: 'u1',
    title: 'Tea date',
    venueLabel: 'Bloom Café',
    allowGuestPreview: true,
    hideSenderContact: true,
    revoked: false,
    createdAt: 1000,
    expiresAt: 5000
  }
  const ok = sanitizeInvitePreview(base, 2000)
  assert.ok(ok)
  assert.equal('ownerId' in ok, false)
  assert.equal(ok.senderNote, 'Contact hidden until accepted')
  assert.equal(sanitizeInvitePreview({ ...base, revoked: true }, 2000), null)
  assert.equal(sanitizeInvitePreview(base, 6000), null)
})

test('real-world plan, trusted check-in, mutual photo, and gift voucher preserve privacy', () => {
  const plan = {
    id: 'p1', ownerId: 'a', partnerId: 'b', title: 'Garden walk', broadLocation: 'South Chennai',
    windowLabel: 'Sun 5 PM', venueLabel: 'Harbor Botanical Garden', reservationNote: 'Gate 2',
    sharedWithPartner: false, trustedContactLabel: 'Friend R', checkInToken: 'chk-1',
    checkInDueAt: 9000, checkInStatus: 'scheduled' as const, safeAt: null, createdAt: 1000, updatedAt: 1000
  }
  assert.equal(canViewRealWorldPlan(plan, 'a'), true)
  assert.equal(canViewRealWorldPlan(plan, 'b'), false)
  assert.equal(canViewRealWorldPlan({ ...plan, sharedWithPartner: true }, 'b'), true)
  assert.equal(canViewRealWorldPlan({ ...plan, sharedWithPartner: true }, 'outsider'), false)

  const chk = sanitizeCheckInView(plan)
  assert.deepEqual(Object.keys(chk).sort(), ['checkInDueAt', 'safeAt', 'status', 'trustedContactLabel'])
  const share = formatOfflineShareText(plan)
  assert.equal(share.includes('Friend R'), false)

  const photo = { id: 'ph1', ownerId: 'a', partnerId: 'b', caption: 'Pier', assetRef: 'stub', approvals: ['a'], revoked: false, createdAt: 1000 }
  assert.equal(canViewMutualPhoto(photo, 'a'), true)
  assert.equal(canViewMutualPhoto(photo, 'b'), false)
  assert.equal(canViewMutualPhoto({ ...photo, approvals: ['a', 'b'] }, 'b'), true)
  assert.equal(canViewMutualPhoto({ ...photo, approvals: ['a', 'b'], revoked: true }, 'b'), false)

  const gift = {
    id: 'g1', senderId: 'a', recipientId: 'b', itemLabel: 'Book voucher', note: 'Enjoy!',
    status: 'claimed' as const, recipientDeliveryPref: 'Locker', recipientAddressPrivate: '12 Secret Lane',
    createdAt: 1000, claimedAt: 2000
  }
  const forSender = sanitizeGiftVoucher(gift, 'a')
  const forRecipient = sanitizeGiftVoucher(gift, 'b')
  assert.equal('recipientAddressPrivate' in forSender, false)
  assert.equal('recipientDeliveryPref' in forSender, false)
  assert.equal('recipientAddressPrivate' in forRecipient, false)
  assert.equal(forRecipient.recipientDeliveryPref, 'Locker')
})

test('pilot capacity estimator tracks 2 participants per room at 5-10 Hz', () => {
  assert.deepEqual(estimatePilotCapacity(10, 5), { rooms: 10, participants: 20, updatesPerSec: 100, withinInitialTarget: true })
  assert.equal(estimatePilotCapacity(30, 10).withinInitialTarget, false)
})
