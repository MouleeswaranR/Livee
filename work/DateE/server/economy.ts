import {
  assertSession, auth, billingStore, clock, deny, economyStore, get, marketStore,
  member, people, permitted, put, shopStore, uid
} from './store'
import { sanitizeText, weekMs } from '../shared/life'
import {
  activeCityPass, applyLedgerTx, dayMs, defaultWallet, expirePremiumInvites,
  freeCoreGuarantee, getCatalogSku, hydrateSubscriptions, indiaCatalog,
  inviteExpiryMs, marketCategories, monthMs, premiumDateVenues, simulatePaymentStatus,
  splitByShares, splitCommission, validatePartnershipShares,
  type MarketCategory, type PremiumInvite, type PremiumTicket, type PremiumVenueId,
  type SubscriptionDoc, type WalletState
} from '../shared/economy'
import {
  hasPremiumPlaceAccess, hydratePlacePasses, isValidRazorpayTestKey,
  razorpayOrderPayload, razorpaySignatureMessage, skuGrantsPlaces,
  unlockedPlaceIds, type PlacePassDoc, type PremiumPlaceId, type PremiumPlaceSkuId
} from '../shared/premiumPlaces'

type NK = nkruntime.Nakama
type TxRes<E extends object = object> = ({ ok: true } & E) | { ok: false; code?: number; message: string }

type EconomyUserDoc = WalletState & {
  version: 1
  lastAllowanceWeek: number | null
  tickets: PremiumTicket[]
  roomLayoutsUnlocked: boolean
  updatedAt: number
}

type MarketListing = {
  id: string
  creatorId: string
  creatorName: string
  title: string
  description: string
  category: MarketCategory
  priceCredits: number
  rightsConfirmed: boolean
  rightsNote: string
  status: 'pending' | 'approved' | 'declined'
  reviewReason: string
  salesCount: number
  createdAt: number
  reviewedAt: number | null
}

type SaleRecord = {
  id: string
  actionId: string
  listingId: string
  title: string
  category: MarketCategory
  buyerId: string
  creatorId: string
  priceCredits: number
  creatorCredits: number
  cityFeeCredits: number
  at: number
}

type MarketState = {
  version: 1
  listings: MarketListing[]
  sales: SaleRecord[]
}

type ShopService = { id: string; title: string; priceCredits: number; bookings: number }
type PropertyUpgrade = { id: string; title: string; costCredits: number; buyerId: string; shares: Record<string, number>; at: number }
type ShopDoc = {
  id: string
  ownerId: string
  name: string
  summary: string
  upgradedStorefront: boolean
  storefrontBuyerId: string | null
  partners: string[]
  shares: Record<string, number>
  services: ShopService[]
  upgrades: PropertyUpgrade[]
  revenueCredits: number
  createdAt: number
}
type ShopState = { version: 1; shops: ShopDoc[] }

type OrderDoc = {
  id: string
  userId: string
  skuId: string
  itemName: string
  amountInr: number
  status: 'paid' | 'cancelled' | 'failed' | 'refunded'
  providerEventId: string
  provider?: 'simulated' | 'razorpay_test_api' | 'razorpay_local_sandbox'
  razorpayOrderId?: string
  razorpayPaymentId?: string
  ticketIds: string[]
  createdAt: number
  updatedAt: number
}
type PendingRazorpayOrder = {
  orderId: string
  userId: string
  skuId: string
  itemName: string
  amountInr: number
  amountPaise: number
  currency: 'INR'
  mode: 'razorpay_test_api' | 'razorpay_local_sandbox'
  status: 'created' | 'paid'
  createdAt: number
}
type BillingState = {
  version: 1
  orders: OrderDoc[]
  processedEvents: Record<string, string>
  subscriptions: SubscriptionDoc[]
  invites: PremiumInvite[]
  placePasses: PlacePassDoc[]
  pendingRazorpayOrders: PendingRazorpayOrder[]
}

function bytesToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    const h = bytes[i].toString(16)
    out += h.length === 1 ? '0' + h : h
  }
  return out
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

function razorpayConfig(ctx: nkruntime.Context): {
  mode: 'razorpay_test_api' | 'razorpay_local_sandbox'
  keyId: string
  secret: string
} {
  const keyId = (ctx.env.DATEE_RAZORPAY_KEY_ID || '').trim()
  const keySecret = (ctx.env.DATEE_RAZORPAY_KEY_SECRET || '').trim()
  if (keyId.startsWith('rzp_live_')) {
    throw { code: 7, message: 'Live Razorpay keys are blocked. Use rzp_test_ keys only.' }
  }
  if (keyId && keySecret && isValidRazorpayTestKey(keyId)) {
    return { mode: 'razorpay_test_api', keyId, secret: keySecret }
  }
  if (keyId && !isValidRazorpayTestKey(keyId)) {
    throw { code: 3, message: 'Invalid Razorpay test key format (expected rzp_test_...).' }
  }
  const fallback = (ctx.env.DATEE_RAZORPAY_WEBHOOK_SECRET || ctx.env.DATEE_WEBHOOK_SECRET || '').trim()
  return {
    mode: 'razorpay_local_sandbox',
    keyId: '',
    secret: fallback || 'datee-local-razorpay-test-secret'
  }
}

function emptyEconomy(now: number): EconomyUserDoc {
  return {
    version: 1,
    ...defaultWallet(),
    lastAllowanceWeek: null,
    tickets: [],
    roomLayoutsUnlocked: false,
    updatedAt: now
  }
}

function readEconomy(nk: NK, userId: string, now: number): { value: EconomyUserDoc; version: string } {
  const row = get(nk, economyStore, userId)
  if (!row) return { value: emptyEconomy(now), version: '*' }
  const raw = row.value as Partial<EconomyUserDoc>
  return {
    value: {
      ...emptyEconomy(now),
      ...raw,
      ledger: Array.isArray(raw.ledger) ? raw.ledger : [],
      inventory: Array.isArray(raw.inventory) ? raw.inventory : [],
      tickets: Array.isArray(raw.tickets) ? raw.tickets : []
    },
    version: row.version
  }
}

function updateEconomy<T>(
  nk: NK,
  userId: string,
  now: number,
  fn: (doc: EconomyUserDoc) => { doc: EconomyUserDoc; result: T; write?: boolean }
): T {
  for (let i = 0; i < 8; i++) {
    const cur = readEconomy(nk, userId, now)
    const { doc, result, write = true } = fn(cur.value)
    if (!write) return result
    try {
      nk.storageWrite([put(economyStore, userId, { ...doc, updatedAt: now }, cur.version)])
      return result
    } catch { /* optimistic concurrency retry */ }
  }
  throw { code: 6, message: 'Wallet updated concurrently. Retry.' }
}

function readMarket(nk: NK): { value: MarketState; version: string } {
  const row = get(nk, marketStore, 'state')
  if (!row) return { value: { version: 1, listings: [], sales: [] }, version: '*' }
  const raw = row.value as Partial<MarketState>
  return {
    value: { version: 1, listings: raw.listings || [], sales: raw.sales || [] },
    version: row.version
  }
}

function updateMarket<T>(nk: NK, fn: (s: MarketState) => { state: MarketState; result: T; write?: boolean }): T {
  for (let i = 0; i < 8; i++) {
    const cur = readMarket(nk)
    const { state, result, write = true } = fn(cur.value)
    if (!write) return result
    try {
      nk.storageWrite([put(marketStore, 'state', state, cur.version)])
      return result
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Marketplace updated concurrently. Retry.' }
}

function readShops(nk: NK): { value: ShopState; version: string } {
  const row = get(nk, shopStore, 'state')
  if (!row) return { value: { version: 1, shops: [] }, version: '*' }
  return { value: { version: 1, shops: (row.value as ShopState).shops || [] }, version: row.version }
}

function updateShops<T>(nk: NK, fn: (s: ShopState) => { state: ShopState; result: T; write?: boolean }): T {
  for (let i = 0; i < 8; i++) {
    const cur = readShops(nk)
    const { state, result, write = true } = fn(cur.value)
    if (!write) return result
    try {
      nk.storageWrite([put(shopStore, 'state', state, cur.version)])
      return result
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Shops updated concurrently. Retry.' }
}

function readBilling(nk: NK): { value: BillingState; version: string } {
  const row = get(nk, billingStore, 'state')
  if (!row) return { value: { version: 1, orders: [], processedEvents: {}, subscriptions: [], invites: [], placePasses: [], pendingRazorpayOrders: [] }, version: '*' }
  const raw = row.value as Partial<BillingState>
  return {
    value: {
      version: 1,
      orders: raw.orders || [],
      processedEvents: raw.processedEvents || {},
      subscriptions: raw.subscriptions || [],
      invites: raw.invites || [],
      placePasses: Array.isArray(raw.placePasses) ? raw.placePasses : [],
      pendingRazorpayOrders: Array.isArray(raw.pendingRazorpayOrders) ? raw.pendingRazorpayOrders : []
    },
    version: row.version
  }
}

export function hasUserPlaceAccess(nk: NK, userId: string, placeId: PremiumPlaceId, now: number): boolean {
  const b = readBilling(nk).value
  const myPasses = b.placePasses.filter(p => p.userId === userId)
  const mySubs = b.subscriptions.filter(s => s.userId === userId)
  return hasPremiumPlaceAccess(placeId, myPasses, mySubs, now)
}

export function userUnlockedPlaces(nk: NK, userId: string, now: number): PremiumPlaceId[] {
  const b = readBilling(nk).value
  const myPasses = b.placePasses.filter(p => p.userId === userId)
  const mySubs = b.subscriptions.filter(s => s.userId === userId)
  return unlockedPlaceIds(myPasses, mySubs, now)
}

function updateBilling<T>(nk: NK, fn: (s: BillingState) => { state: BillingState; result: T; write?: boolean }): T {
  for (let i = 0; i < 8; i++) {
    const cur = readBilling(nk)
    const { state, result, write = true } = fn(cur.value)
    if (!write) return result
    try {
      nk.storageWrite([put(billingStore, 'state', state, cur.version)])
      return result
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Billing state updated concurrently. Retry.' }
}

function nameOf(nk: NK, id: string): string {
  const r = get(nk, people, id)?.value as { profile?: { name?: string } } | undefined
  return r?.profile?.name || 'Resident'
}

function isMod(nk: NK, id: string): boolean {
  return !!get(nk, auth, 'moderator-' + id)
}

function makeId(nk: NK, prefix: string): string {
  return prefix + '-' + nk.uuidv4().slice(0, 12)
}

function dailyInrSpent(orders: readonly OrderDoc[], userId: string, now: number): number {
  const start = Math.floor(now / dayMs) * dayMs
  let total = 0
  for (const o of orders) {
    if (o.userId === userId && o.status === 'paid' && o.createdAt >= start) total += o.amountInr
  }
  return total
}

function syncUserExpiries(nk: NK, userId: string, now: number) {
  const released = updateBilling<Array<{ buyerId: string; ticketId: string; inviteId: string }>>(nk, b => {
    const subRes = hydrateSubscriptions(b.subscriptions, now)
    const passRes = hydratePlacePasses(b.placePasses, now)
    const invRes = expirePremiumInvites(b.invites, [], now)
    const byBuyer: Array<{ buyerId: string; ticketId: string; inviteId: string }> = []
    for (const inv of invRes.invites) {
      if (inv.status === 'expired' && (invRes.changed || inv.buyerId === userId)) {
        byBuyer.push({ buyerId: inv.buyerId, ticketId: inv.ticketId, inviteId: inv.id })
      }
    }
    const nextState: BillingState = { ...b, subscriptions: subRes.subs, placePasses: passRes.passes, invites: invRes.invites }
    return { state: nextState, result: byBuyer, write: subRes.changed || passRes.changed || invRes.changed }
  })
  const grouped: Record<string, Record<string, string>> = {}
  for (const r of released) {
    if (!grouped[r.buyerId]) grouped[r.buyerId] = {}
    grouped[r.buyerId][r.ticketId] = r.inviteId
  }
  for (const buyerId of Object.keys(grouped)) {
    const map = grouped[buyerId]
    updateEconomy(nk, buyerId, now, doc => {
      let changed = false
      const nextTickets = doc.tickets.map(t => {
        if (t.status === 'held' && map[t.id] && t.heldInviteId === map[t.id]) {
          changed = true
          return { ...t, status: 'available' as const, heldInviteId: null }
        }
        return t
      })
      return { doc: changed ? { ...doc, tickets: nextTickets } : doc, result: changed, write: changed }
    })
  }
}

export const economy: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)

  if (req.action === 'snapshot') {
    syncUserExpiries(nk, me, now)
    const wallet = readEconomy(nk, me, now).value
    const market = readMarket(nk).value
    const shops = readShops(nk).value.shops
    const billing = readBilling(nk).value
    const mod = isMod(nk, me)
    const mySubs = billing.subscriptions.filter(s => s.userId === me)
    const myPasses = billing.placePasses.filter(p => p.userId === me)
    const rzp = razorpayConfig(ctx)
    // Release any expired tickets belonging to this user on snapshot as well.
    const expiredForMe = billing.invites.filter(i => i.buyerId === me && i.status === 'expired')
    const syncedTickets = wallet.tickets.map(t => {
      const exp = expiredForMe.find(i => i.ticketId === t.id && i.id === t.heldInviteId)
      return exp && t.status === 'held' ? { ...t, status: 'available' as const, heldInviteId: null } : t
    })
    return JSON.stringify({
      freeCoreGuarantee,
      razorpayMode: rzp.mode,
      razorpayKeyId: rzp.mode === 'razorpay_test_api' ? rzp.keyId : '',
      unlockedPlaces: unlockedPlaceIds(myPasses, mySubs, now),
      placePasses: myPasses,
      wallet: {
        balance: wallet.balance,
        reserved: wallet.reserved,
        dailyLimitCredits: wallet.dailyLimitCredits,
        dailyLimitInr: wallet.dailyLimitInr,
        ledger: wallet.ledger,
        inventory: wallet.inventory,
        roomLayoutsUnlocked: wallet.roomLayoutsUnlocked
      },
      tickets: syncedTickets,
      subscriptions: mySubs,
      cityPassActive: !!activeCityPass(mySubs, now),
      orders: billing.orders.filter(o => o.userId === me),
      invites: billing.invites
        .filter(i => i.buyerId === me || i.recipientId === me)
        .map(i => ({ ...i, buyerName: nameOf(nk, i.buyerId), recipientName: nameOf(nk, i.recipientId) })),
      catalog: indiaCatalog,
      premiumVenues: premiumDateVenues,
      listings: market.listings.filter(l => l.status === 'approved' || l.creatorId === me),
      pendingListings: mod ? market.listings.filter(l => l.status === 'pending') : [],
      sales: market.sales.filter(s => s.buyerId === me || s.creatorId === me || mod),
      shops: shops.map(s => ({
        ...s,
        ownerName: nameOf(nk, s.ownerId),
        partnerNames: s.partners.map(id => ({ id, name: nameOf(nk, id), share: s.shares[id] || 0 }))
      })),
      isModerator: mod
    })
  }

  // Explicitly block cross-account reads of private economy records.
  if (req.action === 'readPrivate' && req.userId && req.userId !== me) deny()

  if (req.action === 'allowance' || req.action === 'earn') {
    const actionId = sanitizeText(req.clientActionId, 64) || makeId(nk, 'act')
    if (req.action === 'allowance') {
      const thisWeek = Math.floor(now / weekMs)
      const out = updateEconomy<TxRes<{ duplicate: boolean; balance: number; entry: unknown }>>(nk, me, now, doc => {
        const dup = doc.ledger.find(e => e.actionId === actionId)
        if (dup) return { doc, result: { ok: true, duplicate: true, balance: doc.balance, entry: dup }, write: false }
        if (doc.lastAllowanceWeek === thisWeek) {
          return { doc, result: { ok: false, message: 'Weekly allowance already claimed.' }, write: false }
        }
        const tx = applyLedgerTx(doc, {
          id: makeId(nk, 'led'),
          actionId,
          kind: 'allowance',
          credits: 120,
          memo: 'Free weekly virtual credit allowance',
          now
        })
        if (!tx.ok) return { doc, result: { ok: false, message: tx.error }, write: false }
        return {
          doc: { ...doc, ...tx.wallet, lastAllowanceWeek: thisWeek },
          result: { ok: true, duplicate: tx.duplicate, balance: tx.wallet.balance, entry: tx.entry }
        }
      })
      if (!out.ok) throw { code: 6, message: out.message }
      return JSON.stringify(out)
    }
    const shiftCredits = Math.max(10, Math.min(200, Math.floor(Number(req.credits) || 50)))
    const memo = sanitizeText(req.memo, 80) || 'Earned from resident career shift'
    const out = updateEconomy<TxRes<{ duplicate: boolean; balance: number; entry: unknown }>>(nk, me, now, doc => {
      const tx = applyLedgerTx(doc, { id: makeId(nk, 'led'), actionId, kind: 'earn', credits: shiftCredits, memo, now })
      if (!tx.ok) return { doc, result: { ok: false, message: tx.error }, write: false }
      return { doc: { ...doc, ...tx.wallet }, result: { ok: true, duplicate: tx.duplicate, balance: tx.wallet.balance, entry: tx.entry } }
    })
    if (!out.ok) throw { code: 3, message: out.message }
    return JSON.stringify(out)
  }

  if (req.action === 'setLimit') {
    const cr = Math.floor(Number(req.dailyLimitCredits))
    const inr = Math.floor(Number(req.dailyLimitInr))
    if (!Number.isFinite(cr) || cr < 50 || cr > 50000 || !Number.isFinite(inr) || inr < 100 || inr > 50000) {
      throw { code: 3, message: 'Spending limits must be between 50–50,000 credits and ₹100–₹50,000.' }
    }
    const next = updateEconomy(nk, me, now, doc => ({
      doc: { ...doc, dailyLimitCredits: cr, dailyLimitInr: inr },
      result: { dailyLimitCredits: cr, dailyLimitInr: inr }
    }))
    return JSON.stringify(next)
  }

  if (req.action === 'walletTx') {
    const kind = req.kind as 'spend' | 'reserve' | 'capture' | 'release'
    if (!['spend', 'reserve', 'capture', 'release'].includes(kind)) throw { code: 3, message: 'Invalid wallet operation.' }
    const actionId = sanitizeText(req.clientActionId, 64)
    if (!actionId) throw { code: 3, message: 'clientActionId is required.' }
    const out = updateEconomy<TxRes<{ duplicate: boolean; balance: number; reserved: number; entry: unknown }>>(nk, me, now, doc => {
      const tx = applyLedgerTx(doc, {
        id: makeId(nk, 'led'),
        actionId,
        kind,
        credits: Number(req.credits),
        memo: sanitizeText(req.memo, 100) || `Wallet ${kind}`,
        relatedId: sanitizeText(req.relatedId, 64) || undefined,
        now
      })
      if (!tx.ok) return { doc, result: { ok: false, message: tx.error }, write: false }
      return {
        doc: { ...doc, ...tx.wallet },
        result: { ok: true, duplicate: tx.duplicate, balance: tx.wallet.balance, reserved: tx.wallet.reserved, entry: tx.entry }
      }
    })
    if (!out.ok) throw { code: 3, message: out.message }
    return JSON.stringify(out)
  }

  if (req.action === 'reverseTx') {
    const entryId = sanitizeText(req.entryId, 64)
    const out = updateEconomy<TxRes<{ duplicate: boolean; balance: number }>>(nk, me, now, doc => {
      const idx = doc.ledger.findIndex(e => e.id === entryId)
      if (idx < 0) return { doc, result: { ok: false, code: 5, message: 'Transaction not found.' }, write: false }
      const target = doc.ledger[idx]
      if (target.reversed) return { doc, result: { ok: true, duplicate: true, balance: doc.balance }, write: false }
      if (target.kind !== 'spend' || target.amount >= 0) {
        return { doc, result: { ok: false, code: 3, message: 'Only direct credit spend entries can be reversed.' }, write: false }
      }
      const nextLedger = doc.ledger.map((e, i) => (i === idx ? { ...e, reversed: true } : e))
      const tx = applyLedgerTx({ ...doc, ledger: nextLedger }, {
        id: makeId(nk, 'led'),
        actionId: 'rev-' + entryId,
        kind: 'reversal',
        credits: -target.amount,
        memo: `Reversed: ${target.memo}`,
        relatedId: entryId,
        now
      })
      if (!tx.ok) return { doc, result: { ok: false, code: 3, message: tx.error }, write: false }
      return { doc: { ...doc, ...tx.wallet }, result: { ok: true, duplicate: tx.duplicate, balance: tx.wallet.balance } }
    })
    if (!out.ok) throw { code: out.code || 3, message: out.message }
    return JSON.stringify(out)
  }

  if (req.action === 'submitListing') {
    const title = sanitizeText(req.title, 60)
    const description = sanitizeText(req.description, 200)
    const rightsNote = sanitizeText(req.rightsNote, 160)
    const category = req.category as MarketCategory
    const price = Math.floor(Number(req.priceCredits))
    if (!title || !marketCategories.includes(category) || !Number.isFinite(price) || price < 5 || price > 2000) {
      throw { code: 3, message: 'Provide a title, valid category, and price (5–2,000 credits).' }
    }
    if (req.rightsConfirmed !== true || !rightsNote) {
      throw { code: 3, message: 'Confirm rights ownership and include a short rights note.' }
    }
    const listing: MarketListing = {
      id: makeId(nk, 'lst'),
      creatorId: me,
      creatorName: nameOf(nk, me),
      title,
      description,
      category,
      priceCredits: price,
      rightsConfirmed: true,
      rightsNote,
      status: 'pending',
      reviewReason: '',
      salesCount: 0,
      createdAt: now,
      reviewedAt: null
    }
    updateMarket(nk, s => ({ state: { ...s, listings: [listing, ...s.listings] }, result: listing }))
    return JSON.stringify({ listing })
  }

  if (req.action === 'reviewListing') {
    if (!isMod(nk, me)) deny()
    const id = sanitizeText(req.listingId, 64)
    const decision = req.decision === 'approve' ? 'approved' : req.decision === 'decline' ? 'declined' : null
    if (!decision) throw { code: 3, message: 'Decision must be approve or decline.' }
    const reason = sanitizeText(req.reason, 140)
    const updated = updateMarket<MarketListing | null>(nk, s => {
      const idx = s.listings.findIndex(l => l.id === id)
      if (idx < 0) return { state: s, result: null, write: false }
      const next = { ...s.listings[idx], status: decision as 'approved' | 'declined', reviewReason: reason, reviewedAt: now }
      const listings = s.listings.map((l, i) => (i === idx ? next : l))
      return { state: { ...s, listings }, result: next }
    })
    if (!updated) throw { code: 5, message: 'Listing not found.' }
    return JSON.stringify({ listing: updated })
  }

  if (req.action === 'buyListing') {
    const listingId = sanitizeText(req.listingId, 64)
    const actionId = sanitizeText(req.clientActionId, 64) || makeId(nk, 'buy')
    const snapMarket = readMarket(nk).value
    const priorSale = snapMarket.sales.find(s => s.actionId === actionId && s.buyerId === me)
    if (priorSale) {
      return JSON.stringify({ duplicate: true, sale: priorSale, balance: readEconomy(nk, me, now).value.balance })
    }
    const listing = snapMarket.listings.find(l => l.id === listingId)
    if (!listing || listing.status !== 'approved') throw { code: 5, message: 'Listing is unavailable.' }
    if (listing.creatorId === me) throw { code: 3, message: 'You already own your submitted creation.' }
    const { creatorCredits, cityFeeCredits } = splitCommission(listing.priceCredits)
    const debit = updateEconomy<TxRes<{ duplicate: boolean; balance: number }>>(nk, me, now, doc => {
      const tx = applyLedgerTx(doc, {
        id: makeId(nk, 'led'),
        actionId,
        kind: 'spend',
        credits: listing.priceCredits,
        memo: `Purchased ${listing.title}`,
        relatedId: listing.id,
        now
      })
      if (!tx.ok) return { doc, result: { ok: false, message: tx.error }, write: false }
      const inv = tx.duplicate ? doc.inventory : [
        {
          id: makeId(nk, 'inv'),
          source: 'creator' as const,
          title: listing.title,
          category: listing.category,
          buyerId: me,
          ownerId: me,
          listingId: listing.id,
          acquiredAt: now
        },
        ...doc.inventory
      ]
      return { doc: { ...doc, ...tx.wallet, inventory: inv }, result: { ok: true, duplicate: tx.duplicate, balance: tx.wallet.balance } }
    })
    if (!debit.ok) throw { code: 3, message: debit.message }
    if (debit.duplicate) return JSON.stringify({ duplicate: true, balance: debit.balance })

    // Credit creator commission atomically & idempotently under the same actionId.
    updateEconomy(nk, listing.creatorId, now, cdoc => {
      const tx = applyLedgerTx(cdoc, {
        id: makeId(nk, 'led'),
        actionId: 'comm-' + actionId,
        kind: 'commission',
        credits: creatorCredits,
        memo: `Creator sale: ${listing.title} (80% share)`,
        relatedId: listing.id,
        now
      })
      return tx.ok ? { doc: { ...cdoc, ...tx.wallet }, result: true } : { doc: cdoc, result: false, write: false }
    })

    const sale: SaleRecord = {
      id: makeId(nk, 'sale'),
      actionId,
      listingId: listing.id,
      title: listing.title,
      category: listing.category,
      buyerId: me,
      creatorId: listing.creatorId,
      priceCredits: listing.priceCredits,
      creatorCredits,
      cityFeeCredits,
      at: now
    }
    updateMarket(nk, s => ({
      state: {
        ...s,
        listings: s.listings.map(l => (l.id === listing.id ? { ...l, salesCount: l.salesCount + 1 } : l)),
        sales: [sale, ...s.sales].slice(0, 200)
      },
      result: sale
    }))
    return JSON.stringify({ duplicate: false, sale, balance: debit.balance })
  }

  if (req.action === 'openShop') {
    const name = sanitizeText(req.name, 50)
    const summary = sanitizeText(req.summary, 160)
    if (!name) throw { code: 3, message: 'Provide a shop name.' }
    const upgrade = req.upgradeStorefront === true
    if (upgrade) {
      const paid = updateEconomy<TxRes>(nk, me, now, doc => {
        const tx = applyLedgerTx(doc, {
          id: makeId(nk, 'led'),
          actionId: sanitizeText(req.clientActionId, 64) || makeId(nk, 'up'),
          kind: 'spend',
          credits: 60,
          memo: `Optional storefront upgrade: ${name}`,
          now
        })
        if (!tx.ok) return { doc, result: { ok: false, message: tx.error }, write: false }
        return { doc: { ...doc, ...tx.wallet }, result: { ok: true } }
      })
      if (!paid.ok) throw { code: 3, message: paid.message }
    }
    const shop: ShopDoc = {
      id: makeId(nk, 'shop'),
      ownerId: me,
      name,
      summary,
      upgradedStorefront: upgrade,
      storefrontBuyerId: upgrade ? me : null,
      partners: [me],
      shares: { [me]: 100 },
      services: [],
      upgrades: [],
      revenueCredits: 0,
      createdAt: now
    }
    updateShops(nk, s => ({ state: { ...s, shops: [shop, ...s.shops] }, result: shop }))
    return JSON.stringify({ shop })
  }

  if (req.action === 'setPartnership') {
    const shopId = sanitizeText(req.shopId, 64)
    const shares = (req.shares && typeof req.shares === 'object' ? req.shares : {}) as Record<string, number>
    const partnerIds = Object.keys(shares)
    for (const pid of partnerIds) {
      if (!uid(pid) || (pid !== me && !permitted(nk, me, pid))) deny()
    }
    if (!validatePartnershipShares(shares, partnerIds)) {
      throw { code: 3, message: 'Ownership shares must be positive whole numbers summing to 100.' }
    }
    const updated = updateShops<ShopDoc | null>(nk, s => {
      const idx = s.shops.findIndex(sh => sh.id === shopId)
      if (idx < 0 || s.shops[idx].ownerId !== me) return { state: s, result: null, write: false }
      const next = { ...s.shops[idx], partners: partnerIds, shares }
      return { state: { ...s, shops: s.shops.map((sh, i) => (i === idx ? next : sh)) }, result: next }
    })
    if (!updated) deny()
    return JSON.stringify({ shop: updated })
  }

  if (req.action === 'addService') {
    const shopId = sanitizeText(req.shopId, 64)
    const title = sanitizeText(req.title, 60)
    const price = Math.floor(Number(req.priceCredits))
    if (!title || !Number.isFinite(price) || price < 5 || price > 1000) {
      throw { code: 3, message: 'Enter a service title and price (5–1,000 credits).' }
    }
    const updated = updateShops<ShopDoc | null>(nk, s => {
      const idx = s.shops.findIndex(sh => sh.id === shopId)
      if (idx < 0 || !s.shops[idx].partners.includes(me)) return { state: s, result: null, write: false }
      const svc: ShopService = { id: makeId(nk, 'svc'), title, priceCredits: price, bookings: 0 }
      const next = { ...s.shops[idx], services: [svc, ...s.shops[idx].services] }
      return { state: { ...s, shops: s.shops.map((sh, i) => (i === idx ? next : sh)) }, result: next }
    })
    if (!updated) deny()
    return JSON.stringify({ shop: updated })
  }

  if (req.action === 'bookService') {
    const shopId = sanitizeText(req.shopId, 64)
    const serviceId = sanitizeText(req.serviceId, 64)
    const actionId = sanitizeText(req.clientActionId, 64) || makeId(nk, 'bk')
    const shop = readShops(nk).value.shops.find(sh => sh.id === shopId)
    const svc = shop?.services.find(x => x.id === serviceId)
    if (!shop || !svc) throw { code: 5, message: 'Service not found.' }
    const paid = updateEconomy<TxRes<{ duplicate: boolean; balance: number }>>(nk, me, now, doc => {
      const tx = applyLedgerTx(doc, {
        id: makeId(nk, 'led'),
        actionId,
        kind: 'spend',
        credits: svc.priceCredits,
        memo: `Booked service: ${svc.title} (${shop.name})`,
        relatedId: svc.id,
        now
      })
      if (!tx.ok) return { doc, result: { ok: false, message: tx.error }, write: false }
      return { doc: { ...doc, ...tx.wallet }, result: { ok: true, duplicate: tx.duplicate, balance: tx.wallet.balance } }
    })
    if (!paid.ok) throw { code: 3, message: paid.message }
    if (!paid.duplicate) {
      const split = splitByShares(svc.priceCredits, shop.shares)
      for (const pid of Object.keys(split)) {
        if (split[pid] > 0) {
          updateEconomy(nk, pid, now, pd => {
            const tx = applyLedgerTx(pd, {
              id: makeId(nk, 'led'),
              actionId: `sh-${actionId}-${pid}`,
              kind: 'earn',
              credits: split[pid],
              memo: `Shop revenue (${shop.shares[pid]}%): ${svc.title}`,
              relatedId: shop.id,
              now
            })
            return tx.ok ? { doc: { ...pd, ...tx.wallet }, result: true } : { doc: pd, result: false, write: false }
          })
        }
      }
      updateShops(nk, s => ({
        state: {
          ...s,
          shops: s.shops.map(sh =>
            sh.id === shopId
              ? {
                ...sh,
                revenueCredits: sh.revenueCredits + svc.priceCredits,
                services: sh.services.map(x => (x.id === serviceId ? { ...x, bookings: x.bookings + 1 } : x))
              }
              : sh
          )
        },
        result: true
      }))
    }
    return JSON.stringify(paid)
  }

  if (req.action === 'addPropertyUpgrade') {
    const shopId = sanitizeText(req.shopId, 64)
    const title = sanitizeText(req.title, 60)
    const cost = Math.floor(Number(req.costCredits))
    if (!title || !Number.isFinite(cost) || cost < 10 || cost > 1000) throw { code: 3, message: 'Invalid upgrade details.' }
    const shop = readShops(nk).value.shops.find(sh => sh.id === shopId)
    if (!shop || !shop.partners.includes(me)) deny()
    const paid = updateEconomy<TxRes<{ duplicate: boolean }>>(nk, me, now, doc => {
      const tx = applyLedgerTx(doc, {
        id: makeId(nk, 'led'),
        actionId: sanitizeText(req.clientActionId, 64) || makeId(nk, 'upg'),
        kind: 'spend',
        credits: cost,
        memo: `Property upgrade: ${title}`,
        relatedId: shop.id,
        now
      })
      if (!tx.ok) return { doc, result: { ok: false, message: tx.error }, write: false }
      return { doc: { ...doc, ...tx.wallet }, result: { ok: true, duplicate: tx.duplicate } }
    })
    if (!paid.ok) throw { code: 3, message: paid.message }
    if (!paid.duplicate) {
      updateShops(nk, s => ({
        state: {
          ...s,
          shops: s.shops.map(sh =>
            sh.id === shopId
              ? {
                ...sh,
                upgrades: [
                  { id: makeId(nk, 'upg'), title, costCredits: cost, buyerId: me, shares: { ...sh.shares }, at: now },
                  ...sh.upgrades
                ]
              }
              : sh
          )
        },
        result: true
      }))
    }
    return JSON.stringify({ ok: true, duplicate: paid.duplicate })
  }

  if (req.action === 'createRazorpayTestOrder') {
    const skuId = sanitizeText(req.skuId, 48)
    const sku = getCatalogSku(skuId)
    if (!sku) throw { code: 3, message: 'Unknown catalog item.' }
    const rzp = razorpayConfig(ctx)
    const userLimit = readEconomy(nk, me, now).value.dailyLimitInr
    const curOrders = readBilling(nk).value.orders
    if (dailyInrSpent(curOrders, me, now) + sku.priceInr > userLimit) {
      throw { code: 3, message: 'Daily test ₹ spending limit reached.' }
    }
    const receipt = 'dt-' + nk.uuidv4().slice(0, 12)
    const orderReq = razorpayOrderPayload(sku.priceInr, receipt)
    let orderId = 'order_test_' + nk.uuidv4().replace(/-/g, '').slice(0, 14)
    if (rzp.mode === 'razorpay_test_api') {
      const authHeader = 'Basic ' + nk.base64Encode(`${rzp.keyId}:${rzp.secret}`)
      const httpRes = nk.httpRequest(
        'https://api.razorpay.com/v1/orders',
        'post',
        { Authorization: authHeader, 'Content-Type': 'application/json' },
        JSON.stringify(orderReq),
        10000
      )
      if (httpRes.code < 200 || httpRes.code >= 300) {
        throw { code: 14, message: 'Razorpay test API order creation failed.' }
      }
      const created = JSON.parse(httpRes.body || '{}') as { id?: string }
      if (!created.id) throw { code: 14, message: 'Razorpay test API returned no order ID.' }
      orderId = created.id
    }
    const pending: PendingRazorpayOrder = {
      orderId,
      userId: me,
      skuId: sku.id,
      itemName: sku.name,
      amountInr: sku.priceInr,
      amountPaise: orderReq.amount,
      currency: 'INR',
      mode: rzp.mode,
      status: 'created',
      createdAt: now
    }
    updateBilling(nk, b => ({
      state: { ...b, pendingRazorpayOrders: [pending, ...b.pendingRazorpayOrders].slice(0, 300) },
      result: pending
    }))
    return JSON.stringify({
      orderId,
      skuId: sku.id,
      itemName: sku.name,
      amountInr: sku.priceInr,
      amountPaise: orderReq.amount,
      currency: 'INR',
      mode: rzp.mode,
      keyId: rzp.mode === 'razorpay_test_api' ? rzp.keyId : ''
    })
  }

  if (req.action === 'signRazorpayLocalTest') {
    const rzp = razorpayConfig(ctx)
    if (rzp.mode !== 'razorpay_local_sandbox' || ctx.env.DATEE_MODE === 'pilot') deny()
    const orderId = sanitizeText(req.orderId, 80)
    if (!orderId) throw { code: 3, message: 'orderId required.' }
    const pending = readBilling(nk).value.pendingRazorpayOrders.find(o => o.orderId === orderId)
    if (!pending || pending.userId !== me || pending.mode !== 'razorpay_local_sandbox') deny()
    const paymentId = sanitizeText(req.paymentId, 80) || ('pay_test_' + nk.uuidv4().replace(/-/g, '').slice(0, 14))
    const sig = bytesToHex(nk.hmacSha256Hash(razorpaySignatureMessage(orderId, paymentId), rzp.secret))
    return JSON.stringify({ orderId, paymentId, signature: sig })
  }

  if (req.action === 'confirmRazorpayTestPayment') {
    const rzp = razorpayConfig(ctx)
    const orderId = sanitizeText(req.orderId, 80)
    const paymentId = sanitizeText(req.paymentId, 80)
    const providedSig = sanitizeText(req.signature, 128).toLowerCase()
    if (!orderId || !paymentId || !providedSig) deny()
    const expectedSig = bytesToHex(nk.hmacSha256Hash(razorpaySignatureMessage(orderId, paymentId), rzp.secret))
    if (!timingSafeHexEqual(providedSig, expectedSig)) deny()

    const userLimit = readEconomy(nk, me, now).value.dailyLimitInr
    const processed = updateBilling<TxRes<{ duplicate: boolean; order: OrderDoc; unlockedPlaces: PremiumPlaceId[] }>>(nk, b => {
      const pendingIdx = b.pendingRazorpayOrders.findIndex(o => o.orderId === orderId)
      if (pendingIdx < 0) return { state: b, result: { ok: false, code: 7, message: 'Order unavailable.' }, write: false }
      const pending = b.pendingRazorpayOrders[pendingIdx]
      if (pending.userId !== me) return { state: b, result: { ok: false, code: 7, message: 'Order unavailable.' }, write: false }
      const evtKey = `rzp:${orderId}`
      const priorOrderId = b.processedEvents[evtKey]
      if (priorOrderId) {
        const existing = b.orders.find(o => o.id === priorOrderId)!
        const myPasses = b.placePasses.filter(p => p.userId === me)
        const mySubs = b.subscriptions.filter(s => s.userId === me)
        return {
          state: b,
          result: { ok: true, duplicate: true, order: existing, unlockedPlaces: unlockedPlaceIds(myPasses, mySubs, now) },
          write: false
        }
      }
      const sku = getCatalogSku(pending.skuId)
      if (!sku) return { state: b, result: { ok: false, code: 3, message: 'Unknown catalog item.' }, write: false }
      if (dailyInrSpent(b.orders, me, now) + sku.priceInr > userLimit) {
        return { state: b, result: { ok: false, code: 3, message: 'Daily test ₹ spending limit reached.' }, write: false }
      }
      const newOrderId = makeId(nk, 'ord')
      const ticketIds: string[] = []
      const subs = [...b.subscriptions]
      const placePasses = [...b.placePasses]
      if (sku.includedTickets) {
        for (let i = 0; i < sku.includedTickets; i++) ticketIds.push(makeId(nk, 'tkt'))
      }
      if (sku.id === 'city_pass' || sku.id === 'club_mgmt') {
        subs.unshift({
          id: makeId(nk, 'sub'),
          userId: me,
          skuId: sku.id,
          orderId: newOrderId,
          status: 'active',
          startedAt: now,
          expiresAt: now + monthMs
        })
      }
      const places = skuGrantsPlaces(sku.id)
      if (places.length) {
        placePasses.unshift({
          id: makeId(nk, 'pass'),
          userId: me,
          skuId: sku.id as PremiumPlaceSkuId,
          placeIds: places,
          orderId: newOrderId,
          status: 'active',
          startedAt: now,
          expiresAt: now + monthMs
        })
      }
      const order: OrderDoc = {
        id: newOrderId,
        userId: me,
        skuId: sku.id,
        itemName: sku.name,
        amountInr: sku.priceInr,
        status: 'paid',
        providerEventId: evtKey,
        provider: pending.mode,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        ticketIds,
        createdAt: now,
        updatedAt: now
      }
      const nextPending = b.pendingRazorpayOrders.map((p, i) => (i === pendingIdx ? { ...p, status: 'paid' as const } : p))
      const myPasses = placePasses.filter(p => p.userId === me)
      const mySubs = subs.filter(s => s.userId === me)
      return {
        state: {
          ...b,
          orders: [order, ...b.orders],
          processedEvents: { ...b.processedEvents, [evtKey]: newOrderId },
          subscriptions: subs,
          placePasses,
          pendingRazorpayOrders: nextPending
        },
        result: { ok: true, duplicate: false, order, unlockedPlaces: unlockedPlaceIds(myPasses, mySubs, now) }
      }
    })
    if (!processed.ok) throw { code: processed.code || 3, message: processed.message }
    if (!processed.duplicate) {
      const ord = processed.order
      const sku = getCatalogSku(ord.skuId)!
      updateEconomy(nk, me, now, doc => ({
        doc: {
          ...doc,
          tickets: [
            ...ord.ticketIds.map(id => ({
              id,
              orderId: ord.id,
              buyerId: me,
              source: sku.id === 'city_pass' ? 'city_pass' as const : 'standalone' as const,
              status: 'available' as const,
              heldInviteId: null,
              usedAt: null,
              createdAt: now
            })),
            ...doc.tickets
          ],
          inventory: [
            {
              id: makeId(nk, 'inv'),
              source: 'catalog' as const,
              title: sku.name,
              category: sku.category,
              buyerId: me,
              ownerId: me,
              acquiredAt: now
            },
            ...doc.inventory
          ],
          roomLayoutsUnlocked: doc.roomLayoutsUnlocked || sku.id === 'city_pass'
        },
        result: true
      }))
    }
    return JSON.stringify(processed)
  }

  if (req.action === 'checkout' || req.action === 'webhookCallback') {
    const skuId = sanitizeText(req.skuId, 48)
    const sku = getCatalogSku(skuId)
    if (!sku) throw { code: 3, message: 'Unknown catalog item.' }
    const eventId = sanitizeText(req.providerEventId, 80) || makeId(nk, 'evt')
    const status = simulatePaymentStatus(req.outcome)
    const userLimit = readEconomy(nk, me, now).value.dailyLimitInr

    const processed = updateBilling<TxRes<{ duplicate: boolean; order: OrderDoc | null }>>(nk, b => {
      const priorOrderId = b.processedEvents[eventId]
      if (priorOrderId) {
        const existing = b.orders.find(o => o.id === priorOrderId) || null
        return { state: b, result: { ok: true, duplicate: true, order: existing }, write: false }
      }
      if (status === 'paid' && dailyInrSpent(b.orders, me, now) + sku.priceInr > userLimit) {
        return { state: b, result: { ok: false, message: 'Daily simulated ₹ spending limit reached.' }, write: false }
      }
      const orderId = makeId(nk, 'ord')
      const ticketIds: string[] = []
      const subs = [...b.subscriptions]
      const placePasses = [...b.placePasses]
      if (status === 'paid') {
        if (sku.includedTickets) {
          for (let i = 0; i < sku.includedTickets; i++) ticketIds.push(makeId(nk, 'tkt'))
        }
        if (sku.id === 'city_pass' || sku.id === 'club_mgmt') {
          subs.unshift({
            id: makeId(nk, 'sub'),
            userId: me,
            skuId: sku.id,
            orderId,
            status: 'active',
            startedAt: now,
            expiresAt: now + monthMs
          })
        }
        const places = skuGrantsPlaces(sku.id)
        if (places.length) {
          placePasses.unshift({
            id: makeId(nk, 'pass'),
            userId: me,
            skuId: sku.id as PremiumPlaceSkuId,
            placeIds: places,
            orderId,
            status: 'active',
            startedAt: now,
            expiresAt: now + monthMs
          })
        }
      }
      const order: OrderDoc = {
        id: orderId,
        userId: me,
        skuId: sku.id,
        itemName: sku.name,
        amountInr: sku.priceInr,
        status,
        providerEventId: eventId,
        provider: 'simulated',
        ticketIds,
        createdAt: now,
        updatedAt: now
      }
      return {
        state: {
          ...b,
          orders: [order, ...b.orders],
          processedEvents: { ...b.processedEvents, [eventId]: orderId },
          subscriptions: subs,
          placePasses
        },
        result: { ok: true, duplicate: false, order }
      }
    })
    if (!processed.ok) throw { code: 3, message: processed.message }
    if (!processed.duplicate && processed.order?.status === 'paid') {
      const ord = processed.order
      updateEconomy(nk, me, now, doc => {
        const nextTickets: PremiumTicket[] = [
          ...ord.ticketIds.map(id => ({
            id,
            orderId: ord.id,
            buyerId: me,
            source: sku.id === 'city_pass' ? 'city_pass' as const : 'standalone' as const,
            status: 'available' as const,
            heldInviteId: null,
            usedAt: null,
            createdAt: now
          })),
          ...doc.tickets
        ]
        const nextInv = [
          {
            id: makeId(nk, 'inv'),
            source: 'catalog' as const,
            title: sku.name,
            category: sku.category,
            buyerId: me,
            ownerId: me,
            acquiredAt: now
          },
          ...doc.inventory
        ]
        return {
          doc: {
            ...doc,
            tickets: nextTickets,
            inventory: nextInv,
            roomLayoutsUnlocked: doc.roomLayoutsUnlocked || sku.id === 'city_pass'
          },
          result: true
        }
      })
    }
    return JSON.stringify(processed)
  }

  if (req.action === 'refundOrder') {
    const orderId = sanitizeText(req.orderId, 64)
    syncUserExpiries(nk, me, now)
    const walletSnap = readEconomy(nk, me, now).value
    const res = updateBilling<TxRes<{ duplicate: boolean; order: OrderDoc }>>(nk, b => {
      const idx = b.orders.findIndex(o => o.id === orderId)
      if (idx < 0 || b.orders[idx].userId !== me) return { state: b, result: { ok: false, code: 7, message: 'Order unavailable.' }, write: false }
      const ord = b.orders[idx]
      if (ord.status === 'refunded') return { state: b, result: { ok: true, duplicate: true, order: ord }, write: false }
      if (ord.status !== 'paid') return { state: b, result: { ok: false, code: 3, message: 'Only paid orders can be refunded.' }, write: false }
      // Refuse refund if any linked ticket is already held or used.
      const linked = walletSnap.tickets.filter(t => ord.ticketIds.includes(t.id))
      if (linked.some(t => t.status === 'held' || t.status === 'used')) {
        return { state: b, result: { ok: false, code: 3, message: 'Cannot refund an order whose date ticket is held or used.' }, write: false }
      }
      const nextOrd = { ...ord, status: 'refunded' as const, updatedAt: now }
      const nextSubs = b.subscriptions.map(s => (s.orderId === ord.id ? { ...s, status: 'refunded' as const } : s))
      const nextPasses = b.placePasses.map(p => (p.orderId === ord.id ? { ...p, status: 'refunded' as const } : p))
      return {
        state: { ...b, orders: b.orders.map((o, i) => (i === idx ? nextOrd : o)), subscriptions: nextSubs, placePasses: nextPasses },
        result: { ok: true, duplicate: false, order: nextOrd }
      }
    })
    if (!res.ok) throw { code: res.code || 3, message: res.message }
    if (!res.duplicate && res.order?.ticketIds.length) {
      const tIds = res.order.ticketIds
      updateEconomy(nk, me, now, doc => ({
        doc: {
          ...doc,
          tickets: doc.tickets.map(t => (tIds.includes(t.id) && t.status === 'available' ? { ...t, status: 'refunded' as const } : t))
        },
        result: true
      }))
    }
    return JSON.stringify(res)
  }

  if (req.action === 'sendPremiumInvite') {
    const to = sanitizeText(req.to, 64)
    const venueId = sanitizeText(req.venueId, 40) as PremiumVenueId
    if (!uid(to) || !permitted(nk, me, to)) deny()
    if (!premiumDateVenues.some(v => v.id === venueId)) throw { code: 3, message: 'Invalid premium date venue.' }
    syncUserExpiries(nk, me, now)
    const inviteId = makeId(nk, 'pinv')
    const heldTicket = updateEconomy<PremiumTicket | null>(nk, me, now, doc => {
      const requestedId = sanitizeText(req.ticketId, 64)
      const idx = doc.tickets.findIndex(t => t.status === 'available' && (!requestedId || t.id === requestedId))
      if (idx < 0) return { doc, result: null, write: false }
      const ticket: PremiumTicket = { ...doc.tickets[idx], status: 'held', heldInviteId: inviteId }
      return { doc: { ...doc, tickets: doc.tickets.map((t, i) => (i === idx ? ticket : t)) }, result: ticket }
    })
    if (!heldTicket) throw { code: 3, message: 'No available premium date ticket.' }
    const invite: PremiumInvite = {
      id: inviteId,
      ticketId: heldTicket.id,
      buyerId: me,
      recipientId: to,
      venueId,
      status: 'pending',
      createdAt: now,
      expiresAt: now + inviteExpiryMs,
      sessionId: null
    }
    updateBilling(nk, b => ({ state: { ...b, invites: [invite, ...b.invites] }, result: invite }))
    return JSON.stringify({ invite, ticket: heldTicket })
  }

  if (req.action === 'respondPremiumInvite') {
    const inviteId = sanitizeText(req.inviteId, 64)
    const decision = sanitizeText(req.decision, 20) as 'accept' | 'decline' | 'cancel'
    if (!['accept', 'decline', 'cancel'].includes(decision)) throw { code: 3, message: 'Invalid response.' }
    const out = updateBilling<TxRes<{ invite: PremiumInvite; release: boolean }>>(nk, b => {
      const idx = b.invites.findIndex(i => i.id === inviteId)
      if (idx < 0) return { state: b, result: { ok: false, code: 7, message: 'Invitation unavailable.' }, write: false }
      const inv = b.invites[idx]
      if (decision === 'cancel' && inv.buyerId !== me) return { state: b, result: { ok: false, code: 7, message: 'Only the buyer can cancel.' }, write: false }
      if ((decision === 'accept' || decision === 'decline') && inv.recipientId !== me) return { state: b, result: { ok: false, code: 7, message: 'Only the recipient can respond.' }, write: false }
      if (inv.status !== 'pending') return { state: b, result: { ok: false, code: 3, message: 'Invitation is no longer pending.' }, write: false }
      if (inv.expiresAt <= now) {
        const expInv = { ...inv, status: 'expired' as const }
        return { state: { ...b, invites: b.invites.map((x, i) => (i === idx ? expInv : x)) }, result: { ok: true, invite: expInv, release: true } }
      }
      if (decision === 'accept' && !permitted(nk, inv.buyerId, inv.recipientId)) {
        return { state: b, result: { ok: false, code: 7, message: 'Access denied.' }, write: false }
      }
      const next: PremiumInvite =
        decision === 'accept'
          ? { ...inv, status: 'accepted', sessionId: makeId(nk, 'pdate') }
          : { ...inv, status: decision === 'decline' ? 'declined' : 'cancelled' }
      return {
        state: { ...b, invites: b.invites.map((x, i) => (i === idx ? next : x)) },
        result: { ok: true, invite: next, release: decision !== 'accept' }
      }
    })
    if (!out.ok) throw { code: out.code || 3, message: out.message }
    const inv = out.invite!
    updateEconomy(nk, inv.buyerId, now, doc => ({
      doc: {
        ...doc,
        tickets: doc.tickets.map(t =>
          t.id === inv.ticketId
            ? out.release
              ? { ...t, status: 'available' as const, heldInviteId: null }
              : { ...t, status: 'used' as const, heldInviteId: null, usedAt: now }
            : t
        )
      },
      result: true
    }))
    return JSON.stringify({ invite: inv, ticketReturned: !!out.release })
  }

  throw { code: 3, message: 'Unknown economy action.' }
}
