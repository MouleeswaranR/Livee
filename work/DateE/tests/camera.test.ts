import test from 'node:test'
import assert from 'node:assert/strict'
import { angleDiff, createHeading, faceForward, stepAngle } from '../web/camera.ts'
import { getStaticWorld } from '../shared/streets.ts'
import { resolveWorldCamera } from '../shared/worldCollision.ts'

test('standing at any entrance lowers camera smoothly under overhead cover instead of hiding walls', () => {
  const w = getStaticWorld()
  // Right on the doorway threshold looking north into Bloom Café
  const threshold = resolveWorldCamera(w, { x: 2.0, z: -4.0 }, 0.14, 0, 4.4, 3.0)
  assert.ok(threshold.eyeY <= 2.48, `expected doorway eyeY under awning/lintel, got ${threshold.eyeY}`)
  assert.ok(!threshold.firstPerson && threshold.distance > 2.5)
  // Just inside the doorway looking north
  const justInside = resolveWorldCamera(w, { x: 2.0, z: -4.5 }, 0.14, 0, 4.4, 3.0)
  assert.ok(justInside.eyeY <= 2.48, `expected indoor doorway eyeY under lintel, got ${justInside.eyeY}`)
  // Outside in open air backing into the awning still pulls in cleanly before the overhang
  const outsideBack = resolveWorldCamera(w, { x: -0.35, z: 1.0 }, 0, Math.PI, 6.6, 3.9)
  assert.ok(outsideBack.distance < 3.2, `expected pull-in before awning, got ${outsideBack.distance}`)
  // Tight interior wall pull-in keeps an over-the-shoulder angle instead of a steep top-down dive
  const tightWall = resolveWorldCamera(w, { x: -0.7, z: -5.4 }, 0.14, 0, 4.4, 3.0)
  assert.ok(tightWall.eyeY - 0.14 < 2.25, `expected gentle eye height near wall, got ${tightWall.eyeY - 0.14}`)
})

test('global resolveWorldCamera keeps camera clear near walls, ceilings, and exterior plaza', () => {
  const w = getStaticWorld()
  const corner = resolveWorldCamera(w, { x: 6.4, z: -15.5 }, 0.14, Math.PI * 0.75, 4.4, 3.0)
  assert.ok(corner.eyeZ >= -17.3 && corner.eyeX <= 6.75 && corner.eyeY <= 4.05)
  const frontWall = resolveWorldCamera(w, { x: 0.0, z: -2.0 }, 0, Math.PI, 5.8, 3.3)
  assert.ok(frontWall.distance < 2.0)
  const doorway = resolveWorldCamera(w, { x: 2.0, z: -2.0 }, 0, Math.PI, 5.8, 3.3)
  assert.ok(doorway.distance > 2.0 && doorway.eyeY <= 4.05)
  const open = resolveWorldCamera(w, { x: 15, z: 4 }, 0, 0, 5.8, 3.3)
  assert.equal(open.distance, 5.8)
})

test('faceForward matches geometry.ts visitor facing (-Z at yaw 0)', () => {
  const north = faceForward(0)
  assert.ok(Math.abs(north.fx) < 1e-9 && Math.abs(north.fz + 1) < 1e-9)
  const east = faceForward(-Math.PI / 2)
  assert.ok(Math.abs(east.fx - 1) < 1e-9 && Math.abs(east.fz) < 1e-9)
  const south = faceForward(Math.PI)
  assert.ok(Math.abs(south.fx) < 1e-9 && Math.abs(south.fz - 1) < 1e-9)
  const west = faceForward(Math.PI / 2)
  assert.ok(Math.abs(west.fx + 1) < 1e-9 && Math.abs(west.fz) < 1e-9)
})

test('stepAngle wraps across PI and snaps when reduced motion is enabled', () => {
  const wrapped = angleDiff(-Math.PI + 0.1, Math.PI - 0.1)
  assert.ok(Math.abs(wrapped - 0.2) < 1e-9)
  assert.equal(stepAngle(0, Math.PI / 2, 0.016, 9, true), Math.PI / 2)
  const next = stepAngle(0, Math.PI / 2, 0.05, 9, false)
  assert.ok(next > 0 && next < Math.PI / 2)
})

test('createHeading keeps turned heading after D then W (sequential, rollover, and drag)', () => {
  let h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 1, 0), -Math.PI / 2)

  h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(1, 1, 0), -Math.PI / 2)
  assert.equal(h(0, 1, 0), -Math.PI / 2)

  h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 0, 0), -Math.PI / 2)
  assert.equal(h(-1, 0, 0), 0)
  assert.equal(h(0, 0, 0), 0)
  assert.equal(h(0, 1, 0), 0)

  h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 0, 0), -Math.PI / 2)
  const nudged = -Math.PI / 2 - 0.05
  assert.equal(h(0, 0, nudged), nudged)
  assert.equal(h(0, 1, nudged), nudged)
})
