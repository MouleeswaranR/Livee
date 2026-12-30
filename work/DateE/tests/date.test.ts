import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyActivityCommand, computePilotMetrics, emptyActivities,
  muralVisible, resolvePostDate, weekMs, type PilotEvent, type SharedMemory
} from '../shared/date.ts'

test('reusable activities sync deterministically and ignore duplicate clientActionId', () => {
  let state = emptyActivities()
  const paint1 = applyActivityCommand(state, 'a', 'act-1', { kind: 'napkin', op: 'paint', index: 5, color: 2 }, 1)!
  assert.equal(paint1.duplicate, false)
  assert.equal(paint1.state.napkin.cells[5], 2)
  assert.equal(paint1.state.napkin.seq, 1)
  const dup = applyActivityCommand(paint1.state, 'a', 'act-1', { kind: 'napkin', op: 'paint', index: 5, color: 3 }, 2)!
  assert.equal(dup.duplicate, true)
  assert.equal(dup.state.napkin.cells[5], 2)
  // Constellation preset & out-of-bounds rejection.
  assert.equal(applyActivityCommand(paint1.state, 'b', 'act-bad', { kind: 'napkin', op: 'paint', index: 999, color: 1 }, 2), null)
  state = applyActivityCommand(paint1.state, 'b', 'act-2', { kind: 'napkin', op: 'constellation' }, 2)!.state
  assert.ok(state.napkin.cells.some(c => c === 4))

  // Cooperative mystery puzzle.
  state = applyActivityCommand(state, 'a', 'm-1', { kind: 'mystery', op: 'set', slot: 0, symbol: 'Star' }, 3)!.state
  state = applyActivityCommand(state, 'a', 'm-2', { kind: 'mystery', op: 'set', slot: 1, symbol: 'Compass' }, 4)!.state
  assert.equal(state.mystery.solved, false)
  state = applyActivityCommand(state, 'b', 'm-3', { kind: 'mystery', op: 'set', slot: 2, symbol: 'Moon' }, 5)!.state
  assert.equal(state.mystery.solved, true)
  assert.deepEqual(state.mystery.contributors, ['a', 'b'])

  // Sandcastle levels cap at 2.
  state = applyActivityCommand(state, 'a', 's-1', { kind: 'sandcastle', op: 'build', part: 'westTower' }, 6)!.state
  state = applyActivityCommand(state, 'b', 's-2', { kind: 'sandcastle', op: 'build', part: 'westTower' }, 7)!.state
  state = applyActivityCommand(state, 'b', 's-3', { kind: 'sandcastle', op: 'build', part: 'westTower' }, 8)!.state
  assert.equal(state.sandcastle.parts.westTower, 2)
})

test('independent post-date resolution and mutual-only mural visibility', () => {
  assert.equal(resolvePostDate({ a: 'again' }, 'a', 'b'), 'pending')
  assert.equal(resolvePostDate({ a: 'again', b: 'again' }, 'a', 'b'), 'meet_again')
  assert.equal(resolvePostDate({ a: 'again', b: 'friends' }, 'a', 'b'), 'stay_friends')
  assert.equal(resolvePostDate({ a: 'again', b: 'move_on' }, 'a', 'b'), 'closed')

  const base: SharedMemory = {
    id: 'm1', pairKey: 'pair-a-b', sourceDateId: 'd1', sceneVersion: 1,
    drawing: [1, 2], approvals: ['a'], status: 'pending', updatedAt: 100
  }
  assert.equal(muralVisible(base, 'd2', 'a', 'b'), false)
  const approved: SharedMemory = { ...base, approvals: ['a', 'b'], status: 'approved' }
  assert.equal(muralVisible(approved, 'd1', 'a', 'b'), false) // only subsequent visits
  assert.equal(muralVisible(approved, 'd2', 'a', 'b'), true)
  assert.equal(muralVisible({ ...approved, status: 'withdrawn', approvals: [] }, 'd2', 'a', 'b'), false)
})

test('pilot cohort metric matches PLAN.md 6/24 = 25% example with 6 pending', () => {
  const now = 10 * weekMs
  const events: PilotEvent[] = []
  // 24 mature pairs: 6 returned within 168h, 18 did not (including 1 late return at 170h).
  for (let i = 0; i < 24; i++) {
    const firstAt = now - weekMs - 1000 - i * 1000
    events.push({ id: 'f-' + i, kind: 'date_completed', at: firstAt, pairId: 'm-' + i, dateId: 'd1-' + i, origin: i < 10 ? 'invite' : 'stranger' })
    // Duplicate completion event for same dateId must NOT count as a second date.
    events.push({ id: 'dup-' + i, kind: 'date_completed', at: firstAt + 500, pairId: 'm-' + i, dateId: 'd1-' + i, origin: i < 10 ? 'invite' : 'stranger' })
    if (i < 6) {
      events.push({ id: 'r-' + i, kind: 'date_completed', at: firstAt + 48 * 3600 * 1000, pairId: 'm-' + i, dateId: 'd2-' + i, origin: i < 10 ? 'invite' : 'stranger' })
    }
    if (i === 6) {
      // Returned AFTER 168h window — must NOT count.
      events.push({ id: 'late', kind: 'date_completed', at: firstAt + 170 * 3600 * 1000, pairId: 'm-' + i, dateId: 'd2-late', origin: 'stranger' })
    }
  }
  // 6 pending pairs (less than 168h since first date).
  for (let i = 0; i < 6; i++) {
    events.push({ id: 'p-' + i, kind: 'date_completed', at: now - 10 * 3600 * 1000, pairId: 'p-' + i, dateId: 'dp-' + i, origin: 'stranger' })
  }
  // Staff/demo events excluded.
  events.push({ id: 'staff', kind: 'date_completed', at: now - 2 * weekMs, pairId: 's-1', dateId: 'ds-1', staffOrDemo: true })
  events.push({ id: 'exit', kind: 'early_exit', at: now - 1000, pairId: 'e-1', dateId: 'de-1' })
  const summary = computePilotMetrics(events, now, 60)
  assert.equal(summary.maturePairs, 24)
  assert.equal(summary.returnedPairs, 6)
  assert.equal(summary.pendingPairs, 6)
  assert.equal(summary.repeatRate, 25)
  assert.equal(summary.earlyExits, 1)
  assert.equal(summary.byCohort.inviteCouples.maturePairs, 10)
  assert.equal(summary.byCohort.inviteCouples.returnedPairs, 6)
  assert.equal(summary.byCohort.newStrangers.maturePairs, 14)
  assert.equal(summary.byCohort.newStrangers.returnedPairs, 0)
})
