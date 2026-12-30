import test from 'node:test'
import assert from 'node:assert/strict'
import { angleDiff, createHeading, faceForward, stepAngle } from '../web/camera.ts'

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
  // Sequential D -> release -> W goes straight East (-PI/2)
  let h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 1, 0), -Math.PI / 2)

  // Rollover D -> D+W (before releasing D) -> W stays straight East (-PI/2) instead of snapping to -PI/4
  h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(1, 1, 0), -Math.PI / 2)
  assert.equal(h(0, 1, 0), -Math.PI / 2)

  // Quick D -> A reverses back to North (0) for plaza door approach compatibility
  h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 0, 0), -Math.PI / 2)
  assert.equal(h(-1, 0, 0), 0)
  assert.equal(h(0, 0, 0), 0)
  assert.equal(h(0, 1, 0), 0)

  // Dragging relative to current yaw keeps heading consistent (no snap to 0)
  h = createHeading()
  assert.equal(h(1, 0, 0), -Math.PI / 2)
  assert.equal(h(0, 0, 0), -Math.PI / 2)
  const nudged = -Math.PI / 2 - 0.05
  assert.equal(h(0, 0, nudged), nudged)
  assert.equal(h(0, 1, nudged), nudged)
})
