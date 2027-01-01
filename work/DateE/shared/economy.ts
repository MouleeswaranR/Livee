import { sanitizeText } from './life.ts'

export const dayMs = 86400000
export const monthMs = 30 * dayMs
export const inviteExpiryMs = dayMs
export const creatorCommissionRate = 0.8

export const marketCategories = [
  'clothing',
  'furniture',
  'architecture',
  'event_ticket',
  'photo_album',
  'gift'
] as const
export type MarketCategory = typeof marketCategories[number]

export const categoryTitles: Record<MarketCategory, string> = {
  clothing: 'Clothing',
  furniture: 'Furniture',
  architecture: 'Virtual architecture',
  event_ticket: 'Event ticket',
  photo_album: 'Photography album',
  gift: 'Gift'
}

export const premiumDateVenues = [
  { id: 'underwater_dinner', name: 'Underwater Dinner', summary: 'Glass-dome reef table for two under warm lantern light.' },
  { id: 'mountain_train', name: 'Mountain Train', summary: 'Scenic evening sleeper carriage across alpine peaks.' },
  { id: 'private_island', name: 'Private Island', summary: 'Quiet sunset cove reserved strictly for two guests.' }
] as const
export type PremiumVenueId = typeof premiumDateVenues[number]['id']

export type CatalogSku = {
  id: string
  name: string
  category:
    | 'city_pass'
    | 'premium_date'
    | 'premium_place'
    | 'accessory'
    | 'outfit'
    | 'furniture'
    | 'gift'
    | 'birthday_pkg'
    | 'anniversary_pkg'
    | 'luxury_wedding'
    | 'club_mgmt'
  priceInr: number
  recurring?: 'monthly'
  includedTickets?: number
  summary: string
}

// Simulated India-price test catalog matching PLAN.md exactly (zero real payments).
export const indiaCatalog: readonly CatalogSku[] = [
  { id: 'city_pass', name: 'City Pass', category: 'city_pass', priceInr: 249, recurring: 'monthly', includedTickets: 2, summary: '2 private date tickets, all 3 private Global Destinations (2 or 4 players), an outfit, and extra room layouts.' },
  { id: 'place_santorini', name: 'Santorini Cliffside Terrace Pass', category: 'premium_place', priceInr: 99, summary: '30-day pass to host private dates (for 2) or double dates (for 4) at Santorini Cliffside Terrace.' },
  { id: 'place_aurora', name: 'Lapland Aurora Glass Igloos Pass', category: 'premium_place', priceInr: 149, summary: '30-day pass to host private dates (for 2) or double dates (for 4) at Lapland Aurora Glass Igloos.' },
  { id: 'place_kyoto', name: 'Kyoto Sakura Tea Pavilion Pass', category: 'premium_place', priceInr: 99, summary: '30-day pass to host private dates (for 2) or double dates (for 4) at Kyoto Sakura Tea Pavilion.' },
  { id: 'places_bundle', name: 'All 3 Global Destinations Bundle', category: 'premium_place', priceInr: 199, summary: '30-day host pass for private 2/4-player dates at Santorini, Lapland Igloos, and Kyoto Pavilion.' },
  { id: 'premium_date', name: 'Standalone premium date for two', category: 'premium_date', priceInr: 99, includedTickets: 1, summary: 'One ticket admits two to Underwater Dinner, Mountain Train, or Private Island.' },
  { id: 'hair_style_pack', name: 'Hairstyle accent pack', category: 'accessory', priceInr: 29, summary: 'Extra cosmetic hairstyle ribbon & clip palette.' },
  { id: 'accessory_frames', name: 'Evening eyewear & clips', category: 'accessory', priceInr: 99, summary: 'Designer glasses and pearl pins (cosmetic only).' },
  { id: 'outfit_linen', name: 'Coastal linen outfit', category: 'outfit', priceInr: 49, summary: 'Breezy outfit for beach walks and sunny cafés.' },
  { id: 'outfit_festive', name: 'Festive celebration outfit', category: 'outfit', priceInr: 149, summary: 'Detailed festive wear for community events.' },
  { id: 'furniture_cafe_set', name: 'Bistro balcony furniture', category: 'furniture', priceInr: 79, summary: 'Outdoor table and string lamps for your room.' },
  { id: 'furniture_loft_set', name: 'Skyline loft collection', category: 'furniture', priceInr: 299, summary: 'Complete modern apartment decor bundle.' },
  { id: 'gift_flowers', name: 'Sunbeam flower bouquet', category: 'gift', priceInr: 29, summary: 'Fresh flowers with a short optional note.' },
  { id: 'gift_keepsake', name: 'Personalized keepsake box', category: 'gift', priceInr: 149, summary: 'Custom engraving gift kept by its recipient.' },
  { id: 'birthday_pkg', name: 'Birthday celebration package', category: 'birthday_pkg', priceInr: 299, summary: 'Party lighting, cake table, and banners.' },
  { id: 'anniversary_pkg', name: 'Anniversary package', category: 'anniversary_pkg', priceInr: 399, summary: 'Lantern path, table blooms, and keepsake frame.' },
  { id: 'luxury_wedding', name: 'Luxury wedding package', category: 'luxury_wedding', priceInr: 799, summary: 'Optional upgrade (basic wedding remains free).' },
  { id: 'club_mgmt', name: 'Premium club management', category: 'club_mgmt', priceInr: 499, recurring: 'monthly', summary: 'Extra scheduling tools and banners for resident clubs.' }
]

export const freeCoreGuarantee =
  'Core matching, private text, safety tools, consent, basic transport, all 12 Sunbeam City districts, Bloom Café, 4-room starter homes, relationships, basic wedding, and family features stay free. Payments here run strictly in Razorpay Test Mode (zero live charges).'

export function getCatalogSku(id: string): CatalogSku | undefined {
  return indiaCatalog.find(s => s.id === id)
}

export type LedgerKind =
  | 'allowance'
  | 'earn'
  | 'spend'
  | 'reserve'
  | 'capture'
  | 'release'
  | 'refund'
  | 'commission'
  | 'reversal'

export type LedgerEntry = {
  id: string
  actionId: string
  kind: LedgerKind
  amount: number // signed delta on available balance (0 for capture)
  reservedDelta: number // signed delta on reserved balance
  memo: string
  relatedId?: string
  reversed?: boolean
  at: number
}

export type WalletState = {
  balance: number
  reserved: number
  dailyLimitCredits: number
  dailyLimitInr: number
  ledger: LedgerEntry[]
  inventory: { id: string; source: 'creator' | 'shop' | 'catalog'; title: string; category: string; buyerId: string; ownerId: string; listingId?: string; acquiredAt: number }[]
}

export function defaultWallet(): WalletState {
  return {
    balance: 0,
    reserved: 0,
    dailyLimitCredits: 1000,
    dailyLimitInr: 2000,
    ledger: [],
    inventory: []
  }
}

export function dailyCreditSpent(wallet: WalletState, now: number): number {
  const dayStart = Math.floor(now / dayMs) * dayMs
  let sum = 0
  for (const e of wallet.ledger) {
    if (e.at < dayStart || e.reversed) continue
    if ((e.kind === 'spend' || e.kind === 'reserve') && e.amount < 0) {
      sum += -e.amount
    }
  }
  return sum
}

export function applyLedgerTx(
  wallet: WalletState,
  input: {
    id: string
    actionId: string
    kind: LedgerKind
    credits: number
    memo: string
    relatedId?: string
    now: number
    ignoreDailyLimit?: boolean
  }
): { ok: true; wallet: WalletState; entry: LedgerEntry; duplicate: boolean } | { ok: false; error: string } {
  const existing = wallet.ledger.find(e => e.actionId === input.actionId)
  if (existing) return { ok: true, wallet, entry: existing, duplicate: true }

  const amt = Math.floor(Number(input.credits))
  if (!Number.isFinite(amt) || amt <= 0) return { ok: false, error: 'Amount must be a positive whole number.' }

  let deltaAvail = 0
  let deltaRes = 0
  if (input.kind === 'allowance' || input.kind === 'earn' || input.kind === 'commission' || input.kind === 'refund' || input.kind === 'reversal') {
    deltaAvail = amt
  } else if (input.kind === 'spend') {
    if (wallet.balance < amt) return { ok: false, error: 'Insufficient virtual credits.' }
    if (!input.ignoreDailyLimit && dailyCreditSpent(wallet, input.now) + amt > wallet.dailyLimitCredits) {
      return { ok: false, error: 'Daily virtual credit spending limit reached.' }
    }
    deltaAvail = -amt
  } else if (input.kind === 'reserve') {
    if (wallet.balance < amt) return { ok: false, error: 'Insufficient virtual credits to reserve.' }
    if (!input.ignoreDailyLimit && dailyCreditSpent(wallet, input.now) + amt > wallet.dailyLimitCredits) {
      return { ok: false, error: 'Daily virtual credit spending limit reached.' }
    }
    deltaAvail = -amt
    deltaRes = amt
  } else if (input.kind === 'capture') {
    if (wallet.reserved < amt) return { ok: false, error: 'Insufficient reserved credits to capture.' }
    deltaRes = -amt
  } else if (input.kind === 'release') {
    if (wallet.reserved < amt) return { ok: false, error: 'Insufficient reserved credits to release.' }
    deltaAvail = amt
    deltaRes = -amt
  }

  const entry: LedgerEntry = {
    id: input.id,
    actionId: input.actionId,
    kind: input.kind,
    amount: deltaAvail,
    reservedDelta: deltaRes,
    memo: sanitizeText(input.memo, 120),
    relatedId: input.relatedId,
    at: input.now
  }
  return {
    ok: true,
    wallet: {
      ...wallet,
      balance: wallet.balance + deltaAvail,
      reserved: wallet.reserved + deltaRes,
      ledger: [entry, ...wallet.ledger].slice(0, 200)
    },
    entry,
    duplicate: false
  }
}

export function splitCommission(priceCredits: number): { creatorCredits: number; cityFeeCredits: number } {
  const price = Math.max(0, Math.floor(priceCredits))
  const creatorCredits = Math.floor(price * creatorCommissionRate)
  return { creatorCredits, cityFeeCredits: price - creatorCredits }
}

export function validatePartnershipShares(shares: Record<string, number>, allowedIds: readonly string[]): boolean {
  const keys = Object.keys(shares)
  if (!keys.length) return false
  let sum = 0
  for (const k of keys) {
    if (!allowedIds.includes(k)) return false
    const v = shares[k]
    if (!Number.isInteger(v) || v <= 0 || v > 100) return false
    sum += v
  }
  return sum === 100
}

export function splitByShares(totalCredits: number, shares: Record<string, number>): Record<string, number> {
  const ids = Object.keys(shares).sort()
  const out: Record<string, number> = {}
  let assigned = 0
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    if (i === ids.length - 1) {
      out[id] = totalCredits - assigned
    } else {
      const part = Math.floor((totalCredits * shares[id]) / 100)
      out[id] = part
      assigned += part
    }
  }
  return out
}

export type PremiumTicket = {
  id: string
  orderId: string
  buyerId: string
  source: 'city_pass' | 'standalone'
  status: 'available' | 'held' | 'used' | 'refunded'
  heldInviteId: string | null
  usedAt: number | null
  createdAt: number
}

export type PremiumInvite = {
  id: string
  ticketId: string
  buyerId: string
  recipientId: string
  venueId: PremiumVenueId
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'
  createdAt: number
  expiresAt: number
  sessionId: string | null
}

export function expirePremiumInvites(
  invites: PremiumInvite[],
  tickets: PremiumTicket[],
  now: number
): { invites: PremiumInvite[]; tickets: PremiumTicket[]; changed: boolean } {
  let changed = false
  const nextTickets = tickets.map(t => ({ ...t }))
  const nextInvites = invites.map(inv => {
    if (inv.status === 'pending' && inv.expiresAt <= now) {
      changed = true
      const ti = nextTickets.findIndex(t => t.id === inv.ticketId)
      if (ti >= 0 && nextTickets[ti].status === 'held' && nextTickets[ti].heldInviteId === inv.id) {
        nextTickets[ti] = { ...nextTickets[ti], status: 'available', heldInviteId: null }
      }
      return { ...inv, status: 'expired' as const }
    }
    return inv
  })
  return { invites: nextInvites, tickets: nextTickets, changed }
}

export type SubscriptionDoc = {
  id: string
  userId: string
  skuId: 'city_pass' | 'club_mgmt'
  orderId: string
  status: 'active' | 'expired' | 'refunded'
  startedAt: number
  expiresAt: number
}

export function hydrateSubscriptions(subs: SubscriptionDoc[], now: number): { subs: SubscriptionDoc[]; changed: boolean } {
  let changed = false
  const next = subs.map(s => {
    if (s.status === 'active' && s.expiresAt <= now) {
      changed = true
      return { ...s, status: 'expired' as const }
    }
    return s
  })
  return { subs: next, changed }
}

export function activeCityPass(subs: readonly SubscriptionDoc[], now: number): SubscriptionDoc | null {
  return subs.find(s => s.skuId === 'city_pass' && s.status === 'active' && s.expiresAt > now) || null
}

export type SimulatedOutcome = 'succeed' | 'cancel' | 'fail'
export function simulatePaymentStatus(outcome: unknown): 'paid' | 'cancelled' | 'failed' {
  const o = typeof outcome === 'string' ? outcome : 'succeed'
  if (o === 'cancel') return 'cancelled'
  if (o === 'fail') return 'failed'
  return 'paid'
}
