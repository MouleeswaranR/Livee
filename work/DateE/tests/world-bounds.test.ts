import { test } from 'node:test'
import assert from 'node:assert/strict'
import { districts } from '../shared/streets.ts'
import { bounds } from '../shared/scene.ts'
import { nearbyDistricts } from '../web/walkQuality.ts'

test('every district seam stages all immediate neighbours before reaching the edge', () => {
  for (const low of [false, true]) {
    for (const d of districts) {
      const [, cx, cz] = d
      for (const n of districts) {
        if (n === d) continue
        const dx = n[1] - cx
        const dz = n[2] - cz
        // Only orthogonal and diagonal adjacent districts (112 m grid spacing).
        if (Math.abs(dx) > 112 || Math.abs(dz) > 112) continue
        const edge = { x: cx + Math.sign(dx) * 50, z: cz + Math.sign(dz) * 50 }
        const loaded = nearbyDistricts(districts, d, edge, low, [d])
        assert.ok(
          loaded.includes(n),
          `Standing at ${d[0]} edge (${edge.x},${edge.z}) [low=${low}] must stage neighbour ${n[0]}`
        )
      }
    }
  }
})

test('plaza bounds sit inside Central district and stay enclosed by the city grid', () => {
  assert.ok(bounds.left > -50 && bounds.right < 50)
  assert.ok(bounds.back > -50 && bounds.front < 50)
  // Derive outer street limits from the district grid (54 m past extreme centres).
  const minX = Math.min(...districts.map(d => d[1])) - 54
  const maxX = Math.max(...districts.map(d => d[1])) + 54
  const minZ = Math.min(...districts.map(d => d[2])) - 54
  const maxZ = Math.max(...districts.map(d => d[2])) + 54
  // Matches the perimeter tree loop in web/Blocks.tsx (j = 0..93).
  const treeMinX = -173
  const treeMaxX = treeMinX + 93 * 5
  const treeMinZ = -172
  const treeMaxZ = treeMinZ + 93 * 4
  assert.ok(treeMinX <= minX, `treeMinX ${treeMinX} must cover ${minX}`)
  assert.ok(treeMaxX >= maxX, `treeMaxX ${treeMaxX} must cover ${maxX}`)
  assert.ok(treeMinZ <= minZ, `treeMinZ ${treeMinZ} must cover ${minZ}`)
  assert.ok(treeMaxZ >= maxZ, `treeMaxZ ${treeMaxZ} must cover ${maxZ}`)
})
