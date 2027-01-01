import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  applyRearTurnYaw, chooseLod, districtEdgeDistance, planCityChunks, planDistrictLods,
  projectedPixels, STREAM_PROFILES, type ChunkLod,
} from '../shared/cityStreaming.ts'
import { districts } from '../shared/streets.ts'

test('projectedPixels scales inversely with distance and handles close range safely', () => {
  const near = projectedPixels(20, 720, 50)
  const far = projectedPixels(80, 720, 50)
  assert.ok(near > far * 3.8 && near < far * 4.2)
  assert.equal(projectedPixels(0, 720, 50), projectedPixels(1, 720, 50))
})

test('chooseLod applies 0.85 hysteresis so boundaries do not flicker', () => {
  const p = STREAM_PROFILES.full
  assert.equal(chooseLod(p.nearPx + 0.5, undefined, p), 0)
  assert.equal(chooseLod(p.nearPx - 0.5, undefined, p), 1)
  // Already LOD 0 stays LOD 0 inside the hysteresis band
  assert.equal(chooseLod(p.nearPx * 0.9, 0, p), 0)
  // Already LOD 1 stays LOD 1 inside its hysteresis band
  assert.equal(chooseLod(p.midPx * 0.9, 1, p), 1)
  assert.equal(chooseLod(p.midPx - 2, undefined, p), 2)
})

test('planCityChunks keeps LOD 0 omnidirectional behind the player while prioritizing view order', () => {
  const p = STREAM_PROFILES.full
  const loaded = new Map<string, ChunkLod>()
  const plan = planCityChunks(
    { pos: { x: 20, z: 20 }, vel: { x: 0, z: -5 }, yaw: 0, viewportHeight: 720, fovDeg: 50, aspect: 16 / 9 },
    loaded,
    p,
  )
  // (0, -1) is 40 m ahead (-Z); (0, 1) is 40 m directly behind (+Z) -> both LOD 0!
  // (0, 2) is 80 m behind (d = 52 m > 20 m) so seen is false while (0, -2) ahead is seen true.
  const front = plan.chunks.get('0,-1')!
  const back = plan.chunks.get('0,1')!
  const farFront = plan.chunks.get('0,-2')!
  const farBack = plan.chunks.get('0,2')!
  assert.equal(front.lod, 0)
  assert.equal(back.lod, 0, 'rear chunk must be preloaded at LOD 0 for instant 180° turn')
  assert.equal(farFront.seen, true)
  assert.equal(farBack.seen, false)

  // Queue must prioritize front chunks before equidistant rear chunks
  const frontIdx = plan.queue.findIndex(j => j.key === '0,-2')
  const backIdx = plan.queue.findIndex(j => j.key === '0,2')
  assert.ok(frontIdx >= 0 && backIdx >= 0 && frontIdx < backIdx)
})

test('planCityChunks drops chunks beyond drop radius and avoids redundant rebuilds', () => {
  const p = STREAM_PROFILES.low
  const loaded = new Map<string, ChunkLod>([['0,0', 0], ['20,20', 2]])
  const plan = planCityChunks(
    { pos: { x: 20, z: 20 }, vel: { x: 0, z: 0 }, yaw: 0, viewportHeight: 720, fovDeg: 50, aspect: 16 / 9 },
    loaded,
    p,
  )
  assert.ok(plan.dropKeys.includes('20,20'))
  assert.ok(!plan.dropKeys.includes('0,0'))
  assert.equal(plan.queue.some(j => j.key === '0,0'), false, 'unchanged LOD must not requeue')
})

test('planDistrictLods stages nearby districts in all directions and applyRearTurnYaw wraps cleanly', () => {
  const res = planDistrictLods(districts, districts[0], { x: 0, z: 0 }, 720, 50, new Map(), STREAM_PROFILES.full)
  assert.equal(res.lods.get('d01_central'), 0)
  assert.ok(res.staged.some(d => d[0] === 'd02_residential'))
  assert.ok(res.staged.some(d => d[0] === 'd03_entertainment'))
  assert.ok(res.staged.some(d => d[0] === 'd08_creative'))
  assert.ok(res.staged.some(d => d[0] === 'd11_community'))

  assert.ok(Math.abs(Math.abs(applyRearTurnYaw(0, Math.PI)) - Math.PI) < 1e-6)
  assert.ok(Math.abs(applyRearTurnYaw(Math.PI * 0.75, Math.PI) - (-Math.PI * 0.25)) < 1e-6)
})

test('planDistrictLods promotes adjacent districts across street borders and 4-way corners to LOD 0', () => {
  // Spawn at Central Plaza center (0, 0): neighbors are 56 m across the block -> Mid (LOD 1), not Far/mini
  const center = planDistrictLods(districts, districts[0], { x: 0, z: 0 }, 720, 50, new Map(), STREAM_PROFILES.full)
  assert.equal(center.lods.get('d01_central'), 0)
  assert.equal(center.lods.get('d03_entertainment'), 1)
  assert.equal(center.lods.get('d02_residential'), 1)

  // Standing at the 4-way corner (54, 54): all 4 meeting districts are ~2–3 m away -> ALL LOD 0!
  const corner = planDistrictLods(districts, districts[0], { x: 54, z: 54 }, 720, 50, new Map(), STREAM_PROFILES.full)
  assert.ok(districtEdgeDistance(districts[6], { x: 54, z: 54 }) < 4)
  assert.equal(corner.lods.get('d01_central'), 0)
  assert.equal(corner.lods.get('d03_entertainment'), 0)
  assert.equal(corner.lods.get('d08_creative'), 0)
  assert.equal(corner.lods.get('d07_business'), 0)

  // Low graphics still promotes right-across-the-road neighbors to LOD 0 (no windowless boxes)
  const borderLow = planDistrictLods(districts, districts[0], { x: 52, z: 0 }, 720, 50, new Map(), STREAM_PROFILES.low)
  assert.equal(borderLow.lods.get('d03_entertainment'), 0)
})
