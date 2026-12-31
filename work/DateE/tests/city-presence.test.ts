import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  avatarKey, canSeeCityPlayer, CITY_BOUNDS, CITY_NEARBY_RADIUS, cityMultiplayerMode,
  isNearbyPlayer, sanitizeCityPose, wrapYaw
} from '../shared/city_presence.ts'

test('sanitizeCityPose clamps world bounds, wraps yaw, and strips untrusted fields', () => {
  const pose = sanitizeCityPose({
    x: 999,
    y: -5,
    z: -999,
    yaw: Math.PI * 3,
    walking: true,
    email: 'secret@example.com',
    avatar: { Outfit: 3, Hair: 999, injected: 'bad' }
  })
  assert.ok(pose)
  assert.equal(pose.x, CITY_BOUNDS.maxX)
  assert.equal(pose.y, CITY_BOUNDS.minY)
  assert.equal(pose.z, CITY_BOUNDS.minZ)
  assert.ok(pose.yaw >= -Math.PI && pose.yaw <= Math.PI)
  assert.equal(pose.walking, true)
  assert.equal(pose.avatar.Outfit, 3)
  assert.equal(pose.avatar.Hair, 0)
  assert.equal('email' in pose, false)
  assert.equal('injected' in pose.avatar, false)

  assert.equal(sanitizeCityPose({ x: NaN, z: 0, yaw: 0 }), null)
  assert.equal(sanitizeCityPose({ x: 0, z: Infinity, yaw: 0 }), null)
  assert.equal(sanitizeCityPose(null), null)
})

test('wrapYaw keeps angles normalized inside [-PI, PI]', () => {
  assert.ok(Math.abs(wrapYaw(0)) < 1e-6)
  assert.ok(wrapYaw(Math.PI * 2.5) > 0 && wrapYaw(Math.PI * 2.5) < Math.PI)
  assert.ok(wrapYaw(-Math.PI * 1.5) > 0 && wrapYaw(-Math.PI * 1.5) < Math.PI)
})

test('canSeeCityPlayer hides self, invisible, suspended, and mutually blocked accounts', () => {
  const alice = { userId: 'u1', blocked: [] as string[] }
  const bob = { userId: 'u2', hidden: false, suspended: false, blocked: [] as string[] }
  assert.equal(canSeeCityPlayer(alice, bob), true)
  assert.equal(canSeeCityPlayer({ userId: 'u2', blocked: [] }, bob), false)
  assert.equal(canSeeCityPlayer(alice, { ...bob, hidden: true }), false)
  assert.equal(canSeeCityPlayer(alice, { ...bob, suspended: true }), false)
  assert.equal(canSeeCityPlayer({ userId: 'u1', blocked: ['u2'] }, bob), false)
  assert.equal(canSeeCityPlayer(alice, { ...bob, blocked: ['u1'] }), false)
})

test('avatarKey changes when appearance changes', () => {
  const a = sanitizeCityPose({ x: 0, z: 0, yaw: 0, avatar: { Outfit: 1 } })!.avatar
  const b = sanitizeCityPose({ x: 0, z: 0, yaw: 0, avatar: { Outfit: 2 } })!.avatar
  assert.notEqual(avatarKey(a), avatarKey(b))
  assert.equal(avatarKey(a), avatarKey({ ...a }))
})

test('isNearbyPlayer checks exact proximity radius', () => {
  assert.equal(isNearbyPlayer({ x: 0, z: 0 }, { x: CITY_NEARBY_RADIUS, z: 0 }), true)
  assert.equal(isNearbyPlayer({ x: 0, z: 0 }, { x: CITY_NEARBY_RADIUS + 0.01, z: 0 }), false)
  assert.equal(isNearbyPlayer({ x: 10, z: 10 }, { x: 13, z: 14 }, 5), true)
  assert.equal(isNearbyPlayer({ x: 10, z: 10 }, { x: 13, z: 14.1 }, 5), false)
})

test('cityMultiplayerMode restricts shared city multiplayer to signed-in players', () => {
  assert.equal(cityMultiplayerMode(false, false), 'guest')
  assert.equal(cityMultiplayerMode(false, true), 'verify')
  assert.equal(cityMultiplayerMode(true, false), 'join')
  assert.equal(cityMultiplayerMode(true, true), 'join')
})
