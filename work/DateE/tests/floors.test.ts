import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { floorForDistrict, floorTileMeters, type FloorId } from '../web/floors.ts'
import { districts } from '../shared/streets.ts'

test('all three Poly Haven CC0 floor texture sets exist locally with valid tile sizes and cover all districts', () => {
  const ids: FloorId[] = ['pavement_05', 'stone_tiles_02', 'cobblestone_floor_001']
  for (const id of ids) {
    assert.ok(floorTileMeters[id] > 0)
    for (const map of ['diff', 'nor_gl', 'rough']) {
      const p = `web/public/textures/floors/${id}_${map}_1k.jpg`
      assert.equal(existsSync(p), true, `Missing ${p}`)
    }
  }
  const used = new Set<FloorId>()
  for (const [id] of districts) {
    const picked = floorForDistrict(id)
    assert.ok(ids.includes(picked.id), `Unexpected floor ${picked.id} for ${id}`)
    used.add(picked.id)
  }
  assert.equal(used.size, 3, 'All three Poly Haven floor sets should be mapped across districts')
  const vite = readFileSync('vite.config.ts', 'utf8')
  assert.ok(vite.includes('"/textures/"'), 'vite.config.ts should exclude /textures/ from SW runtime caching')
  for (const grassFile of ['grass_bermuda_01_diff_1k.jpg', 'grass_bermuda_01_alpha_1k.png']) {
    assert.equal(existsSync(`web/public/textures/grass/${grassFile}`), true, `Missing grass asset ${grassFile}`)
  }
})
