import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSundayPrompts, clampFurniture, cleanTemplates, combineProfessionRooms,
  generateDreamBlueprint, isMailVisible, positiveReturnGreeting
} from '../shared/shared_home.ts'

test('shared home room merging, template validation, and furniture bounds clamping', () => {
  assert.deepEqual(combineProfessionRooms(['engineer', 'chef', 'invalid', 'engineer']), ['engineer', 'chef'])
  assert.deepEqual(cleanTemplates(['theatre', 'pool', 'bad']), ['theatre', 'pool'])
  assert.deepEqual(cleanTemplates(['bad']), ['garden'])

  const clamped = clampFurniture([{ id: '1', kind: 'sofa', room: 'hall', x: 99, z: -20 }, { kind: 'invalid' }])
  assert.equal(clamped.length, 1)
  assert.equal(clamped[0].x, 4)
  assert.equal(clamped[0].z, -3.5)
})

test('Sunday Together and guest dream-home require dual reveal before generating prompts', () => {
  assert.deepEqual(buildSundayPrompts([{ by: 'A', answers: { breakfast: 0 } }, { by: 'B', answers: { breakfast: 0 } }], false), [])
  const prompts = buildSundayPrompts([{ by: 'A', answers: { breakfast: 0, weekend: 1 } }, { by: 'B', answers: { breakfast: 0, weekend: 2 } }], true)
  assert.equal(prompts.length, 7)
  assert.match(prompts[0].prompt, /You both leaned toward/)
  assert.match(prompts[1].prompt, /Different takes/)

  const bp = generateDreamBlueprint({ decorating: 2, weekend: 1, vacation: 2 }, { decorating: 2, weekend: 1, vacation: 0 })
  assert.equal(bp.template, 'theatre')
  assert.equal(bp.lighting, 'lantern_party')
  assert.ok(bp.rooms.includes('Home theatre'))
})

test('pets give positive greetings even after long breaks and scheduled mail respects deliverAt', () => {
  const now = 1800000000000
  const msg = positiveReturnGreeting('Biscuit', now - 30 * 86400000, now)
  assert.match(msg, /30 days away/)
  assert.match(msg, /Zero penalties/)

  const letter = { from: 'a', to: 'b', deliverAt: now + 3600000 }
  assert.equal(isMailVisible(letter, 'a', now), true)
  assert.equal(isMailVisible(letter, 'b', now), false)
  assert.equal(isMailVisible(letter, 'c', now), false)
  assert.equal(isMailVisible(letter, 'b', now + 3600000), true)
})
