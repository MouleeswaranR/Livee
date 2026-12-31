import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CAFE_BACK_Z, CAFE_BAR, CAFE_FRONT_Z, CAFE_GROUND_SETUPS, CAFE_GROUND_Y,
  CAFE_MAX_X, CAFE_MIN_X, CAFE_STAIR, CAFE_UPPER_SETUPS, CAFE_UPPER_Y,
  cafeFloorAt, cafeStairHeight, clampCafeUpperStep
} from '../shared/cafeLayout.ts'

test('Bloom Café exposes mixed 2/4-seaters, under-stair 4-seater, dense loft, and accurate stair elevation', () => {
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
  assert.equal(cafeFloorAt(under.x, under.z, CAFE_GROUND_Y), CAFE_GROUND_Y)

  for (const s of [...CAFE_GROUND_SETUPS, ...CAFE_UPPER_SETUPS]) {
    assert.ok(s.x > CAFE_MIN_X + 0.6 && s.x < CAFE_MAX_X - 0.6, `${s.id} X out of bounds`)
    assert.ok(s.z < CAFE_FRONT_Z - 0.6 && s.z > CAFE_BACK_Z + 0.6, `${s.id} Z out of bounds`)
  }

  assert.equal(cafeFloorAt(-0.7, -6.0, 0), CAFE_GROUND_Y)
  assert.equal(cafeFloorAt(-0.7, -12.8, 0), CAFE_GROUND_Y)
  assert.equal(cafeFloorAt(-0.7, -11.0, 4.38), CAFE_UPPER_Y)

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

test('Staircase underside, handrails, walls, and ALL ground/upper props block walkthrough', () => {
  // 1. Entering the low staircase from the WEST side (ground floor) is solidly blocked!
  const sideUnder = clampCafeUpperStep(5.0, -10.5, 5.8, -10.5, CAFE_GROUND_Y)
  assert.equal(sideUnder.x, 5.0)
  // 2. Walking SOUTH from under the high north stairs into the low underside is solidly blocked!
  const rearUnder = clampCafeUpperStep(6.2, -12.1, 6.2, -11.2, CAFE_GROUND_Y)
  assert.equal(rearUnder.z, -12.1)
  // 3. Climbing cleanly UP from the south foot raises player smoothly from 0.14 m -> 4.38 m!
  let x = 6.3, z = -8.0, y = CAFE_GROUND_Y
  for (let i = 0; i < 24; i++) {
    const nextZ = z - 0.30
    const stepped = clampCafeUpperStep(x, z, x, nextZ, y)
    assert.ok(stepped.z < z, `Stair climb stalled at step ${i} z=${z} y=${y}`)
    x = stepped.x; z = stepped.z
    y = cafeFloorAt(x, z, y)!
  }
  assert.equal(y, CAFE_UPPER_Y)
  // 4. Side handrails stay solid while climbing mid-stair
  const railHit = clampCafeUpperStep(6.3, -11.0, 5.2, -11.0, 2.2)
  assert.equal(railHit.x, 6.3)
  // 5. Upstairs balustrade blocks stepping sideways into the stairwell void; landing allows stepping onto stairs
  const blocked = clampCafeUpperStep(4.8, -10.0, 5.8, -10.0, CAFE_UPPER_Y)
  assert.equal(blocked.x, 4.8)
  const ontoStair = clampCafeUpperStep(6.3, -15.0, 6.3, -14.2, CAFE_UPPER_Y)
  assert.equal(ontoStair.z, -14.2)

  // 6. Ground-floor café props block entry (bar, sofa, tables including under-stair G6)
  assert.equal(clampCafeUpperStep(CAFE_BAR.x, -14.9, CAFE_BAR.x, -15.6, CAFE_GROUND_Y).z, -14.9)
  assert.equal(clampCafeUpperStep(4.7, -13.8, 5.5, -13.8, CAFE_GROUND_Y).x, 4.7) // G6 under-stair 4-seater
  assert.equal(clampCafeUpperStep(-1.2, -14.5, -1.2, -15.2, CAFE_GROUND_Y).z, -14.5) // sofa nook coffee table
  // 7. Front doorway stays open while flanking walls and rear/side walls stay solid
  assert.equal(clampCafeUpperStep(2.0, -3.5, 2.0, -4.5, CAFE_GROUND_Y).z, -4.5)
  assert.equal(clampCafeUpperStep(0.2, -3.5, 0.2, -4.2, CAFE_GROUND_Y).z, -3.5)
  assert.equal(clampCafeUpperStep(-2.5, -8.0, -3.1, -8.0, CAFE_GROUND_Y).x, -2.5)
  assert.equal(clampCafeUpperStep(2.0, -17.1, 2.0, -17.7, CAFE_GROUND_Y).z, -17.1)
  // 8. Top-floor furniture blocks entry (U1..U7 tables, sofas, bookcase)
  assert.equal(clampCafeUpperStep(0.3, -6.2, -0.4, -6.2, CAFE_UPPER_Y).x, 0.3) // U1 4-seater
  assert.equal(clampCafeUpperStep(0.9, -16.9, 0.9, -17.4, CAFE_UPPER_Y).z, -16.9) // rear bookcase
})
