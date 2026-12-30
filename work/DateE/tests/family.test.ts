import test from 'node:test'
import assert from 'node:assert/strict'
import {
  childLifeStage, computeAdultVisualYears, computePregnancyProgress,
  createSimulatedChild, pregnancyChance, pregnancyRealMs, resolvePregnancyOutcome
} from '../shared/family.ts'

test('simulated pregnancy uses exact 3% boundary and 10 virtual months over 90 real days', () => {
  assert.equal(pregnancyChance, 0.03)
  assert.equal(resolvePregnancyOutcome(0), 'pregnant')
  assert.equal(resolvePregnancyOutcome(0.0299), 'pregnant')
  assert.equal(resolvePregnancyOutcome(0.03), 'not_pregnant')
  assert.equal(resolvePregnancyOutcome(0.99), 'not_pregnant')
  assert.throws(() => resolvePregnancyOutcome(1))
  assert.throws(() => resolvePregnancyOutcome(-0.1))

  const start = 1800000000000
  const half = computePregnancyProgress(start, start + pregnancyRealMs / 2, 1)
  assert.equal(half.virtualMonths, 5)
  assert.equal(half.complete, false)

  const done = computePregnancyProgress(start, start + pregnancyRealMs, 1)
  assert.equal(done.virtualMonths, 10)
  assert.equal(done.complete, true)

  // Accelerated QA clock reaches 10 virtual months in a tiny real window (offline progress).
  const accel = computePregnancyProgress(start, start + 86400000, 100)
  assert.equal(accel.virtualMonths, 10)
  assert.equal(accel.complete, true)
})

test('adult visual aging is optional and simulated children stay outside dating/social accounts', () => {
  const start = 1800000000000
  assert.equal(computeAdultVisualYears(start, start + 365 * 86400000, false), 0)
  assert.equal(computeAdultVisualYears(start, start + 365 * 86400000, true), 1)
  const child = createSimulatedChild('ch-1', 'Kavi', 'adoption', start)
  assert.equal(child.isSimulatedCharacter, true)
  assert.equal(child.hasDatingAccount, false)
  assert.equal(child.hasSocialAccount, false)
  assert.equal(childLifeStage(start, start + 86400000, 1), 'Infant')
})
