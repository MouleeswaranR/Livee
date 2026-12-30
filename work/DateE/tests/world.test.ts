import test from 'node:test'
import assert from 'node:assert/strict'
import {
  allProfessionsUnlocked, blendMysteryDate, cityDistricts, culturalFestivals,
  secretAdmirerView, transitModes, translateLocal
} from '../shared/world.ts'

test('all 12 districts, 16 professions unlocked, and basic transit stays free', () => {
  assert.equal(cityDistricts.length, 12)
  assert.equal(allProfessionsUnlocked.length, 16)
  assert.equal(allProfessionsUnlocked.every(p => p.available), true)
  for (const mode of ['bicycle', 'bus', 'metro', 'boat']) {
    const found = transitModes.find(t => t.id === mode)
    assert.ok(found && found.cost === 0 && found.tier === 'basic')
  }
  assert.ok(culturalFestivals.some(f => f.id === 'diwali'))
  assert.ok(culturalFestivals.some(f => f.id === 'pongal'))
  assert.ok(culturalFestivals.some(f => f.id === 'christmas'))
})

test('mystery date blending, secret admirer disclosure gating, and local translation', () => {
  const blended = blendMysteryDate('Astronomy', 'Ocean beach')
  assert.equal(blended.destination, 'Nighttime Boat Under the Stars')

  const hidden = secretAdmirerView({ id: 'a1', from: 'u1', to: 'u2', hint: 'Likes tea', mutual: false }, 'u2')
  assert.equal(hidden.from, null)
  assert.equal(hidden.identityHidden, true)

  const revealed = secretAdmirerView({ id: 'a1', from: 'u1', to: 'u2', hint: 'Likes tea', mutual: true }, 'u2')
  assert.equal(revealed.from, 'u1')
  assert.equal(revealed.identityHidden, false)

  assert.equal(translateLocal('Hello', 'ta').text, 'vanakkam')
  assert.equal(translateLocal('Hello', 'hi').text, 'namaste')
})
