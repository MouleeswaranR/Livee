import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../shared/resident.ts'
import {
  chooseCafeByDistances, cafes, notificationText, pickNearestCafe,
  resolveMeetingMode, sanitizeMessageText, scoreMatch, validatePose
} from '../shared/cafe.ts'
import { plaza } from '../shared/scene.ts'

test('matching matches PLAN.md worked example (0.714), omits missing answers, and requires dual consent to explain', () => {
  const viewer = {
    id: 'a', adult: true, suspended: false, blocked: false,
    profile: {
      ...defaults('Both'), name: 'Mira', min: 22, max: 35, discover: true,
      topMode: 'Virtual relationships',
      modes: ['Real-life dating', 'Virtual relationships'],
      interests: 'sketching astronomy hiking',
      language: 'English',
      availability: 'sat sun',
      personality: '', lifestyle: '',
      showInterests: true, showModes: true, showOccupation: true, occupation: 'Engineer'
    }
  }
  const jules = {
    id: 'b', adult: true, suspended: false, blocked: false,
    profile: {
      ...defaults('Both'), name: 'Jules', min: 22, max: 35, discover: true,
      topMode: 'Virtual relationships',
      modes: ['Virtual relationships'],
      interests: 'sketching astronomy cooking', // 2 shared out of 4 distinct -> 0.5 * 30 = 15
      language: 'English', // 1 * 10 = 10
      availability: 'sat mon', // 1 / 2 = 0.5 * 10 = 5
      personality: '', lifestyle: '', // omitted!
      // Intentions: both rank 'Virtual relationships' first -> 1 * 20 = 20
      // Total: (15 + 20 + 10 + 5) / 70 = 0.714
      showInterests: false, showModes: true, showOccupation: true, occupation: 'Engineer'
    }
  }
  const res = scoreMatch(viewer, jules)!
  assert.equal(res.score, 0.714)
  assert.equal(res.meetingMode, 'Virtual date')
  assert.equal(res.realWorldAllowed, false)
  // Candidate did NOT opt into showInterests, so shared interests must NOT appear.
  assert.ok(res.reasons.every(r => !r.includes('sketching')))

  // Once BOTH opt into showInterests, explain "You both like ...".
  const bothShow = scoreMatch(viewer, { ...jules, profile: { ...jules.profile, showInterests: true } })!
  assert.ok(bothShow.reasons.some(r => r.startsWith('You both like ') && r.includes('sketching')))

  // Viewer hiding showInterests also suppresses naming shared interests.
  const viewerHidden = scoreMatch(
    { ...viewer, profile: { ...viewer.profile, showInterests: false } },
    { ...jules, profile: { ...jules.profile, showInterests: true } }
  )!
  assert.ok(viewerHidden.reasons.every(r => !r.includes('sketching')))

  // Zero comparable answers returns null score (activity discovery).
  const sparse = scoreMatch(
    { ...viewer, profile: { ...defaults('Friendship'), name: 'X', discover: true, modes: ['Social living'], topMode: 'Real-life dating' } },
    { ...jules, profile: { ...defaults('Friendship'), name: 'Y', discover: true, modes: ['Social living'], topMode: 'Real-life dating' } }
  )!
  assert.equal(sparse.meetingMode, 'Friendship')
  assert.equal(sparse.realWorldAllowed, false)

  // Real-life dating only unlocks when BOTH include it.
  assert.deepEqual(resolveMeetingMode(['Real-life dating'], ['Real-life dating']), { mode: 'Real-life dating', realWorldAllowed: true })
  assert.deepEqual(resolveMeetingMode(['Real-life dating', 'Virtual relationships'], ['Virtual relationships']), { mode: 'Virtual date', realWorldAllowed: false })
  assert.equal(resolveMeetingMode(['Social living'], ['Real-life dating']), null)

  // Hard eligibility gates return null.
  assert.equal(scoreMatch(viewer, { ...jules, adult: false }), null)
  assert.equal(scoreMatch(viewer, { ...jules, blocked: true }), null)
  assert.equal(scoreMatch(viewer, { ...jules, suspended: true }), null)
  assert.equal(scoreMatch(viewer, { ...jules, profile: { ...jules.profile, discover: false } }), null)
  assert.equal(scoreMatch(viewer, { ...jules, profile: { ...jules.profile, min: 45, max: 55 } }), null)
  assert.equal(scoreMatch(
    { ...viewer, profile: { ...viewer.profile, attraction: 'Women' } },
    { ...jules, profile: { ...jules.profile, gender: 'Man' } }
  ), null)
  // Friendship ignores romantic age/attraction filters.
  assert.ok(scoreMatch(
    { ...viewer, profile: { ...viewer.profile, modes: ['Social living'], attraction: 'Women', min: 18, max: 25 } },
    { ...jules, profile: { ...jules.profile, modes: ['Social living'], gender: 'Man', min: 50, max: 60 } }
  ))
})

test('café routing minimizes combined distance, breaks ties by shorter longest trip, then stable ID', () => {
  // Exact PLAN.md tie-break example: 2 + 8 vs 4 + 6 chooses the second café!
  const tie = chooseCafeByDistances([
    { cafe: cafes[0], distanceA: 2, distanceB: 8 },
    { cafe: cafes[1], distanceA: 4, distanceB: 6 }
  ])
  assert.equal(tie.cafe.id, cafes[1].id)
  assert.equal(tie.maxDistance, 6)

  // Equal sum AND equal max breaks deterministically by lexicographical café ID.
  const exactTie = chooseCafeByDistances([
    { cafe: cafes[2], distanceA: 5, distanceB: 5 },
    { cafe: cafes[0], distanceA: 5, distanceB: 5 }
  ])
  assert.equal(exactTie.cafe.id, 'bloom')

  assert.equal(pickNearestCafe('south.walk', 'west.park').cafe.id, 'bloom')
  assert.equal(pickNearestCafe('east.quay', 'east.quay').cafe.id, 'harbor')
  assert.equal(pickNearestCafe('north.gate', 'north.gate').cafe.id, 'lantern')
  assert.equal(pickNearestCafe('south.walk', 'north.gate').cafe.id, pickNearestCafe('north.gate', 'south.walk').cafe.id)
})

test('pose, beach bounds, seat exclusivity, message, and discreet notification validation', () => {
  const seed = 418
  const scene = plaza(seed)
  const sat = validatePose(seed, { x: 0, z: 0, yaw: 0, seat: 0, gesture: 'Wave', reaction: 'Coffee' }, null, 10)
  assert.ok(sat)
  assert.equal(sat.x, scene.seats[0].x)
  assert.equal(validatePose(seed, { x: 0, z: 0, yaw: 0, seat: 0 }, 0, 10), null)
  assert.equal(validatePose(seed, { x: scene.obstacles[0].x, z: scene.obstacles[0].z, yaw: 0, seat: null }, null, 10), null)
  assert.ok(validatePose(seed, { x: 2, z: 3, yaw: 0, seat: null, gesture: 'Wave' }, null, 10, 'beach'))
  assert.equal(validatePose(seed, { x: 15, z: 3, yaw: 0, seat: null }, null, 10, 'beach'), null)
  assert.equal(sanitizeMessageText('  hello  '), 'hello')
  assert.equal(sanitizeMessageText('   '), null)
  assert.equal(sanitizeMessageText('x'.repeat(501)), null)
  assert.equal(notificationText('message', 'SecretName', true), 'New DateE activity')
})
