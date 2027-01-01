import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chunkOrganicInfo, distanceToPolyline, distanceToRiver, getRiverBridges,
  isBlockedByOrganicInfra, isInsideLandmass, isNearRiverBridge, isOnRiverBridge,
  isOpenRiverWater, nearestOrganicQuarter, ORGANIC_AVENUES, ORGANIC_QUARTERS,
  organicAreaShares, organicQuarterAt, pointInPolygon, polygonArea, polygonCentroid,
  SUNBEAM_RIVER_SPLINE, WALKABLE_DISTRICT_ROADS,
} from '../shared/organicCity.ts'
import { streetTrees, terraces } from '../shared/scenery.ts'
import { districts } from '../shared/streets.ts'

test('all 12 organic quarters are non-degenerate, uneven, and not uniform 8.3% squares', () => {
  assert.equal(ORGANIC_QUARTERS.length, 12)
  const shares = organicAreaShares()
  const vals = [...shares.values()]
  const total = vals.reduce((a, b) => a + b, 0)
  assert.ok(total > 99 && total < 101, `expected shares to sum ~100%, got ${total}`)
  const min = Math.min(...vals), max = Math.max(...vals)
  assert.ok(max / min > 2.2, `expected uneven distribution (>2.2x), got min=${min}% max=${max}%`)
  for (const q of ORGANIC_QUARTERS) {
    assert.ok(polygonArea(q.polygon) > 500, `${q.id} polygon too small`)
    assert.ok(q.blocks.length >= 2, `${q.id} should contain angled sub-blocks`)
  }
})

test('every quarter centroid resolves cleanly to its own organic polygon', () => {
  for (const q of ORGANIC_QUARTERS) {
    const c = polygonCentroid(q.polygon)
    assert.equal(pointInPolygon(c.x, c.z, q.polygon), true, q.id)
    assert.equal(organicQuarterAt(c)?.id, q.id, q.id)
    assert.equal(isInsideLandmass(c.x, c.z), true, q.id)
    assert.equal(nearestOrganicQuarter(c).id, q.id, q.id)
  }
})

test('open sea returns null quarter and river/avenue splines are finite', () => {
  assert.equal(organicQuarterAt({ x: -240, z: -220 }), null)
  assert.equal(isInsideLandmass(-240, -220), false)
  assert.ok(Number.isFinite(distanceToRiver(0, 0)))
  assert.ok(distanceToRiver(SUNBEAM_RIVER_SPLINE[3][0], SUNBEAM_RIVER_SPLINE[3][1]) < 0.01)
  for (const road of ORGANIC_AVENUES) assert.ok(road.length >= 2)
})

test('chunkOrganicInfo bridges 40 m streaming chunks onto organic quarters & river', () => {
  const c0 = chunkOrganicInfo(0, 0, 40)
  assert.ok(c0.quarters.includes('d01_central'))
  const riverPt = SUNBEAM_RIVER_SPLINE[4]
  const cr = chunkOrganicInfo(Math.floor(riverPt[0] / 40), Math.floor(riverPt[1] / 40), 40)
  assert.equal(cr.hasRiver, true)
})

test('river bridges span all 3 Sunbeam River crossings and bridge decks override water check', () => {
  const bridges = getRiverBridges()
  assert.equal(bridges.length, 3, 'expected 3 arterial river bridges')
  for (const b of bridges) {
    assert.equal(isOnRiverBridge(b.x, b.z, bridges), true, b.id)
    assert.equal(isOpenRiverWater(b.x, b.z), false, `${b.id} deck must stay walkable above river`)
  }
  // Open river segment away from bridges must report water
  assert.equal(isOpenRiverWater(SUNBEAM_RIVER_SPLINE[2][0], SUNBEAM_RIVER_SPLINE[2][1]), true)
})

test('zero street trees or terrace houses spawn on any river bridge or open river water, and travel roads reach all 12 districts', () => {
  const bridges = getRiverBridges()
  for (const t of streetTrees) {
    const d = districts[t.district]
    const wx = d[1] + t.x, wz = d[2] + t.z
    assert.equal(isNearRiverBridge(wx, wz, 1.5, bridges), false, `tree on bridge in ${d[0]} at (${wx},${wz})`)
    assert.equal(isOpenRiverWater(wx, wz), false, `tree in river in ${d[0]} at (${wx},${wz})`)
    assert.equal(isBlockedByOrganicInfra(wx, wz, 0.5, true), false, `tree on road/infra in ${d[0]} at (${wx},${wz})`)
  }
  for (const th of terraces) {
    const d = districts[th.district]
    const wx = d[1] + th.x, wz = d[2] + th.z
    assert.equal(isNearRiverBridge(wx, wz, 2.0, bridges), false, `house on bridge in ${d[0]} at (${wx},${wz})`)
    assert.equal(isOpenRiverWater(wx, wz), false, `house in river in ${d[0]} at (${wx},${wz})`)
  }
  for (const d of districts) {
    const touchesRoad = WALKABLE_DISTRICT_ROADS.some(r => distanceToPolyline(d[1], d[2], r) < 1.0)
    assert.equal(touchesRoad, true, `${d[0]} must be connected by walkable travel roads`)
  }
})
