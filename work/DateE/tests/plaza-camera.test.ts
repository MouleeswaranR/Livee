import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { followDistance, plazaTrunks } from '../web/plazaCamera.ts'
import { getStaticWorld } from '../shared/streets.ts'
import { resolveWorldCamera } from '../shared/worldCollision.ts'

test('global resolveWorldCamera sweeps behind trees and walls and restores distance smoothly', () => {
  const world = getStaticWorld()
  const tree = { x: -8.8, z: 4 }
  const point = { x: -8.55, z: 1.5 }
  const blocked = resolveWorldCamera(world, point, 0, 0, 5.8, 3.3, { trees: [tree] }).distance
  assert.ok(blocked > 0.5 && blocked < 2.2, `expected tree pull-in in (0.5, 2.2), got ${blocked}`)
  assert.equal(followDistance(5.8, blocked, 0.016, false), blocked)
  const open = resolveWorldCamera(world, { x: 2, z: 4 }, 0, 0, 5.8, 3.3, { trees: [tree] }).distance
  assert.equal(open, 5.8)
  const restoring = followDistance(blocked, open, 0.016, false)
  assert.ok(restoring > blocked && restoring < open)
  assert.equal(followDistance(blocked, open, 0.016, true), open)
  assert.ok(resolveWorldCamera(world, { x: 0, z: -1 }, 0, Math.PI, 5.8, 3.3).distance < 3.2)
})

test('tree bases follow the actual Blender transforms and the seeded plaza offset', () => {
  const root = new Group()
  const bark = new MeshStandardMaterial()
  bark.name = 'DE_bark_oak'
  for (const x of [-9, 10]) {
    const trunk = new Mesh(new BoxGeometry(0.4, 4, 0.4), bark)
    trunk.position.set(x, 2, 4)
    root.add(trunk)
  }
  root.add(new Mesh(new BoxGeometry(5, 1, 4)))
  assert.deepEqual(plazaTrunks(root, 0.5), [{ x: -8.5, z: 4 }, { x: 10.5, z: 4 }])
})
