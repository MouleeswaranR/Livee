import test from 'node:test'
import assert from 'node:assert/strict'
import {
  allApproved, cleanCeremony, cleanLabels, relationshipLabels, resolveSeparation,
  validateShares, type SharedAsset
} from '../shared/relationship.ts'

test('multi-label selection, multi-party approval gating, free ceremony, and share validation', () => {
  const labels = cleanLabels(['marriage', 'long_distance', 'child_free', 'marriage', 'invalid'])
  assert.deepEqual(labels, ['marriage', 'long_distance', 'child_free'])
  assert.ok(relationshipLabels.includes('consensual_non_monogamy'))

  assert.equal(allApproved(['a', 'b', 'c'], { a: 'approved', b: 'approved', c: 'pending' }), false)
  assert.equal(allApproved(['a', 'b', 'c'], { a: 'approved', b: 'approved', c: 'approved' }), true)
  assert.equal(allApproved(['a', 'b'], { a: 'approved', b: 'declined' }), false)

  const cer = cleanCeremony({ venue: 'rooftop', theme: 'lanterns', vowNote: 'Always kind\u0007', cost: 999 })
  assert.equal(cer.cost, 0)
  assert.equal(cer.venue, 'rooftop')
  assert.equal(cer.vowNote, 'Always kind')

  assert.equal(validateShares(['a', 'b'], { a: 60, b: 40 }), true)
  assert.equal(validateShares(['a', 'b'], { a: 60, b: 50 }), false)
  assert.equal(validateShares(['a', 'b'], { a: 100, c: 0 }), false)
})

test('separation resolver enforces buyer, recipient, ticket, shares, copies, storylines, and mutual overrides', () => {
  const assets: SharedAsset[] = [
    { id: '1', kind: 'individual_purchase', title: 'Espresso machine', recordedBuyerId: 'a', members: ['a', 'b'] },
    { id: '2', kind: 'gift', title: 'Starlight scarf', recipientId: 'b', members: ['a', 'b'] },
    { id: '3', kind: 'date_ticket', title: 'Mountain train ticket', recordedBuyerId: 'a', members: ['a', 'b'] },
    { id: '4', kind: 'joint_property', title: 'Sunset loft', shares: { a: 70, b: 30 }, members: ['a', 'b'] },
    { id: '5', kind: 'joint_business', title: 'Book café', shares: { a: 40, b: 60 }, members: ['a', 'b'] },
    { id: '6', kind: 'free_shared_design', title: 'Balcony layout', members: ['a', 'b'] },
    { id: '7', kind: 'pet', title: 'Biscuit the dog', members: ['a', 'b'] },
    { id: '8', kind: 'family_storyline', title: 'Private family journal', members: ['a', 'b'] }
  ]

  const defaults = resolveSeparation(assets, ['a', 'b'])
  assert.equal(defaults[0].ownerId, 'a')
  assert.equal(defaults[1].ownerId, 'b')
  assert.equal(defaults[2].ownerId, 'a')
  assert.deepEqual(defaults[3].shares, { a: 70, b: 30 })
  assert.deepEqual(defaults[4].shares, { a: 40, b: 60 })
  assert.deepEqual(defaults[5].copies, ['a', 'b'])
  assert.deepEqual(defaults[6].copies, ['a', 'b'])
  assert.equal(defaults[7].separateStorylines, true)

  const overridden = resolveSeparation(assets, ['a', 'b'], [
    { assetId: '1', toUserId: 'b' },
    { assetId: '7', toUserId: 'a' }
  ])
  assert.equal(overridden[0].ownerId, 'b')
  assert.equal(overridden[0].rule, 'mutual_transfer')
  assert.equal(overridden[6].ownerId, 'a')
})
