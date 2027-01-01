import { test } from 'node:test'
import assert from 'node:assert/strict'
import { districts, floorAt, getStaticWorld } from '../shared/streets.ts'
import { doorLeafToBlock, findWorldOverlaps, isWorldClear, resolveSurfaceY, resolveWorldCamera, resolveWorldMove } from '../shared/worldCollision.ts'
import { CAFE_GROUND_Y, CAFE_INNER, CAFE_UPPER_Y } from '../shared/cafeLayout.ts'
import { getWorldDoors, localToWorldXZ } from '../shared/worldManifest.ts'

test('unified resolveWorldMove applies one algorithm across districts, café floors, stairs, and props', () => {
  const w = getStaticWorld()

  // Outdoor Residential building blocking
  const resStop = resolveWorldMove(w, districts[1][1] - 26, districts[1][2], 0, -10, { y: 0 })
  assert.ok(resStop.z > districts[1][2] - 12 + 7)

  // Bloom Café ground floor: G4 blocks from south, open visible gap at x=4.65 passes cleanly!
  const g4Stop = resolveWorldMove(w, 3.1, -7.8, 0, -2.0, { y: CAFE_GROUND_Y })
  assert.ok(g4Stop.z >= -8.80, `expected G4 south stop >= -8.80, got ${g4Stop.z}`)
  const gapPass = resolveWorldMove(w, 4.65, -7.8, 0, -3.7, { y: CAFE_GROUND_Y })
  assert.ok(gapPass.z <= -11.4, `expected open gap pass <= -11.4, got ${gapPass.z}`)

  // West wainscoting rail clearance enforced identically through the unified resolver
  const westStop = resolveWorldMove(w, -2.0, -7.6, -2.0, 0, { y: CAFE_GROUND_Y })
  assert.ok(westStop.x >= CAFE_INNER.westX + 0.37, `expected west clearance >= ${CAFE_INNER.westX + 0.37}, got ${westStop.x}`)

  // Stair underside blocked on ground level, climbable from south foot, mezzanine void blocked above!
  const underStair = resolveWorldMove(w, 5.0, -10.5, 0.9, 0, { y: CAFE_GROUND_Y })
  assert.ok(underStair.x <= 5.29, `expected underside stop <= 5.29, got ${underStair.x}`)
  const climbFoot = resolveWorldMove(w, 6.3, -7.7, 0, -1.2, { y: CAFE_GROUND_Y })
  assert.ok(climbFoot.z <= -8.8, `expected stair foot entry <= -8.8, got ${climbFoot.z}`)
  const upperVoid = resolveWorldMove(w, 4.7, -10.0, 1.2, 0, { y: CAFE_UPPER_Y })
  assert.ok(upperVoid.x <= 5.10, `expected upper mezzanine void stop <= 5.10, got ${upperVoid.x}`)
})

test('all previously hardcoded district elevations and water hazards work through global data-driven solvers', () => {
  const w = getStaticWorld()

  // Elevation parity across every district with non-zero terrain/decks/bridges/stairs
  assert.equal(floorAt('d01_central', -0.7, -6.0, 0), CAFE_GROUND_Y)
  assert.equal(floorAt('d01_central', -0.7, -10.0, 4.38), CAFE_UPPER_Y)
  assert.equal(floorAt('d02_residential', 0, 8), 0.14)
  assert.equal(floorAt('d04_nature', 0, 18), 1)
  assert.equal(floorAt('d05_coastal', -12, 30), 1.65)
  assert.equal(floorAt('d05_coastal', 0, -10), 0.5)
  assert.equal(floorAt('d08_creative', 0, 14), 1.2)
  assert.equal(floorAt('d09_romantic', 0, -14), 1.5)
  assert.equal(floorAt('d09_romantic', 12, -12), 1.0)
  assert.equal(floorAt('d09_romantic', 0, 30), 0.9)
  assert.ok(Math.abs(floorAt('d11_community', 0, 18) - 1.71) < 1e-6)
  assert.equal(floorAt('d12_fantasy', 0, 0), 3.8)
  assert.equal(resolveSurfaceY(w, districts[11][1] + 40, districts[11][2], 0), 0)

  // Water hazards stop walking off land while bridges & open south causeway remain walkable!
  const [, d4x, d4z] = districts[3]
  assert.ok(resolveWorldMove(w, d4x, d4z + 24, 0, -8).z >= d4z + 22) // Nature pond rim blocks entry
  assert.ok(resolveWorldMove(w, d4x - 15, d4z + 18, 12, 0).x > d4x - 5) // Nature bridge crosses cleanly

  const [, d5x, d5z] = districts[4]
  assert.ok(resolveWorldMove(w, d5x + 10, d5z + 15, 0, 6).z <= d5z + 17.5) // Coastal ocean blocks walking off beach
  assert.ok(resolveWorldMove(w, d5x - 12, d5z + 10, 0, 12).z > d5z + 20) // Coastal pier stays walkable

  const [, d9x, d9z] = districts[8]
  assert.ok(resolveWorldMove(w, d9x, d9z + 52, 0, -5).z <= d9z + 49) // Romantic south causeway entry works
  assert.ok(resolveWorldMove(w, d9x + 25, d9z + 52, 0, -6).z >= d9z + 49) // Romantic lagoon edge blocks outside causeway
})

test('global overlap validator confirms zero stair-wall, prop-wall, or prop-prop merges across all registered buildings', () => {
  const overlaps = findWorldOverlaps(getStaticWorld(), { buildingsOnly: true })
  assert.deepEqual(overlaps, [], `Found overlapping building volumes: ${JSON.stringify(overlaps)}`)
})

test('overlapping wall, jamb, stale-y stair, and district prop spots always depenetrate and stay mobile', () => {
  const w = getStaticWorld()

  // Previously frozen positions (wall+prop overlap, IEEE-754 wall kiss, doorway jamb, stale-y stair foot)
  const trappedSpots = [
    { x: -2.46, z: -5.0, y: 0.14 },
    { x: -2.4699999999999998, z: -7.5, y: 0.14 },
    { x: 1.0, z: -4.0, y: 0 },
    { x: 6.3, z: -8.5, y: 0.14 },
  ]
  for (const s of trappedSpots) {
    const moved = resolveWorldMove(w, s.x, s.z, 0.25, 0.25, { y: s.y })
    assert.ok(Math.hypot(moved.x - s.x, moved.z - s.z) > 0.005, `stuck at ${JSON.stringify(s)}`)
    assert.equal(isWorldClear(w, moved.x, moved.z, { y: resolveSurfaceY(w, moved.x, moved.z, s.y) }), true,
      `escape spot from ${JSON.stringify(s)} must be clear: ${JSON.stringify(moved)}`)
  }

  // Strict validator still rejects overlapped points (no poisoning safe-spot recovery bookmarks)
  assert.equal(isWorldClear(w, -2.46, -5.0, { y: 0.14 }), false)
  assert.equal(isWorldClear(w, 1.0, -4.0, { y: 0 }), false)
  assert.equal(isWorldClear(w, 2.0, -4.5, { y: 0.14 }), true)

  // Stale-y stair foot lets player step back south immediately
  const stepBack = resolveWorldMove(w, 6.3, -8.5, 0, 0.7, { y: 0.14 })
  assert.ok(stepBack.z > -8.0, `expected stair foot exit south > -8.0, got ${stepBack.z}`)

  // Dense grid across the entire building footprint: zero positions freeze movement in all 4 directions
  for (let x = -2.8; x <= 6.8; x += 0.5) {
    for (let z = -17.5; z <= -3.5; z += 0.5) {
      const dirs = [[0.2, 0], [-0.2, 0], [0, -0.2], [0, 0.2]] as const
      let maxStep = 0
      for (const [dx, dz] of dirs) {
        const m = resolveWorldMove(w, x, z, dx, dz, { y: 0.14 })
        maxStep = Math.max(maxStep, Math.hypot(m.x - x, m.z - z))
      }
      assert.ok(maxStep > 0.005, `permanently frozen grid point (${x.toFixed(2)}, ${z.toFixed(2)})`)
    }
  }

  // Exterior overlap across another district also escapes cleanly
  const [, d3x, d3z] = districts[2]
  const d3Esc = resolveWorldMove(w, d3x - 5, d3z - 14, 0, 0.3, { y: 0 })
  assert.ok(isWorldClear(w, d3Esc.x, d3Esc.z, { y: 0 }), 'must escape overlapping district block')

  // Tight doorway/console gap slides flush instead of snagging far away
  const flush = resolveWorldMove(w, 0.20, -16.65, 0.2, 0, { y: 0.14 })
  assert.ok(flush.x > 0.24, `expected flush slide closer to Console edge (~0.26), got ${flush.x}`)
})

test('unified resolveWorldCamera pulls in before walls, shifts laterally off blank walls, and clamps ceilings', () => {
  const w = getStaticWorld()

  const nearWest = resolveWorldCamera(w, { x: -2.2, z: -8.0 }, CAFE_GROUND_Y, 0, 4.4, 3.0)
  assert.ok(nearWest.eyeX > -2.15, `expected camera shifted east off west wall, got eyeX=${nearWest.eyeX}`)
  assert.ok(nearWest.eyeY <= 4.05, `expected ground ceiling clamp <= 4.05, got eyeY=${nearWest.eyeY}`)

  const nearBack = resolveWorldCamera(w, { x: 2.0, z: -16.8 }, CAFE_GROUND_Y, Math.PI, 4.4, 3.0)
  assert.ok(nearBack.distance < 0.72, `expected pull-in near back wall, got ${nearBack.distance}`)
  assert.equal(nearBack.firstPerson, true)

  const upperCam = resolveWorldCamera(w, { x: 2.0, z: -10.0 }, CAFE_UPPER_Y, 0, 4.2, 3.1)
  assert.ok(upperCam.eyeY > 6.5 && upperCam.eyeY <= 7.5, `expected upper eyeY in (6.5, 7.5], got ${upperCam.eyeY}`)
})

test('rotated shop doors block when closed/swinging and allow walkthrough into spacious 2-story Rose Bakery & Folio & Tea', () => {
  const w = getStaticWorld()
  const doors = getWorldDoors()
  assert.equal(doors.length, 4)

  // Solid closed & swinging door OBBs must physically STOP the player from walking through!
  const bStart = localToWorldXZ(0, 5.2, -14.5, -16.0, -0.22)
  const bTarget = localToWorldXZ(0, 2.7, -14.5, -16.0, -0.22)
  const bClosedDoors = doors.map(d => doorLeafToBlock({ ...d, angle: 0 }))
  const bClosedStop = resolveWorldMove(w, bStart.x, bStart.z, bTarget.x - bStart.x, bTarget.z - bStart.z, { y: 0, extraBlocks: bClosedDoors })
  const bClosedLocal = bClosedStop.z - bStart.z
  assert.ok(Math.hypot(bClosedStop.x - bTarget.x, bClosedStop.z - bTarget.z) > 0.9, `Closed door must block player (moved dz=${bClosedLocal.toFixed(2)})`)

  const bHalfDoors = doors.map(d => doorLeafToBlock({ ...d, angle: 0.25 }))
  const bHalfStop = resolveWorldMove(w, bStart.x, bStart.z, bTarget.x - bStart.x, bTarget.z - bStart.z, { y: 0, extraBlocks: bHalfDoors })
  assert.ok(Math.hypot(bHalfStop.x - bTarget.x, bHalfStop.z - bTarget.z) > 0.7, 'Partly-open swinging door leaf must block player')

  // Fully open door clears doorway cleanly!
  const bOpenDoors = doors.map(d => doorLeafToBlock({ ...d, angle: 1.68 }))
  const bWalk = resolveWorldMove(w, bStart.x, bStart.z, bTarget.x - bStart.x, bTarget.z - bStart.z, { y: 0, extraBlocks: bOpenDoors })
  assert.ok(Math.hypot(bWalk.x - bTarget.x, bWalk.z - bTarget.z) < 0.08, `Rose Bakery open doorway blocked: got ${JSON.stringify(bWalk)}, want ${JSON.stringify(bTarget)}`)
  assert.equal(floorAt('d01_central', bWalk.x, bWalk.z, 0), 0.225)

  // Rose Bakery solid front window wall rejects entry
  const bWallStart = localToWorldXZ(-3.28, 5.2, -14.5, -16.0, -0.22)
  const bWallEnd = localToWorldXZ(-3.28, 2.8, -14.5, -16.0, -0.22)
  const bWallStop = resolveWorldMove(w, bWallStart.x, bWallStart.z, bWallEnd.x - bWallStart.x, bWallEnd.z - bWallStart.z, { y: 0 })
  assert.ok(Math.hypot(bWallStop.x - bWallEnd.x, bWallStop.z - bWallEnd.z) > 1.2, 'Rose Bakery window wall must block player')

  // Spacious Rose Bakery interior: grand patisserie counter blocks clipping, east staircase climbs to mezzanine (4.18)!
  const bCtrEnd = localToWorldXZ(-1.45, -0.2, -14.5, -16.0, -0.22)
  const bCtrStart = localToWorldXZ(-1.45, 2.0, -14.5, -16.0, -0.22)
  const bCtrStop = resolveWorldMove(w, bCtrStart.x, bCtrStart.z, bCtrEnd.x - bCtrStart.x, bCtrEnd.z - bCtrStart.z, { y: 0.225 })
  assert.ok(Math.hypot(bCtrStop.x - bCtrEnd.x, bCtrStop.z - bCtrEnd.z) > 0.7, 'Rose Bakery grand counter must stop player')
  const bStairTop = localToWorldXZ(4.10, -3.75, -14.5, -16.0, -0.22)
  assert.equal(floorAt('d01_central', bStairTop.x, bStairTop.z, 4.18), 4.18)
  const bUpperSpot = localToWorldXZ(-0.5, 0.5, -14.5, -16.0, -0.22)
  assert.equal(floorAt('d01_central', bUpperSpot.x, bUpperSpot.z, 4.18), 4.18)

  // Folio & Tea: closed door blocks, open door clears, spacious interior + book island + west staircase to mezzanine (4.18)!
  const fStart = localToWorldXZ(0, 5.0, 16.5, -15.0, 0.18)
  const fTarget = localToWorldXZ(0, 2.4, 16.5, -15.0, 0.18)
  const fClosedStop = resolveWorldMove(w, fStart.x, fStart.z, fTarget.x - fStart.x, fTarget.z - fStart.z, { y: 0, extraBlocks: bClosedDoors })
  assert.ok(Math.hypot(fClosedStop.x - fTarget.x, fClosedStop.z - fTarget.z) > 0.9, 'Folio & Tea closed door must block player')
  const fWalk = resolveWorldMove(w, fStart.x, fStart.z, fTarget.x - fStart.x, fTarget.z - fStart.z, { y: 0, extraBlocks: bOpenDoors })
  assert.ok(Math.hypot(fWalk.x - fTarget.x, fWalk.z - fTarget.z) < 0.08, `Folio & Tea open doorway blocked: got ${JSON.stringify(fWalk)}, want ${JSON.stringify(fTarget)}`)
  assert.equal(floorAt('d01_central', fWalk.x, fWalk.z, 0), 0.23)

  // Central aisle between book islands lets player walk deep toward the fireplace & tea bar!
  const fDeep = localToWorldXZ(0, -1.8, 16.5, -15.0, 0.18)
  const fDeepWalk = resolveWorldMove(w, fWalk.x, fWalk.z, fDeep.x - fWalk.x, fDeep.z - fWalk.z, { y: 0.23 })
  assert.ok(Math.hypot(fDeepWalk.x - fDeep.x, fDeepWalk.z - fDeep.z) < 0.1, `Folio & Tea center aisle should stay open: ${JSON.stringify(fDeepWalk)}`)

  // Folio & Tea upper mezzanine elevation & ceiling clamp
  const fUpper = localToWorldXZ(0.5, 0.5, 16.5, -15.0, 0.18)
  assert.equal(floorAt('d01_central', fUpper.x, fUpper.z, 4.18), 4.18)
  const fCam = resolveWorldCamera(w, fWalk, 0.23, 0.18, 4.2, 3.1)
  assert.ok(fCam.eyeY <= 3.7, `expected Folio & Tea ground ceiling clamp <= 3.7, got ${fCam.eyeY}`)

  // Zero overlaps across all 3 registered 2-story buildings (Bloom Café, Rose Bakery, Folio & Tea)
  assert.deepEqual(findWorldOverlaps(w, { buildingsOnly: true }), [])
})
