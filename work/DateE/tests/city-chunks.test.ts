import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { ORGANIC_QUARTERS } from '../shared/organicCity.ts'

test('city_chunks.json stays compact, covers all 12 organic quarters, and points to valid LOD1/LOD2 GLBs', () => {
  const mpath = 'web/public/models/chunks/city_chunks.json'
  assert.ok(existsSync(mpath), 'missing city_chunks.json')
  assert.ok(statSync(mpath).size < 150_000, 'manifest must stay < 150 KB')
  const manifest = JSON.parse(readFileSync(mpath, 'utf8')) as {
    chunkSize: number
    count: number
    chunks: { key: string; lod1?: string; lod2?: string; quarters: string[] }[]
  }
  assert.equal(manifest.chunkSize, 40)
  assert.equal(manifest.count, manifest.chunks.length)
  assert.ok(manifest.count >= 60)

  const seenQuarters = new Set<string>()
  for (const ch of manifest.chunks) {
    ch.quarters.forEach(q => seenQuarters.add(q))
    for (const rel of [ch.lod1, ch.lod2]) {
      if (!rel) continue
      const fpath = 'web/public' + rel
      assert.ok(existsSync(fpath), `missing ${fpath}`)
      const magic = readFileSync(fpath).subarray(0, 4).toString('ascii')
      assert.equal(magic, 'glTF', `invalid GLB magic in ${fpath}`)
    }
  }
  for (const q of ORGANIC_QUARTERS) {
    assert.ok(seenQuarters.has(q.id), `quarter ${q.id} missing from chunk manifest`)
  }
})
