import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canJoinPrivateRoom,
  getPremiumPlace,
  hasPremiumPlaceAccess,
  hydratePlacePasses,
  isValidRazorpayTestKey,
  moveInPremiumPlace,
  placeElevationAt,
  PREMIUM_PLACES,
  razorpayOrderPayload,
  razorpaySignatureMessage,
  skuGrantsPlaces,
  unlockedPlaceIds,
  type PlacePassDoc,
  type PlaceRoomDoc
} from '../shared/premiumPlaces.ts'
import { getCatalogSku } from '../shared/economy.ts'
import * as pilotOps from '../shared/pilot_ops.ts'

test('real-world priced couple recommendations are removed from pilot_ops', () => {
  assert.equal('localRecommendations' in pilotOps, false)
})

test('shared destination SKUs grant exact places and Razorpay live keys are refused', () => {
  assert.equal(getCatalogSku('place_santorini')?.priceInr, 99)
  assert.equal(getCatalogSku('place_aurora')?.priceInr, 149)
  assert.equal(getCatalogSku('place_kyoto')?.priceInr, 99)
  assert.equal(getCatalogSku('places_bundle')?.priceInr, 199)
  assert.deepEqual(skuGrantsPlaces('place_santorini'), ['santorini_terrace'])
  assert.deepEqual(skuGrantsPlaces('place_aurora'), ['aurora_igloos'])
  assert.deepEqual(skuGrantsPlaces('place_kyoto'), ['kyoto_pavilion'])
  assert.deepEqual(skuGrantsPlaces('places_bundle'), ['santorini_terrace', 'aurora_igloos', 'kyoto_pavilion'])

  assert.equal(isValidRazorpayTestKey('rzp_test_ABC123xyz'), true)
  assert.equal(isValidRazorpayTestKey('rzp_live_ABC123xyz'), false)
  assert.equal(isValidRazorpayTestKey(''), false)
  assert.equal(isValidRazorpayTestKey('pk_test_123456'), false)
  assert.deepEqual(razorpayOrderPayload(99, 'rcpt-1'), { amount: 9900, currency: 'INR', receipt: 'rcpt-1' })
  assert.equal(razorpaySignatureMessage('order_1', 'pay_2'), 'order_1|pay_2')
})

test('shared destination entitlements respect active passes, bundle, city_pass, expiry, and refunds', () => {
  const now = 1800000000000
  const sanPass: PlacePassDoc = {
    id: 'p1', userId: 'u1', skuId: 'place_santorini', placeIds: ['santorini_terrace'],
    orderId: 'o1', status: 'active', startedAt: now - 1000, expiresAt: now + 5000
  }
  assert.equal(hasPremiumPlaceAccess('santorini_terrace', [sanPass], [], now), true)
  assert.equal(hasPremiumPlaceAccess('aurora_igloos', [sanPass], [], now), false)
  assert.deepEqual(unlockedPlaceIds([sanPass], [], now), ['santorini_terrace'])

  // Refund revokes immediately
  const refunded: PlacePassDoc = { ...sanPass, status: 'refunded' }
  assert.equal(hasPremiumPlaceAccess('santorini_terrace', [refunded], [], now), false)

  // Expiry revokes immediately
  const exp = hydratePlacePasses([sanPass], now + 5000)
  assert.equal(exp.changed, true)
  assert.equal(exp.passes[0].status, 'expired')
  assert.equal(hasPremiumPlaceAccess('santorini_terrace', exp.passes, [], now + 5000), false)

  // Active city_pass unlocks all 3 shared destinations
  const sub = [{ skuId: 'city_pass', status: 'active', expiresAt: now + 5000 }]
  assert.deepEqual(unlockedPlaceIds([], sub, now), ['santorini_terrace', 'aurora_igloos', 'kyoto_pavilion'])
})

test('all 3 shared destinations have clear spawns, elevation curves, and collision guards', () => {
  for (const place of PREMIUM_PLACES) {
    assert.ok(getPremiumPlace(place.id))
    // Spawn sits inside bounds and never overlaps water/wall
    const moved = moveInPremiumPlace(place, place.spawn.x, place.spawn.z, 0, -0.5)
    assert.ok(moved.z < place.spawn.z, `${place.id} spawn should walk forward cleanly`)
    // Placed outside the free Sunbeam City district footprint [-166..278, -166..166]
    const outsideFree = place.mapPoint.x < -170 || place.mapPoint.x > 282 || place.mapPoint.z < -170 || place.mapPoint.z > 170
    assert.equal(outsideFree, true, `${place.id} pin should sit cleanly outside free districts`)
  }
  // Santorini stair ramp climbs 0 -> 0.6
  assert.equal(placeElevationAt('santorini_terrace', 0, 5.0), 0)
  assert.ok(Math.abs(placeElevationAt('santorini_terrace', 0, 1.75) - 0.3) < 0.01)
  assert.equal(placeElevationAt('santorini_terrace', 0, -2.0), 0.6)
  // Santorini infinity pool blocks player
  const san = getPremiumPlace('santorini_terrace')!
  const hitPool = moveInPremiumPlace(san, 0, -5.8, 0, -1.5)
  assert.ok(hitPool.z > -6.2, 'player cannot walk inside infinity pool')
  // Kyoto arched bridge rises cleanly over pond and blocks walking off into water
  assert.ok(Math.abs(placeElevationAt('kyoto_pavilion', 0, 1.9) - 1.45) < 0.02)
  assert.equal(placeElevationAt('kyoto_pavilion', 0, -7.0), 0.55)
  const kyo = getPremiumPlace('kyoto_pavilion')!
  const cross = moveInPremiumPlace(kyo, 0, 2.5, 0, -1.0)
  assert.equal(cross.z, 1.5, 'bridge center is completely walkable')
  const blockedPond = moveInPremiumPlace(kyo, -6.0, 6.2, 0, -1.5)
  assert.ok(blockedPond.z > 5.7, 'player cannot walk straight into koi pond')
  // Walk-in interior doorways are open (Santorini chapel & café arch, Lapland hearth lodge)
  const sanEnterChapel = moveInPremiumPlace(san, -5.8, -3.8, -2.5, 0)
  assert.ok(sanEnterChapel.x < -7.5, 'Santorini chapel arched doorway is walkable inside')
  const sanEnterCafe = moveInPremiumPlace(san, 6.5, 4.2, 2.5, 0)
  assert.ok(sanEnterCafe.x > 8.2, 'Santorini sunset café arch is walkable inside')
  const aur = getPremiumPlace('aurora_igloos')!
  const aurEnterLodge = moveInPremiumPlace(aur, 0, -8.5, 0, -2.5)
  assert.ok(aurEnterLodge.z < -10.0, 'Lapland Kelo lodge front doorway is walkable inside')
})

test('private 2/4-player room policy enforces invites, capacity, blocks, host pass, and closure', () => {
  const noBlock = () => false
  const date2: PlaceRoomDoc = {
    id: 'rm-1', placeId: 'santorini_terrace', hostId: 'host', matchId: 'm1',
    partySize: 2, inviteCode: 'secret123', invitedIds: ['partner'], memberIds: ['host'],
    closed: false, createdAt: 1000
  }
  assert.deepEqual(canJoinPrivateRoom(date2, 'host', false, true, noBlock), { ok: true })
  assert.deepEqual(canJoinPrivateRoom(date2, 'partner', false, true, noBlock), { ok: true })
  // Outsider without invite blocked even if host has active pass
  assert.equal(canJoinPrivateRoom(date2, 'outsider', false, true, noBlock).ok, false)
  // Valid invite code works when seat available
  assert.deepEqual(canJoinPrivateRoom(date2, 'codeguest', true, true, noBlock), { ok: true })
  // 3rd person rejected from 2-player room
  const fullDate2 = { ...date2, memberIds: ['host', 'partner'] }
  assert.equal(canJoinPrivateRoom(fullDate2, 'third', true, true, noBlock).ok, false)
  // Double date allows 4, rejects 5th
  const dd4: PlaceRoomDoc = { ...date2, partySize: 4, memberIds: ['host', 'g1', 'g2'] }
  assert.deepEqual(canJoinPrivateRoom(dd4, 'g3', true, true, noBlock), { ok: true })
  assert.equal(canJoinPrivateRoom({ ...dd4, memberIds: ['host', 'g1', 'g2', 'g3'] }, 'g4', true, true, noBlock).ok, false)
  // Blocked guest rejected, closed room rejected, refunded host pass rejected
  assert.equal(canJoinPrivateRoom(dd4, 'blocked_u', true, true, (a, b) => a === 'g1' && b === 'blocked_u').ok, false)
  assert.equal(canJoinPrivateRoom({ ...dd4, closed: true }, 'host', false, true, noBlock).ok, false)
  assert.equal(canJoinPrivateRoom(dd4, 'g1', true, false, noBlock).ok, false)
})
