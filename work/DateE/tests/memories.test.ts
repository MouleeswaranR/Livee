import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildScrapbookExport, canAccessMemory, isCapsuleUnlocked, sanitizeReplaySnapshot, treeStage
} from '../shared/memories.ts'

test('relationship tree stages, capsule date gating, access check, and replay sanitization', () => {
  assert.equal(treeStage(0).id, 'seedling')
  assert.equal(treeStage(2).id, 'sprout')
  assert.equal(treeStage(4).id, 'blooming_sapling')
  assert.equal(treeStage(7).id, 'lantern_tree')
  assert.equal(treeStage(10).id, 'grand_canopy')

  const now = 1800000000000
  assert.equal(isCapsuleUnlocked({ unlockAt: now + 1000 }, now), false)
  assert.equal(isCapsuleUnlocked({ unlockAt: now }, now), true)

  assert.equal(canAccessMemory({ members: ['a', 'b'], status: 'active', revokedBy: [] }, 'a'), true)
  assert.equal(canAccessMemory({ members: ['a', 'b'], status: 'active', revokedBy: [] }, 'c'), false)
  assert.equal(canAccessMemory({ members: ['a', 'b'], status: 'revoked', revokedBy: ['a'] }, 'b'), false)

  const rep = sanitizeReplaySnapshot({
    title: 'First café\u0007', sceneVersion: 'sunbeam.v1.418', weather: 'Light rain',
    decor: 'Teacup candles', seats: ['bloom.window.0', 'bloom.window.1'], outfits: { a: 'Coral' }
  }, 'rep-1', 'a', now)
  assert.equal(rep.title, 'First café')
  assert.deepEqual(rep.approvedBy, ['a'])
  assert.equal(rep.withdrawn, false)
})

test('scrapbook export keeps only active mutually approved entries and unlocked capsules', () => {
  const now = 1800000000000
  const out = buildScrapbookExport({
    title: 'Our Story',
    members: ['a', 'b'],
    entries: [
      { id: '1', category: 'first_meeting', title: 'Kept', note: 'Approved by both', createdBy: 'a', approvedBy: ['a', 'b'], removedBy: [], createdAt: now },
      { id: '2', category: 'gift', title: 'OnlyOne', note: 'Pending', createdBy: 'a', approvedBy: ['a'], removedBy: [], createdAt: now },
      { id: '3', category: 'photo', title: 'Removed', note: 'Should hide', createdBy: 'a', approvedBy: ['a', 'b'], removedBy: ['b'], createdAt: now }
    ],
    capsules: [
      { id: 'c1', title: 'FutureSecret', body: 'Hidden', writtenBy: 'a', unlockAt: now + 86400000, createdAt: now },
      { id: 'c2', title: 'OpenedNow', body: 'Visible', writtenBy: 'a', unlockAt: now - 1000, createdAt: now }
    ],
    landmarks: [{ id: 'l1', baseName: 'Waterfall', customName: 'Starlight Falls' }],
    replays: [
      { id: 'r1', title: 'Approved', sceneVersion: 'sunbeam.v1.418', venueId: 'bloom', venueName: 'Bloom Café', weather: 'Clear', decor: 'Candles', seats: ['s0'], outfits: {}, approvedBy: ['a', 'b'], withdrawn: false, createdAt: now },
      { id: 'r2', title: 'Withdrawn', sceneVersion: 'sunbeam.v1.418', venueId: 'bloom', venueName: 'Bloom Café', weather: 'Clear', decor: 'Candles', seats: ['s0'], outfits: {}, approvedBy: ['a', 'b'], withdrawn: true, createdAt: now }
    ],
    now
  })
  assert.deepEqual(out.entries.map(e => e.title), ['Kept'])
  assert.deepEqual(out.unlockedCapsules.map(c => c.title), ['OpenedNow'])
  assert.deepEqual(out.replays.map(r => r.title), ['Approved'])
  assert.equal(out.landmarks[0].customName, 'Starlight Falls')
  assert.equal(out.tree.id, 'blooming_sapling')
})
