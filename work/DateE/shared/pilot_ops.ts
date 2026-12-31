export const disputeStatuses = ['open', 'under_review', 'won', 'lost', 'resolved'] as const
export type DisputeStatus = (typeof disputeStatuses)[number]

export const payoutStatuses = ['pending_review', 'approved', 'settled', 'held'] as const
export type PayoutStatus = (typeof payoutStatuses)[number]

export const privacyRequestTypes = ['export', 'rectify', 'withdraw_consent', 'delete'] as const
export type PrivacyRequestType = (typeof privacyRequestTypes)[number]

export const deliveryChannels = ['email', 'sms', 'web_push'] as const
export type DeliveryChannel = (typeof deliveryChannels)[number]

export const broadLocationBands = [
  'South Chennai', 'Central Chennai', 'North Chennai', 'Bengaluru South',
  'Bengaluru Central', 'Mumbai West', 'Hyderabad Jubilee', 'Flexible / Online first'
] as const

export const localRecommendations = [
  { id: 'rec_botanical', name: 'Harbor Botanical Garden', band: 'South Chennai', vibe: 'Daytime stroll', budget: 'Free' },
  { id: 'rec_roastery', name: 'Cornerstone Roastery', band: 'Central Chennai', vibe: 'Quiet coffee & books', budget: '₹400–₹700' },
  { id: 'rec_gallery', name: 'Courtyard Craft Gallery', band: 'Bengaluru South', vibe: 'Art & conversation', budget: '₹200–₹500' },
  { id: 'rec_promenade', name: 'Breeze Promenade Walk', band: 'Mumbai West', vibe: 'Sunset walk', budget: 'Free' },
  { id: 'rec_tea', name: 'Lotus Tea Pavilion', band: 'Hyderabad Jubilee', vibe: 'Calm afternoon tea', budget: '₹350–₹650' }
] as const

export type InvitePreviewDoc = {
  token: string
  ownerId: string
  title: string
  venueLabel: string
  allowGuestPreview: boolean
  hideSenderContact: boolean
  revoked: boolean
  createdAt: number
  expiresAt: number
}

export type RealWorldPlanDoc = {
  id: string
  ownerId: string
  partnerId: string | null
  title: string
  broadLocation: string
  windowLabel: string
  venueLabel: string
  reservationNote: string
  sharedWithPartner: boolean
  trustedContactLabel: string
  checkInToken: string | null
  checkInDueAt: number | null
  checkInStatus: 'none' | 'scheduled' | 'safe' | 'help_needed' | 'cancelled'
  safeAt: number | null
  createdAt: number
  updatedAt: number
}

export type MutualPhotoDoc = {
  id: string
  ownerId: string
  partnerId: string
  caption: string
  assetRef: string
  approvals: string[]
  revoked: boolean
  createdAt: number
}

export type GiftVoucherDoc = {
  id: string
  senderId: string
  recipientId: string
  itemLabel: string
  note: string
  status: 'issued' | 'claimed' | 'cancelled'
  recipientDeliveryPref: string | null
  recipientAddressPrivate: string | null
  createdAt: number
  claimedAt: number | null
}

export function canAdmitSignup(activeCount: number, cap: number, paused: boolean): { allowed: boolean; reason: string } {
  if (paused) return { allowed: false, reason: 'New signups are temporarily paused by the pilot operator.' }
  if (cap > 0 && activeCount >= cap) {
    return { allowed: false, reason: `Pilot admission cap reached (${activeCount}/${cap}).` }
  }
  return { allowed: true, reason: 'Open for invited pilot adults.' }
}

export function maskContact(address: string): string {
  const trimmed = address.trim()
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@')
    return `${local.slice(0, 1)}***@${domain || '***'}`
  }
  if (trimmed.length >= 6) return `${trimmed.slice(0, 2)}****${trimmed.slice(-2)}`
  return '****'
}

export function buildDiscreetPush(kind: string, discreet: boolean): { title: string; body: string } {
  if (discreet) {
    return { title: 'DateE', body: 'You have a new update inside DateE.' }
  }
  if (kind === 'invite') return { title: 'DateE', body: 'A private invitation is waiting for you.' }
  if (kind === 'checkin') return { title: 'DateE', body: 'Reminder to check in on your scheduled plan.' }
  return { title: 'DateE', body: 'New activity in your account.' }
}

export function sanitizeInvitePreview(doc: InvitePreviewDoc, now: number): {
  token: string
  title: string
  venueLabel: string
  expiresAt: number
  allowGuestPreview: boolean
  senderNote: string
} | null {
  if (doc.revoked || doc.expiresAt <= now) return null
  return {
    token: doc.token,
    title: doc.title,
    venueLabel: doc.venueLabel,
    expiresAt: doc.expiresAt,
    allowGuestPreview: doc.allowGuestPreview,
    senderNote: doc.hideSenderContact ? 'Contact hidden until accepted' : 'Shared via invited DateE resident'
  }
}

export function canViewRealWorldPlan(plan: RealWorldPlanDoc, viewerId: string): boolean {
  if (viewerId === plan.ownerId) return true
  if (plan.partnerId && viewerId === plan.partnerId && plan.sharedWithPartner) return true
  return false
}

export function sanitizeCheckInView(plan: RealWorldPlanDoc): {
  status: RealWorldPlanDoc['checkInStatus']
  trustedContactLabel: string
  checkInDueAt: number | null
  safeAt: number | null
} {
  return {
    status: plan.checkInStatus,
    trustedContactLabel: plan.trustedContactLabel,
    checkInDueAt: plan.checkInDueAt,
    safeAt: plan.safeAt
  }
}

export function canViewMutualPhoto(photo: MutualPhotoDoc, viewerId: string): boolean {
  if (photo.revoked) return false
  if (viewerId === photo.ownerId) return true
  if (viewerId === photo.partnerId) {
    return photo.approvals.includes(photo.ownerId) && photo.approvals.includes(photo.partnerId)
  }
  return false
}

export function sanitizeGiftVoucher(gift: GiftVoucherDoc, viewerId: string): Omit<GiftVoucherDoc, 'recipientAddressPrivate' | 'recipientDeliveryPref'> & {
  recipientDeliveryPref?: string | null
  addressProtected: boolean
} {
  const isRecipient = viewerId === gift.recipientId
  return {
    id: gift.id,
    senderId: gift.senderId,
    recipientId: gift.recipientId,
    itemLabel: gift.itemLabel,
    note: gift.note,
    status: gift.status,
    createdAt: gift.createdAt,
    claimedAt: gift.claimedAt,
    ...(isRecipient ? { recipientDeliveryPref: gift.recipientDeliveryPref } : {}),
    addressProtected: true
  }
}

export function formatOfflineShareText(plan: Pick<RealWorldPlanDoc, 'title' | 'broadLocation' | 'windowLabel' | 'venueLabel' | 'reservationNote'>): string {
  const lines = [
    `DateE Plan: ${plan.title}`,
    `Area: ${plan.broadLocation}`,
    `When: ${plan.windowLabel}`,
    `Spot: ${plan.venueLabel}`
  ]
  if (plan.reservationNote) lines.push(`Note: ${plan.reservationNote}`)
  lines.push('Private trusted-contact check-in and gift addresses are never included.')
  return lines.join('\n')
}

export function estimatePilotCapacity(roomCount: number, updateHz = 5): {
  rooms: number
  participants: number
  updatesPerSec: number
  withinInitialTarget: boolean
} {
  const safeRooms = Math.max(0, Math.floor(roomCount))
  const hz = Math.min(10, Math.max(5, updateHz))
  const participants = safeRooms * 2
  const updatesPerSec = participants * hz
  return { rooms: safeRooms, participants, updatesPerSec, withinInitialTarget: safeRooms <= 25 && updatesPerSec <= 250 }
}
