import {
  assertSession, auth, clock, deny, get, invites14Store, list, member, people,
  permitted, pilot14Store, put, realworld14Store, uid
} from './store'
import { sanitizeText } from '../shared/life'
import {
  broadLocationBands, buildDiscreetPush, canAdmitSignup, canViewMutualPhoto,
  canViewRealWorldPlan, deliveryChannels, disputeStatuses, estimatePilotCapacity,
  formatOfflineShareText, localRecommendations, maskContact, payoutStatuses,
  privacyRequestTypes, sanitizeCheckInView, sanitizeGiftVoucher, sanitizeInvitePreview,
  type DeliveryChannel, type DisputeStatus, type GiftVoucherDoc, type InvitePreviewDoc,
  type MutualPhotoDoc, type PayoutStatus, type PrivacyRequestType, type RealWorldPlanDoc
} from '../shared/pilot_ops'

type NK = nkruntime.Nakama
type TxRes<E extends object = object> = ({ ok: true } & E) | { ok: false; code?: number; message: string }

type DeliveryItem = {
  id: string; userId: string; channel: DeliveryChannel; maskedTo: string
  title: string; body: string; discreet: boolean; status: 'queued_local' | 'suppressed_denied'; at: number
}
type PushSub = { userId: string; endpoint: string; discreet: boolean; permission: 'granted' | 'denied'; updatedAt: number }
type ProfileOpt = { userId: string; idVerifiedStub: boolean; photoLabel: string; photoVisible: boolean; updatedAt: number }
type PaymentEventDoc = { id: string; eventId: string; orderRef: string; amountInr: number; status: 'captured' | 'refunded'; provider: 'razorpay_local_adapter'; at: number }
type DisputeDoc = { id: string; userId: string; orderRef: string; reason: string; status: DisputeStatus; resolution: string; createdAt: number; updatedAt: number }
type PayoutDoc = { id: string; creatorId: string; amountInr: number; note: string; status: PayoutStatus; createdAt: number; updatedAt: number }
type SponsoredEventDoc = { id: string; submitterId: string; title: string; sponsorName: string; disclosure: string; status: 'pending' | 'approved' | 'declined'; createdAt: number }
type PrivacyReqDoc = { id: string; userId: string; type: PrivacyRequestType; note: string; status: 'open' | 'completed'; exportSummary?: string; createdAt: number; completedAt: number | null }

type Pilot14State = {
  version: 1
  cap: number
  paused: boolean
  deliveries: DeliveryItem[]
  pushSubs: Record<string, PushSub>
  profiles: Record<string, ProfileOpt>
  paymentEvents: PaymentEventDoc[]
  processedWebhooks: Record<string, string>
  disputes: DisputeDoc[]
  payouts: PayoutDoc[]
  sponsoredEvents: SponsoredEventDoc[]
  privacyRequests: PrivacyReqDoc[]
}

type Invite14State = { version: 1; previews: InvitePreviewDoc[] }
type RealWorld14State = { version: 1; plans: RealWorldPlanDoc[]; photos: MutualPhotoDoc[]; gifts: GiftVoucherDoc[] }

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

function isMod(nk: NK, id: string): boolean {
  return !!get(nk, auth, 'moderator-' + id)
}

function webhookSecret(ctx: nkruntime.Context): string {
  const configured = (ctx.env.DATEE_WEBHOOK_SECRET || '').trim()
  if (configured) return configured
  if (ctx.env.DATEE_MODE === 'pilot') deny()
  return 'datee-local-razorpay-test-secret'
}

function readPilot14(nk: NK): { value: Pilot14State; version: string } {
  const row = get(nk, pilot14Store, 'state')
  if (!row) {
    return {
      value: {
        version: 1, cap: 50, paused: false, deliveries: [], pushSubs: {}, profiles: {},
        paymentEvents: [], processedWebhooks: {}, disputes: [], payouts: [],
        sponsoredEvents: [], privacyRequests: []
      },
      version: '*'
    }
  }
  return { value: row.value as Pilot14State, version: row.version }
}

function updatePilot14<T>(nk: NK, fn: (s: Pilot14State) => { state: Pilot14State; result: T; write?: boolean }): T {
  for (let i = 0; i < 8; i++) {
    const cur = readPilot14(nk)
    const { state, result, write = true } = fn(cur.value)
    if (!write) return result
    try {
      nk.storageWrite([put(pilot14Store, 'state', state, cur.version)])
      return result
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Pilot ops updated concurrently. Retry.' }
}

function readInvites14(nk: NK): { value: Invite14State; version: string } {
  const row = get(nk, invites14Store, 'state')
  return row ? { value: row.value as Invite14State, version: row.version } : { value: { version: 1, previews: [] }, version: '*' }
}

function updateInvites14<T>(nk: NK, fn: (s: Invite14State) => { state: Invite14State; result: T; write?: boolean }): T {
  for (let i = 0; i < 8; i++) {
    const cur = readInvites14(nk)
    const { state, result, write = true } = fn(cur.value)
    if (!write) return result
    try {
      nk.storageWrite([put(invites14Store, 'state', state, cur.version)])
      return result
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Invite previews updated concurrently. Retry.' }
}

function readRw14(nk: NK): { value: RealWorld14State; version: string } {
  const row = get(nk, realworld14Store, 'state')
  return row
    ? { value: row.value as RealWorld14State, version: row.version }
    : { value: { version: 1, plans: [], photos: [], gifts: [] }, version: '*' }
}

function updateRw14<T>(nk: NK, fn: (s: RealWorld14State) => { state: RealWorld14State; result: T; write?: boolean }): T {
  for (let i = 0; i < 8; i++) {
    const cur = readRw14(nk)
    const { state, result, write = true } = fn(cur.value)
    if (!write) return result
    try {
      nk.storageWrite([put(realworld14Store, 'state', state, cur.version)])
      return result
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Real-world plans updated concurrently. Retry.' }
}

function makeId(nk: NK, prefix: string): string {
  return prefix + '-' + nk.uuidv4().slice(0, 12)
}

export const pilot14: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)
  const mod = isMod(nk, me)

  if (req.action === 'snapshot') {
    const p = readPilot14(nk).value
    const inv = readInvites14(nk).value
    const rw = readRw14(nk).value
    const activeCount = list(nk, people).length
    const admission = canAdmitSignup(activeCount, p.cap, p.paused)
    return JSON.stringify({
      isModerator: mod,
      mode: 'local_adapters_only',
      admission: { cap: p.cap, paused: p.paused, activeCount, ...admission },
      capacityEstimate: estimatePilotCapacity(10, 5),
      broadLocationBands,
      localRecommendations,
      myPush: p.pushSubs[me] || null,
      myProfileOpt: p.profiles[me] || { userId: me, idVerifiedStub: false, photoLabel: '', photoVisible: false, updatedAt: 0 },
      myDeliveries: p.deliveries.filter(d => d.userId === me || mod).slice(0, 20),
      myPreviews: inv.previews.filter(x => x.ownerId === me),
      myPaymentEvents: p.paymentEvents.slice(0, 25),
      disputes: mod ? p.disputes : p.disputes.filter(d => d.userId === me),
      payouts: mod ? p.payouts : p.payouts.filter(x => x.creatorId === me),
      sponsoredEvents: mod ? p.sponsoredEvents : p.sponsoredEvents.filter(e => e.status === 'approved'),
      privacyRequests: mod ? p.privacyRequests : p.privacyRequests.filter(r => r.userId === me),
      plans: rw.plans
        .filter(pl => canViewRealWorldPlan(pl, me))
        .map(pl => ({ ...pl, shareText: formatOfflineShareText(pl) })),
      photos: rw.photos.filter(ph => canViewMutualPhoto(ph, me)),
      gifts: rw.gifts
        .filter(g => g.senderId === me || g.recipientId === me)
        .map(g => sanitizeGiftVoucher(g, me))
    })
  }

  // --- Admission & local delivery / push / optional profile ---
  if (req.action === 'setAdmission') {
    if (!mod) deny()
    const cap = Math.floor(Number(req.cap))
    const paused = req.paused === true
    if (!Number.isFinite(cap) || cap < 0 || cap > 50000) throw { code: 3, message: 'Invalid admission cap.' }
    const out = updatePilot14(nk, s => ({ state: { ...s, cap, paused }, result: { cap, paused } }))
    return JSON.stringify(out)
  }

  if (req.action === 'admissionStatus') {
    const p = readPilot14(nk).value
    const activeCount = list(nk, people).length
    return JSON.stringify({ cap: p.cap, paused: p.paused, activeCount, ...canAdmitSignup(activeCount, p.cap, p.paused) })
  }

  if (req.action === 'registerPush') {
    const endpoint = sanitizeText(req.endpoint, 240)
    const permission = req.permission === 'denied' ? 'denied' : 'granted'
    const discreet = req.discreet !== false
    if (!endpoint) throw { code: 3, message: 'Provide a push subscription identifier.' }
    const sub: PushSub = { userId: me, endpoint, discreet, permission, updatedAt: now }
    updatePilot14(nk, s => ({ state: { ...s, pushSubs: { ...s.pushSubs, [me]: sub } }, result: sub }))
    return JSON.stringify({ push: sub })
  }

  if (req.action === 'queueDelivery') {
    const channel = sanitizeText(req.channel, 20) as DeliveryChannel
    const targetAddr = sanitizeText(req.address, 120)
    const kind = sanitizeText(req.kind, 32) || 'invite'
    const discreet = req.discreet !== false
    if (!deliveryChannels.includes(channel)) throw { code: 3, message: 'Invalid delivery channel.' }
    const curPush = readPilot14(nk).value.pushSubs[me]
    const pushDenied = channel === 'web_push' && curPush?.permission === 'denied'
    const msg = buildDiscreetPush(kind, discreet)
    const item: DeliveryItem = {
      id: makeId(nk, 'dlv'),
      userId: me,
      channel,
      maskedTo: maskContact(targetAddr || 'local-device'),
      title: msg.title,
      body: msg.body,
      discreet,
      status: pushDenied ? 'suppressed_denied' : 'queued_local',
      at: now
    }
    updatePilot14(nk, s => ({ state: { ...s, deliveries: [item, ...s.deliveries].slice(0, 50) }, result: item }))
    return JSON.stringify({ delivery: item })
  }

  if (req.action === 'updateProfileOpt') {
    const photoLabel = sanitizeText(req.photoLabel, 60)
    const photoVisible = req.photoVisible === true
    const idVerifiedStub = req.verifyLocalStub === true
    const next: ProfileOpt = { userId: me, idVerifiedStub, photoLabel, photoVisible, updatedAt: now }
    updatePilot14(nk, s => ({ state: { ...s, profiles: { ...s.profiles, [me]: next } }, result: next }))
    return JSON.stringify({ profileOpt: next })
  }

  // --- Shareable invite previews with revoke ---
  if (req.action === 'createInvitePreview') {
    const title = sanitizeText(req.title, 80)
    const venueLabel = sanitizeText(req.venueLabel, 80)
    const hours = Math.min(168, Math.max(1, Math.floor(Number(req.expiresInHours || 24))))
    if (!title || !venueLabel) throw { code: 3, message: 'Title and venue label required.' }
    const doc: InvitePreviewDoc = {
      token: makeId(nk, 'inv14'),
      ownerId: me,
      title,
      venueLabel,
      allowGuestPreview: req.allowGuestPreview !== false,
      hideSenderContact: req.hideSenderContact !== false,
      revoked: false,
      createdAt: now,
      expiresAt: now + hours * 3600000
    }
    updateInvites14(nk, s => ({ state: { ...s, previews: [doc, ...s.previews] }, result: doc }))
    return JSON.stringify({ preview: doc })
  }

  if (req.action === 'viewInvitePreview') {
    const token = sanitizeText(req.token, 64)
    const doc = readInvites14(nk).value.previews.find(p => p.token === token)
    if (!doc) deny()
    const safe = sanitizeInvitePreview(doc, now)
    if (!safe) deny()
    return JSON.stringify({ preview: safe })
  }

  if (req.action === 'revokeInvitePreview') {
    const token = sanitizeText(req.token, 64)
    const res = updateInvites14<TxRes<{ preview: InvitePreviewDoc }>>(nk, s => {
      const idx = s.previews.findIndex(p => p.token === token)
      if (idx < 0 || s.previews[idx].ownerId !== me) return { state: s, result: { ok: false, code: 7, message: 'Preview unavailable.' }, write: false }
      const next = { ...s.previews[idx], revoked: true }
      return { state: { ...s, previews: s.previews.map((p, i) => (i === idx ? next : p)) }, result: { ok: true, preview: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  // --- Razorpay-candidate local adapter (HMAC-SHA256 verified webhook, disputes, payouts, sponsored, privacy) ---
  if (req.action === 'signTestWebhook') {
    if (ctx.env.DATEE_MODE !== 'test') deny()
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : ''
    if (!rawBody) throw { code: 3, message: 'rawBody required.' }
    const sig = bytesToHex(nk.hmacSha256Hash(rawBody, webhookSecret(ctx)))
    return JSON.stringify({ signature: sig })
  }

  if (req.action === 'razorpayWebhook') {
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : ''
    const providedSig = sanitizeText(req.signature, 128).toLowerCase()
    if (!rawBody || !providedSig) deny()
    const expectedSig = bytesToHex(nk.hmacSha256Hash(rawBody, webhookSecret(ctx)))
    if (!timingSafeHexEqual(providedSig, expectedSig)) deny()
    const evt = JSON.parse(rawBody) as { eventId?: string; orderRef?: string; amountInr?: number; status?: string }
    const eventId = sanitizeText(evt.eventId, 80)
    const orderRef = sanitizeText(evt.orderRef, 80)
    const amountInr = Math.floor(Number(evt.amountInr || 0))
    const status = evt.status === 'refunded' ? 'refunded' : 'captured'
    if (!eventId || !orderRef || amountInr <= 0) throw { code: 3, message: 'Invalid webhook payload.' }
    const out = updatePilot14(nk, s => {
      if (s.processedWebhooks[eventId]) {
        const existing = s.paymentEvents.find(e => e.id === s.processedWebhooks[eventId])
        return { state: s, result: { duplicate: true, event: existing || null }, write: false }
      }
      const record: PaymentEventDoc = {
        id: makeId(nk, 'pevt'), eventId, orderRef, amountInr, status, provider: 'razorpay_local_adapter', at: now
      }
      return {
        state: {
          ...s,
          paymentEvents: [record, ...s.paymentEvents].slice(0, 100),
          processedWebhooks: { ...s.processedWebhooks, [eventId]: record.id }
        },
        result: { duplicate: false, event: record }
      }
    })
    return JSON.stringify(out)
  }

  if (req.action === 'openDispute') {
    const orderRef = sanitizeText(req.orderRef, 80)
    const reason = sanitizeText(req.reason, 240)
    if (!orderRef || !reason) throw { code: 3, message: 'Order reference and reason required.' }
    const doc: DisputeDoc = { id: makeId(nk, 'dsp'), userId: me, orderRef, reason, status: 'open', resolution: '', createdAt: now, updatedAt: now }
    updatePilot14(nk, s => ({ state: { ...s, disputes: [doc, ...s.disputes] }, result: doc }))
    return JSON.stringify({ dispute: doc })
  }

  if (req.action === 'resolveDispute') {
    if (!mod) deny()
    const disputeId = sanitizeText(req.disputeId, 64)
    const status = sanitizeText(req.status, 24) as DisputeStatus
    const resolution = sanitizeText(req.resolution, 240)
    if (!disputeStatuses.includes(status)) throw { code: 3, message: 'Invalid dispute status.' }
    const res = updatePilot14<TxRes<{ dispute: DisputeDoc }>>(nk, s => {
      const idx = s.disputes.findIndex(d => d.id === disputeId)
      if (idx < 0) return { state: s, result: { ok: false, code: 7, message: 'Dispute not found.' }, write: false }
      const next = { ...s.disputes[idx], status, resolution, updatedAt: now }
      return { state: { ...s, disputes: s.disputes.map((d, i) => (i === idx ? next : d)) }, result: { ok: true, dispute: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  if (req.action === 'requestPayout') {
    const amountInr = Math.floor(Number(req.amountInr || 0))
    const note = sanitizeText(req.note, 160)
    if (!Number.isFinite(amountInr) || amountInr < 100 || amountInr > 100000) throw { code: 3, message: 'Payout must be ₹100–₹1,00,000 (local test record).' }
    const doc: PayoutDoc = { id: makeId(nk, 'pay'), creatorId: me, amountInr, note, status: 'pending_review', createdAt: now, updatedAt: now }
    updatePilot14(nk, s => ({ state: { ...s, payouts: [doc, ...s.payouts] }, result: doc }))
    return JSON.stringify({ payout: doc })
  }

  if (req.action === 'reviewPayout') {
    if (!mod) deny()
    const payoutId = sanitizeText(req.payoutId, 64)
    const status = sanitizeText(req.status, 24) as PayoutStatus
    if (!payoutStatuses.includes(status)) throw { code: 3, message: 'Invalid payout status.' }
    const res = updatePilot14<TxRes<{ payout: PayoutDoc }>>(nk, s => {
      const idx = s.payouts.findIndex(p => p.id === payoutId)
      if (idx < 0) return { state: s, result: { ok: false, code: 7, message: 'Payout not found.' }, write: false }
      const next = { ...s.payouts[idx], status, updatedAt: now }
      return { state: { ...s, payouts: s.payouts.map((p, i) => (i === idx ? next : p)) }, result: { ok: true, payout: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  if (req.action === 'createSponsoredEvent') {
    const title = sanitizeText(req.title, 80)
    const sponsorName = sanitizeText(req.sponsorName, 60)
    if (!title || !sponsorName) throw { code: 3, message: 'Title and sponsor name required.' }
    const doc: SponsoredEventDoc = {
      id: makeId(nk, 'spon'), submitterId: me, title, sponsorName,
      disclosure: `Sponsored · ${sponsorName}`, status: 'pending', createdAt: now
    }
    updatePilot14(nk, s => ({ state: { ...s, sponsoredEvents: [doc, ...s.sponsoredEvents] }, result: doc }))
    return JSON.stringify({ event: doc })
  }

  if (req.action === 'reviewSponsoredEvent') {
    if (!mod) deny()
    const eventId = sanitizeText(req.eventId, 64)
    const decision = req.decision === 'approve' ? 'approved' : 'declined'
    const res = updatePilot14<TxRes<{ event: SponsoredEventDoc }>>(nk, s => {
      const idx = s.sponsoredEvents.findIndex(e => e.id === eventId)
      if (idx < 0) return { state: s, result: { ok: false, code: 7, message: 'Event not found.' }, write: false }
      const next = { ...s.sponsoredEvents[idx], status: decision as 'approved' | 'declined' }
      return { state: { ...s, sponsoredEvents: s.sponsoredEvents.map((e, i) => (i === idx ? next : e)) }, result: { ok: true, event: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  if (req.action === 'submitPrivacyRequest') {
    const type = sanitizeText(req.type, 24) as PrivacyRequestType
    const note = sanitizeText(req.note, 240)
    if (!privacyRequestTypes.includes(type)) throw { code: 3, message: 'Invalid privacy request type.' }
    const exportSummary = type === 'export'
      ? JSON.stringify({ userId: me, exportedAt: now, includes: ['profile_public_flags', 'real_world_plans_owned', 'privacy_requests'] })
      : undefined
    const doc: PrivacyReqDoc = {
      id: makeId(nk, 'prv'), userId: me, type, note,
      status: type === 'export' ? 'completed' : 'open',
      exportSummary, createdAt: now, completedAt: type === 'export' ? now : null
    }
    updatePilot14(nk, s => ({ state: { ...s, privacyRequests: [doc, ...s.privacyRequests] }, result: doc }))
    return JSON.stringify({ request: doc })
  }

  // --- Opt-in real-world / offline date planning, check-in, mutual photos, privacy-preserving gifts ---
  if (req.action === 'createPlan') {
    const title = sanitizeText(req.title, 80)
    const broadLocation = sanitizeText(req.broadLocation, 60)
    const windowLabel = sanitizeText(req.windowLabel, 60)
    const venueLabel = sanitizeText(req.venueLabel, 80)
    const reservationNote = sanitizeText(req.reservationNote, 160)
    const partnerId = req.partnerId ? sanitizeText(req.partnerId, 64) : null
    if (!title || !broadLocation || !venueLabel) throw { code: 3, message: 'Title, broad location, and venue required.' }
    if (partnerId && (!uid(partnerId) || !permitted(nk, me, partnerId))) deny()
    const plan: RealWorldPlanDoc = {
      id: makeId(nk, 'plan'), ownerId: me, partnerId, title, broadLocation,
      windowLabel: windowLabel || 'Flexible weekend', venueLabel, reservationNote,
      sharedWithPartner: false, trustedContactLabel: '', checkInToken: null,
      checkInDueAt: null, checkInStatus: 'none', safeAt: null, createdAt: now, updatedAt: now
    }
    updateRw14(nk, s => ({ state: { ...s, plans: [plan, ...s.plans] }, result: plan }))
    return JSON.stringify({ plan: { ...plan, shareText: formatOfflineShareText(plan) } })
  }

  if (req.action === 'readPlan') {
    const planId = sanitizeText(req.planId, 64)
    const plan = readRw14(nk).value.plans.find(p => p.id === planId)
    if (!plan || !canViewRealWorldPlan(plan, me)) deny()
    return JSON.stringify({ plan: { ...plan, shareText: formatOfflineShareText(plan) } })
  }

  if (req.action === 'sharePlan') {
    const planId = sanitizeText(req.planId, 64)
    const share = req.share === true
    const res = updateRw14<TxRes<{ plan: RealWorldPlanDoc }>>(nk, s => {
      const idx = s.plans.findIndex(p => p.id === planId)
      if (idx < 0 || s.plans[idx].ownerId !== me) return { state: s, result: { ok: false, code: 7, message: 'Plan unavailable.' }, write: false }
      const next = { ...s.plans[idx], sharedWithPartner: share, updatedAt: now }
      return { state: { ...s, plans: s.plans.map((p, i) => (i === idx ? next : p)) }, result: { ok: true, plan: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  if (req.action === 'setTrustedCheckIn') {
    const planId = sanitizeText(req.planId, 64)
    const label = sanitizeText(req.trustedContactLabel, 60)
    const dueHours = Math.min(72, Math.max(1, Math.floor(Number(req.dueInHours || 3))))
    if (!label) throw { code: 3, message: 'Trusted contact label required.' }
    const token = makeId(nk, 'chk')
    const res = updateRw14<TxRes<{ plan: RealWorldPlanDoc }>>(nk, s => {
      const idx = s.plans.findIndex(p => p.id === planId)
      if (idx < 0 || s.plans[idx].ownerId !== me) return { state: s, result: { ok: false, code: 7, message: 'Plan unavailable.' }, write: false }
      const next: RealWorldPlanDoc = {
        ...s.plans[idx], trustedContactLabel: label, checkInToken: token,
        checkInDueAt: now + dueHours * 3600000, checkInStatus: 'scheduled', safeAt: null, updatedAt: now
      }
      return { state: { ...s, plans: s.plans.map((p, i) => (i === idx ? next : p)) }, result: { ok: true, plan: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  if (req.action === 'markCheckIn') {
    const planId = sanitizeText(req.planId, 64)
    const status = req.status === 'help_needed' ? 'help_needed' : req.status === 'cancelled' ? 'cancelled' : 'safe'
    const res = updateRw14<TxRes<{ plan: RealWorldPlanDoc }>>(nk, s => {
      const idx = s.plans.findIndex(p => p.id === planId)
      if (idx < 0 || s.plans[idx].ownerId !== me) return { state: s, result: { ok: false, code: 7, message: 'Plan unavailable.' }, write: false }
      const next: RealWorldPlanDoc = {
        ...s.plans[idx], checkInStatus: status, safeAt: status === 'safe' ? now : null, updatedAt: now
      }
      return { state: { ...s, plans: s.plans.map((p, i) => (i === idx ? next : p)) }, result: { ok: true, plan: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  if (req.action === 'viewCheckInToken') {
    const token = sanitizeText(req.token, 64)
    const plan = readRw14(nk).value.plans.find(p => p.checkInToken === token && p.checkInStatus !== 'none')
    if (!plan) deny()
    return JSON.stringify({ checkIn: sanitizeCheckInView(plan) })
  }

  if (req.action === 'addMutualPhoto') {
    const partnerId = sanitizeText(req.partnerId, 64)
    const caption = sanitizeText(req.caption, 100)
    const assetRef = sanitizeText(req.assetRef, 120)
    if (!uid(partnerId) || !permitted(nk, me, partnerId) || !caption) throw { code: 3, message: 'Partner and caption required.' }
    const photo: MutualPhotoDoc = {
      id: makeId(nk, 'rph'), ownerId: me, partnerId, caption, assetRef: assetRef || 'local-photo-stub',
      approvals: [me], revoked: false, createdAt: now
    }
    updateRw14(nk, s => ({ state: { ...s, photos: [photo, ...s.photos] }, result: photo }))
    return JSON.stringify({ photo })
  }

  if (req.action === 'approveMutualPhoto' || req.action === 'revokeMutualPhoto') {
    const photoId = sanitizeText(req.photoId, 64)
    const res = updateRw14<TxRes<{ photo: MutualPhotoDoc }>>(nk, s => {
      const idx = s.photos.findIndex(p => p.id === photoId)
      if (idx < 0) return { state: s, result: { ok: false, code: 7, message: 'Photo unavailable.' }, write: false }
      const ph = s.photos[idx]
      if (me !== ph.ownerId && me !== ph.partnerId) return { state: s, result: { ok: false, code: 7, message: 'Access denied.' }, write: false }
      const next: MutualPhotoDoc = req.action === 'revokeMutualPhoto'
        ? { ...ph, revoked: true, approvals: [] }
        : { ...ph, approvals: ph.approvals.includes(me) ? ph.approvals : [...ph.approvals, me] }
      return { state: { ...s, photos: s.photos.map((p, i) => (i === idx ? next : p)) }, result: { ok: true, photo: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify(res)
  }

  if (req.action === 'readMutualPhoto') {
    const photoId = sanitizeText(req.photoId, 64)
    const ph = readRw14(nk).value.photos.find(p => p.id === photoId)
    if (!ph || !canViewMutualPhoto(ph, me)) deny()
    return JSON.stringify({ photo: ph })
  }

  if (req.action === 'createGiftVoucher') {
    const recipientId = sanitizeText(req.recipientId, 64)
    const itemLabel = sanitizeText(req.itemLabel, 80)
    const note = sanitizeText(req.note, 160)
    if (!uid(recipientId) || !permitted(nk, me, recipientId) || !itemLabel) throw { code: 3, message: 'Recipient and item label required.' }
    const gift: GiftVoucherDoc = {
      id: makeId(nk, 'gft'), senderId: me, recipientId, itemLabel, note,
      status: 'issued', recipientDeliveryPref: null, recipientAddressPrivate: null,
      createdAt: now, claimedAt: null
    }
    updateRw14(nk, s => ({ state: { ...s, gifts: [gift, ...s.gifts] }, result: gift }))
    return JSON.stringify({ gift: sanitizeGiftVoucher(gift, me) })
  }

  if (req.action === 'claimGiftVoucher') {
    const giftId = sanitizeText(req.giftId, 64)
    const deliveryPref = sanitizeText(req.deliveryPref, 60) || 'Pickup locker'
    const privateAddr = sanitizeText(req.privateAddress, 180)
    if (!privateAddr) throw { code: 3, message: 'Private delivery details required for claim.' }
    const res = updateRw14<TxRes<{ gift: GiftVoucherDoc }>>(nk, s => {
      const idx = s.gifts.findIndex(g => g.id === giftId)
      if (idx < 0 || s.gifts[idx].recipientId !== me) return { state: s, result: { ok: false, code: 7, message: 'Voucher unavailable.' }, write: false }
      const next: GiftVoucherDoc = {
        ...s.gifts[idx], status: 'claimed', recipientDeliveryPref: deliveryPref,
        recipientAddressPrivate: privateAddr, claimedAt: now
      }
      return { state: { ...s, gifts: s.gifts.map((g, i) => (i === idx ? next : g)) }, result: { ok: true, gift: next } }
    })
    if (!res.ok) throw { code: res.code || 7, message: res.message }
    return JSON.stringify({ gift: sanitizeGiftVoucher(res.gift, me) })
  }

  throw { code: 3, message: 'Unknown pilot14 action.' }
}
