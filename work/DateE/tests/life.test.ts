import test from 'node:test'
import assert from 'node:assert/strict'
import { apartmentObstacles, apartmentSpawn, atCityExit, moveApartment, roomAt, walkableApartment } from '../shared/apartment.ts'
import { cityId, housingBuildings, standardCapacity, unitAddress } from '../shared/city.ts'
import {
  buildPublicShowroom, computeActivityOutput, expansionProfessions,
  professions, sanitizeText, starterProfessions, suggestProfessions
} from '../shared/life.ts'

test('four-room apartment preserves hall furniture and lets residents walk from city exit to every room', () => {
  const obs = apartmentObstacles()
  // Original hall furniture coordinates preserved exactly.
  assert.deepEqual(obs.find(o => o.id === 'sofa'), { id: 'sofa', x: -3, z: 0, width: 1.6, depth: 3.4 })
  assert.deepEqual(obs.find(o => o.id === 'studio'), { id: 'studio', x: 2.58, z: -2.72, width: 2.9, depth: 1.14 })
  assert.deepEqual(obs.find(o => o.id === 'shelf'), { id: 'shelf', x: -3, z: -3.32, width: 2, depth: 0.8 })
  assert.deepEqual(obs.find(o => o.id === 'side'), { id: 'side', x: 3.21, z: 1.1, width: 1, depth: 1 })

  const walk = (start: { x: number; z: number }, dx: number, dz: number) => moveApartment(obs, start, dx, dz)
  let p = { ...apartmentSpawn }
  assert.equal(roomAt(p), 'hall')

  // Walk down to z = 2.8, west through doorway into Bedroom, then back to Hall.
  p = walk(p, 0, 0.6)
  p = walk(p, -7.2, 0)
  assert.equal(roomAt(p), 'bedroom')
  p = walk(p, 7.2, 0)
  assert.equal(roomAt(p), 'hall')

  // Walk east through doorway into Kitchen, then back to Hall.
  p = walk(p, 7.2, 0)
  assert.equal(roomAt(p), 'kitchen')
  p = walk(p, -7.2, 0)
  assert.equal(roomAt(p), 'hall')

  // Walk to x = 2.6, south through doorway into Restroom, then back to Hall.
  p = walk(p, 2.6, 0)
  p = walk(p, 0, 2.7)
  assert.equal(roomAt(p), 'restroom')
  p = walk(p, 0, -2.7)
  assert.equal(roomAt(p), 'hall')

  // Walk to city exit doorway on south wall.
  p = walk(p, -2.6, 0)
  p = walk(p, 0, 1.0)
  assert.equal(atCityExit(p), true)

  // Solid perimeter rejects escaping outside all four rooms.
  assert.equal(walkableApartment(obs, { x: 0, z: -4.2 }), false)
  assert.equal(walkableApartment(obs, { x: -11.5, z: 0 }), false)
  assert.equal(walkableApartment(obs, { x: 11.5, z: 0 }), false)
  assert.equal(walkableApartment(obs, { x: 2.6, z: 8.1 }), false)
})

test('both standard buildings in sunbeam city expose 200 distinct units and reject invalid boundaries', () => {
  assert.equal(cityId, 'sunbeam')
  assert.deepEqual(housingBuildings, ['terrace', 'meadow'])
  for (const b of housingBuildings) {
    const set = new Set<string>()
    for (let u = 1; u <= standardCapacity; u++) set.add(unitAddress(u, b))
    assert.equal(set.size, 200)
    assert.equal(unitAddress(1, b), `sunbeam/${b}/001`)
    assert.equal(unitAddress(200, b), `sunbeam/${b}/200`)
    assert.throws(() => unitAddress(0, b))
    assert.throws(() => unitAddress(201, b))
    assert.throws(() => unitAddress(1.5, b))
  }
  assert.throws(() => unitAddress(1, 'unknown' as 'terrace'))
})

test('starter and expansion professions share one schema and showroom strips private fields', () => {
  assert.equal(starterProfessions.length, 5)
  assert.equal(expansionProfessions.length, 11)
  assert.equal(professions.length, 16)
  for (const p of professions) {
    assert.ok(p.id && p.name && p.roomTheme && p.activity.id && p.activity.slots.length === 3)
  }

  const s1 = suggestProfessions('I love coding gadgets and stargazing at night', 'user-a')
  const s2 = suggestProfessions('I love coding gadgets and stargazing at night', 'user-a')
  assert.deepEqual(s1, s2)
  assert.equal(new Set(s1).size, 3)
  assert.ok(s1.includes('engineer'))
  assert.ok(s1.includes('astronomer'))

  const out = computeActivityOutput('engineer', [99, -1, 2])
  assert.deepEqual(out.choices, [0, 0, 2])
  assert.equal(out.label, 'Micro-controller · Walnut shell')

  const hidden = buildPublicShowroom({
    id: 'u1',
    name: 'Mira',
    showroom: { enabled: true, experienceEnabled: true, inviteText: 'Welcome', items: [{ id: '1', category: 'books', title: 'Dune', note: 'Fav' }] },
    showOccupation: true,
    showEmployer: false,
    professionId: 'architect',
    employer: 'SecretCorp'
  })
  assert.equal(hidden.employer, undefined)
  assert.equal(hidden.profession?.id, 'architect')
  assert.equal(hidden.experienceEnabled, true)

  const noOcc = buildPublicShowroom({
    id: 'u1',
    name: 'Mira',
    showroom: { enabled: true, experienceEnabled: true, inviteText: 'Welcome', items: [] },
    showOccupation: false,
    showEmployer: true,
    professionId: 'architect',
    employer: 'SecretCorp'
  })
  assert.equal(noOcc.profession, null)
  assert.equal(noOcc.employer, undefined)
  assert.equal(noOcc.experienceEnabled, false)

  assert.equal(sanitizeText('hi\u0000\u0007 world  ', 10), 'hi world')
})
