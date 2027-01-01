import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CAFE_BACK_Z, CAFE_BAR, CAFE_FRONT_Z, CAFE_GROUND_PROPS, CAFE_GROUND_SETUPS,
  CAFE_GROUND_Y, CAFE_INNER, CAFE_MAX_X, CAFE_MIN_X, CAFE_STAIR,
  CAFE_UPPER_PROPS, CAFE_UPPER_SETUPS, CAFE_UPPER_Y, cafeStairHeight,
} from '../shared/cafeLayout.ts'
import { getStaticWorld } from '../shared/streets.ts'
import { resolveSurfaceY, resolveWorldMove } from '../shared/worldCollision.ts'

test('Bloom Café manifest exposes mixed 2/4-seaters, under-stair 4-seater, dense loft, and accurate stair elevation via global solver', () => {
  const world = getStaticWorld()
  assert.ok(CAFE_GROUND_SETUPS.length >= 6)
  assert.ok(CAFE_UPPER_SETUPS.length >= 7)
  assert.equal(new Set([...CAFE_GROUND_SETUPS, ...CAFE_UPPER_SETUPS].map(s => s.id)).size,
    CAFE_GROUND_SETUPS.length + CAFE_UPPER_SETUPS.length)

  assert.ok(CAFE_GROUND_SETUPS.some(s => s.seats === 2) && CAFE_GROUND_SETUPS.some(s => s.seats === 4))
  assert.ok(CAFE_UPPER_SETUPS.some(s => s.seats === 2) && CAFE_UPPER_SETUPS.some(s => s.seats === 4))

  const under = CAFE_GROUND_SETUPS.find(s => s.underStair)
  assert.ok(under && under.seats === 4 && under.floor === 0)
  assert.ok(under.x >= CAFE_STAIR.minX && under.x <= CAFE_STAIR.maxX)
  assert.ok(cafeStairHeight(under.z) >= 3.2, 'Under-stair table must have >=3.2 m overhead clearance')
  assert.equal(resolveSurfaceY(world, under.x, under.z, CAFE_GROUND_Y), CAFE_GROUND_Y)

  for (const s of [...CAFE_GROUND_SETUPS, ...CAFE_UPPER_SETUPS]) {
    assert.ok(s.x > CAFE_MIN_X + 0.6 && s.x < CAFE_MAX_X - 0.6, `${s.id} X out of bounds`)
    assert.ok(s.z < CAFE_FRONT_Z - 0.6 && s.z > CAFE_BACK_Z + 0.6, `${s.id} Z out of bounds`)
  }

  assert.equal(resolveSurfaceY(world, -0.7, -6.0, 0), CAFE_GROUND_Y)
  assert.equal(resolveSurfaceY(world, -0.7, -12.8, 0), CAFE_GROUND_Y)
  assert.equal(resolveSurfaceY(world, -0.7, -11.0, 4.38), CAFE_UPPER_Y)

  const midZ = (CAFE_STAIR.startZ + CAFE_STAIR.endZ) / 2
  const midY = cafeStairHeight(midZ)
  assert.ok(midY > CAFE_GROUND_Y + 1.5 && midY < CAFE_UPPER_Y - 1.5)
  assert.equal(cafeStairHeight(CAFE_STAIR.startZ), CAFE_GROUND_Y)
  assert.equal(cafeStairHeight(CAFE_STAIR.endZ), CAFE_UPPER_Y)
  for (let i = 0; i < 18; i++) {
    const treadCenterZ = CAFE_STAIR.startZ - ((i + 0.5) / 18) * (CAFE_STAIR.startZ - CAFE_STAIR.endZ)
    const treadTop = CAFE_GROUND_Y + ((i + 1) / 18) * (CAFE_UPPER_Y - CAFE_GROUND_Y)
    assert.ok(Math.abs(cafeStairHeight(treadCenterZ) - treadTop) < 1e-6)
  }
})

test('Global resolveWorldMove enforces staircase underside, handrails, walls, and ALL ground/upper props', () => {
  const world = getStaticWorld()
  const move = (px: number, pz: number, nx: number, nz: number, y: number) =>
    resolveWorldMove(world, px, pz, nx - px, nz - pz, { y })

  const sideUnder = move(5.0, -10.5, 5.8, -10.5, CAFE_GROUND_Y)
  assert.ok(sideUnder.x <= CAFE_STAIR.minX - 0.24 && sideUnder.x >= 5.0)
  const rearUnder = move(6.2, -12.1, 6.2, -11.2, CAFE_GROUND_Y)
  assert.ok(rearUnder.z <= CAFE_STAIR.lowUnderMinZ && rearUnder.z >= -12.1)

  let x = 6.3, z = -8.0, y = CAFE_GROUND_Y
  for (let i = 0; i < 24; i++) {
    const stepped = move(x, z, x, z - 0.30, y)
    assert.ok(stepped.z < z, `Stair climb stalled at step ${i} z=${z} y=${y}`)
    x = stepped.x; z = stepped.z
    y = resolveSurfaceY(world, x, z, y)
  }
  assert.equal(y, CAFE_UPPER_Y)

  const railHit = move(6.3, -11.0, 5.2, -11.0, 2.2)
  assert.ok(railHit.x >= CAFE_STAIR.minX + 0.16)
  const blocked = move(4.8, -10.0, 5.8, -10.0, CAFE_UPPER_Y)
  assert.ok(blocked.x <= CAFE_STAIR.railX - 0.24)
  const ontoStair = move(6.3, -15.0, 6.3, -14.2, CAFE_UPPER_Y)
  assert.ok(Math.abs(ontoStair.z - -14.2) < 1e-6)

  assert.ok(move(CAFE_BAR.x, -14.9, CAFE_BAR.x, -15.6, CAFE_GROUND_Y).z >= -15.10)
  assert.ok(move(4.7, -13.8, 5.5, -13.8, CAFE_GROUND_Y).x <= 4.92)
  assert.ok(move(-1.2, -14.5, -1.2, -15.2, CAFE_GROUND_Y).z >= -14.78)
  assert.ok(move(3.1, -8.3, 3.1, -9.6, CAFE_GROUND_Y).z >= -8.82)
  assert.ok(move(3.1, -10.9, 3.1, -9.6, CAFE_GROUND_Y).z <= -10.38)
  assert.ok(move(2.0, -9.6, 3.1, -9.6, CAFE_GROUND_Y).x <= 2.13)
  assert.ok(move(4.2, -9.6, 3.1, -9.6, CAFE_GROUND_Y).x >= 4.07)
  assert.ok(move(3.1, -8.2, 3.1, -11.0, CAFE_GROUND_Y).z >= -8.82, 'must not tunnel across G4')

  for (const gx of [4.25, 4.65, 5.15]) {
    const pass = move(gx, -8.0, gx, -11.5, CAFE_GROUND_Y)
    assert.ok(Math.abs(pass.x - gx) < 1e-6 && Math.abs(pass.z - -11.5) < 1e-6, `Gap at x=${gx} must stay open`)
  }
  assert.ok(move(5.6, -0.8, 5.6, -2.6, 0).z >= -1.28)
  assert.ok(move(3.75, -1.5, 3.75, -2.3, 0).z >= -1.85)
  assert.ok(Math.abs(move(2.0, -3.5, 2.0, -4.5, CAFE_GROUND_Y).z - -4.5) < 1e-6)
  assert.ok(move(0.2, -3.5, 0.2, -4.2, CAFE_GROUND_Y).z >= -3.72)
  assert.ok(move(-2.2, -8.0, -3.1, -8.0, CAFE_GROUND_Y).x >= CAFE_INNER.westX + 0.37)
  assert.ok(move(6.2, -16.0, 7.0, -16.0, CAFE_GROUND_Y).x <= CAFE_INNER.eastX - 0.37)
  assert.ok(move(2.0, -16.8, 2.0, -17.7, CAFE_GROUND_Y).z >= CAFE_INNER.northZ + 0.37)
  assert.ok(move(0.3, -6.2, -0.4, -6.2, CAFE_UPPER_Y).x >= -0.02)
  assert.ok(move(0.9, -16.5, 0.9, -17.2, CAFE_UPPER_Y).z >= -16.82)
})

test('No café prop merges into any wall or into any other prop on either floor', () => {
  for (const [label, boxes] of [['ground', CAFE_GROUND_PROPS], ['upper', CAFE_UPPER_PROPS]] as const) {
    for (let i = 0; i < boxes.length; i++) {
      const [x, z, w, d] = boxes[i]
      assert.ok(x - w / 2 >= CAFE_INNER.westX, `${label}[${i}] merges into west wall`)
      assert.ok(x + w / 2 <= CAFE_INNER.eastX, `${label}[${i}] merges into east wall`)
      assert.ok(z - d / 2 >= CAFE_INNER.northZ, `${label}[${i}] merges into north wall`)
      assert.ok(z + d / 2 <= CAFE_INNER.southZ, `${label}[${i}] merges into south wall`)
      for (let j = i + 1; j < boxes.length; j++) {
        const [x2, z2, w2, d2] = boxes[j]
        const ox = Math.min(x + w / 2, x2 + w2 / 2) - Math.max(x - w / 2, x2 - w2 / 2)
        const oz = Math.min(z + d / 2, z2 + d2 / 2) - Math.max(z - d / 2, z2 - d2 / 2)
        assert.ok(!(ox > 0.001 && oz > 0.001), `${label}[${i}] overlaps ${label}[${j}] by (${ox.toFixed(2)}, ${oz.toFixed(2)})`)
      }
    }
  }
})
