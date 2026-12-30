import { sanitizeText } from './life.ts'

export const relationshipLabels = [
  'friendship',
  'casual_dating',
  'serious_dating',
  'virtual_only',
  'real_world_dating',
  'long_distance',
  'cohabitation',
  'engagement',
  'marriage',
  'lifelong_companionship',
  'child_free',
  'consensual_non_monogamy'
] as const
export type RelationshipLabel = typeof relationshipLabels[number]

export const labelTitles: Record<RelationshipLabel, string> = {
  friendship: 'Friendship',
  casual_dating: 'Casual dating',
  serious_dating: 'Serious dating',
  virtual_only: 'Virtual-only dating',
  real_world_dating: 'Real-world dating',
  long_distance: 'Long distance',
  cohabitation: 'Living together',
  engagement: 'Engagement',
  marriage: 'Marriage',
  lifelong_companionship: 'Lifelong companionship',
  child_free: 'Child-free preference',
  consensual_non_monogamy: 'Consensual non-monogamy'
}

export const gestureKinds = ['hold_hands', 'hug', 'dance', 'kiss_hearts'] as const
export type GestureKind = typeof gestureKinds[number]
export const gestureTitles: Record<GestureKind, string> = {
  hold_hands: 'Hold hands',
  hug: 'Hug',
  dance: 'Dance',
  kiss_hearts: 'Brief kiss with hearts'
}

export const visibilityScopes = ['private', 'friends', 'residents'] as const
export type VisibilityScope = typeof visibilityScopes[number]

export type Ceremony = {
  venue: 'beach' | 'garden' | 'square' | 'rooftop'
  theme: 'sunset' | 'lanterns' | 'bloom' | 'minimal'
  vowNote: string
  cost: 0
}

export const ceremonyVenues = ['beach', 'garden', 'square', 'rooftop'] as const
export const ceremonyThemes = ['sunset', 'lanterns', 'bloom', 'minimal'] as const

export function cleanCeremony(raw: unknown): Ceremony {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    venue: ceremonyVenues.includes(r.venue as Ceremony['venue']) ? r.venue as Ceremony['venue'] : 'beach',
    theme: ceremonyThemes.includes(r.theme as Ceremony['theme']) ? r.theme as Ceremony['theme'] : 'sunset',
    vowNote: sanitizeText(r.vowNote, 200),
    cost: 0
  }
}

export function cleanLabels(raw: unknown): RelationshipLabel[] {
  if (!Array.isArray(raw)) return []
  const out: RelationshipLabel[] = []
  for (const item of raw) {
    if (relationshipLabels.includes(item as RelationshipLabel) && !out.includes(item as RelationshipLabel)) {
      out.push(item as RelationshipLabel)
    }
  }
  return out
}

export type AssetKind =
  | 'individual_purchase'
  | 'gift'
  | 'date_ticket'
  | 'joint_property'
  | 'joint_business'
  | 'free_shared_design'
  | 'pet'
  | 'family_storyline'

export type SharedAsset = {
  id: string
  kind: AssetKind
  title: string
  recordedBuyerId?: string
  recipientId?: string
  shares?: Record<string, number> // integer percentages summing to 100
  members: string[]
}

export type TransferOverride = {
  assetId: string
  toUserId?: string
  copyToBoth?: boolean
}

export type AssetResolution = {
  assetId: string
  kind: AssetKind
  title: string
  ownerId?: string
  shares?: Record<string, number>
  copies?: string[]
  separateStorylines?: boolean
  rule: string
}

export function resolveSeparation(
  assets: readonly SharedAsset[],
  members: readonly string[],
  overrides: readonly TransferOverride[] = []
): AssetResolution[] {
  const overrideMap: Record<string, TransferOverride> = {}
  for (const o of overrides) overrideMap[o.assetId] = o

  return assets.map(asset => {
    const ov = overrideMap[asset.id]
    if (ov?.copyToBoth && (asset.kind === 'pet' || asset.kind === 'free_shared_design' || asset.kind === 'family_storyline')) {
      return {
        assetId: asset.id,
        kind: asset.kind,
        title: asset.title,
        copies: [...members],
        separateStorylines: asset.kind === 'family_storyline' || undefined,
        rule: asset.kind === 'family_storyline' ? 'separate_storylines' : 'separate_copies'
      }
    }
    if (ov?.toUserId && members.includes(ov.toUserId)) {
      return {
        assetId: asset.id,
        kind: asset.kind,
        title: asset.title,
        ownerId: ov.toUserId,
        rule: 'mutual_transfer'
      }
    }
    switch (asset.kind) {
      case 'individual_purchase':
        return { assetId: asset.id, kind: asset.kind, title: asset.title, ownerId: asset.recordedBuyerId || members[0], rule: 'recorded_buyer' }
      case 'gift':
        return { assetId: asset.id, kind: asset.kind, title: asset.title, ownerId: asset.recipientId || members[0], rule: 'gift_recipient' }
      case 'date_ticket':
        return { assetId: asset.id, kind: asset.kind, title: asset.title, ownerId: asset.recordedBuyerId || members[0], rule: 'unused_ticket_buyer' }
      case 'joint_property':
      case 'joint_business':
        return { assetId: asset.id, kind: asset.kind, title: asset.title, shares: { ...(asset.shares || {}) }, rule: 'recorded_shares' }
      case 'free_shared_design':
        return { assetId: asset.id, kind: asset.kind, title: asset.title, copies: [...members], rule: 'duplicate_free_design' }
      case 'pet':
        return { assetId: asset.id, kind: asset.kind, title: asset.title, copies: [...members], rule: 'separate_pet_copies' }
      case 'family_storyline':
        return { assetId: asset.id, kind: asset.kind, title: asset.title, copies: [...members], separateStorylines: true, rule: 'separate_storylines' }
    }
  })
}

export function allApproved(affected: readonly string[], approvals: Record<string, string>): boolean {
  return affected.length > 0 && affected.every(id => approvals[id] === 'approved')
}

export function validateShares(members: readonly string[], shares: Record<string, number>): boolean {
  let sum = 0
  for (const id of Object.keys(shares)) {
    const val = shares[id]
    if (!members.includes(id) || typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100) return false
    sum += val
  }
  return Math.abs(sum - 100) < 0.001
}

export const gestureExpiryMs = 5 * 60 * 1000
export const proposalExpiryMs = 7 * 86400000
