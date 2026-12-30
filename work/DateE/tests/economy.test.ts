import test from 'node:test'
import assert from 'node:assert/strict'
import {
  activeCityPass, applyLedgerTx, defaultWallet, expirePremiumInvites,
  getCatalogSku, hydrateSubscriptions, indiaCatalog, monthMs,
  simulatePaymentStatus, splitByShares, splitCommission, validatePartnershipShares,
  type PremiumInvite, type PremiumTicket
} from '../shared/economy.ts'

test('India-price catalog matches PLAN.md prices and City Pass grants two tickets', () => {
  assert.equal(getCatalogSku('city_pass')?.priceInr, 249)
  assert.equal(getCatalogSku('city_pass')?.includedTickets, 2)
  assert.equal(getCatalogSku('premium_date')?.priceInr, 99)
  assert.equal(getCatalogSku('birthday_pkg')?.priceInr, 299)
  assert.equal(getCatalogSku('anniversary_pkg')?.priceInr, 399)
  assert.equal(getCatalogSku('luxury_wedding')?.priceInr, 799)
  assert.equal(getCatalogSku('club_mgmt')?.priceInr, 499)
  const accessories = indiaCatalog.filter(i => i.category === 'accessory')
  assert.ok(accessories.some(i => i.priceInr >= 29 && i.priceInr <= 99))
  const outfits = indiaCatalog.filter(i => i.category === 'outfit')
  assert.ok(outfits.some(i => i.priceInr >= 49 && i.priceInr <= 149))
  const furniture = indiaCatalog.filter(i => i.category === 'furniture')
  assert.ok(furniture.some(i => i.priceInr >= 79 && i.priceInr <= 299))
  const gifts = indiaCatalog.filter(i => i.category === 'gift')
  assert.ok(gifts.some(i => i.priceInr >= 29 && i.priceInr <= 149))
  assert.equal(simulatePaymentStatus('succeed'), 'paid')
  assert.equal(simulatePaymentStatus('cancel'), 'cancelled')
  assert.equal(simulatePaymentStatus('fail'), 'failed')
})

test('virtual credit ledger handles idempotency, reservations, overdraft, and daily spending limits', () => {
  const now = 1800000000000
  let w = { ...defaultWallet(), dailyLimitCredits: 100 }
  const g1 = applyLedgerTx(w, { id: '1', actionId: 'a1', kind: 'allowance', credits: 120, memo: 'allow', now })
  assert.equal(g1.ok, true)
  if (!g1.ok) return
  w = g1.wallet
  // Duplicate actionId resolves once
  const g2 = applyLedgerTx(w, { id: '2', actionId: 'a1', kind: 'allowance', credits: 120, memo: 'allow', now })
  assert.equal(g2.ok && g2.duplicate, true)
  assert.equal(g2.ok ? g2.wallet.balance : -1, 120)
  // Reserve & capture / release
  const r1 = applyLedgerTx(w, { id: '3', actionId: 'r1', kind: 'reserve', credits: 40, memo: 'hold', now })
  assert.equal(r1.ok, true)
  if (!r1.ok) return
  assert.equal(r1.wallet.balance, 80)
  assert.equal(r1.wallet.reserved, 40)
  // Spending limit blocks 70 after 40 already reserved today (40 + 70 > 100)
  const overLimit = applyLedgerTx(r1.wallet, { id: '4', actionId: 's1', kind: 'spend', credits: 70, memo: 'too much', now })
  assert.equal(overLimit.ok, false)
  // Release returns reserved funds
  const rel = applyLedgerTx(r1.wallet, { id: '5', actionId: 'rel1', kind: 'release', credits: 40, memo: 'release', now })
  assert.equal(rel.ok, true)
  if (!rel.ok) return
  assert.equal(rel.wallet.balance, 120)
  assert.equal(rel.wallet.reserved, 0)
  // Overdraft rejected
  const overdraft = applyLedgerTx(rel.wallet, { id: '6', actionId: 's2', kind: 'spend', credits: 999, memo: 'nope', now, ignoreDailyLimit: true })
  assert.equal(overdraft.ok, false)
})

test('commission split, partnership shares, ticket expiry recovery, and City Pass expiry', () => {
  assert.deepEqual(splitCommission(100), { creatorCredits: 80, cityFeeCredits: 20 })
  assert.equal(validatePartnershipShares({ a: 60, b: 40 }, ['a', 'b']), true)
  assert.equal(validatePartnershipShares({ a: 60, b: 30 }, ['a', 'b']), false)
  assert.deepEqual(splitByShares(100, { a: 60, b: 40 }), { a: 60, b: 40 })

  const now = 1800000000000
  const tickets: PremiumTicket[] = [{ id: 't1', orderId: 'o1', buyerId: 'a', source: 'city_pass', status: 'held', heldInviteId: 'i1', usedAt: null, createdAt: now }]
  const invites: PremiumInvite[] = [{ id: 'i1', ticketId: 't1', buyerId: 'a', recipientId: 'b', venueId: 'private_island', status: 'pending', createdAt: now, expiresAt: now + 1000, sessionId: null }]
  const exp = expirePremiumInvites(invites, tickets, now + 1000)
  assert.equal(exp.changed, true)
  assert.equal(exp.invites[0].status, 'expired')
  assert.equal(exp.tickets[0].status, 'available')
  assert.equal(exp.tickets[0].heldInviteId, null)

  const subs = [{ id: 's1', userId: 'a', skuId: 'city_pass' as const, orderId: 'o1', status: 'active' as const, startedAt: now, expiresAt: now + monthMs }]
  assert.ok(activeCityPass(subs, now + 1000))
  const ended = hydrateSubscriptions(subs, now + monthMs + 1)
  assert.equal(ended.changed, true)
  assert.equal(activeCityPass(ended.subs, now + monthMs + 1), null)
})
