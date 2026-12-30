import {
  assertSession, clock, deny, get, list, member, people, permitted, put, relStore, uid
} from './store'
import { revokePairSocial } from './cafe'
import { revokeSharedOnSeparation } from './shared_home'
import { separatePairFamilies } from './family'
import { revokePairMemories } from './memories'
import { sanitizeText } from '../shared/life'
import {
  allApproved, cleanCeremony, cleanLabels, gestureExpiryMs, gestureKinds, proposalExpiryMs,
  resolveSeparation, validateShares, visibilityScopes,
  type AssetKind, type AssetResolution, type Ceremony, type GestureKind,
  type RelationshipLabel, type SharedAsset, type TransferOverride, type VisibilityScope
} from '../shared/relationship'

type NK = nkruntime.Nakama

type GestureRecord = {
  id: string
  from: string
  to: string
  kind: GestureKind
  status: 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired'
  createdAt: number
  expiresAt: number
  note?: string
}

type AgreementRecord = {
  version: 1
  id: string
  proposer: string
  members: string[]
  affectedIds: string[]
  approvals: Record<string, 'pending' | 'approved' | 'declined'>
  labels: RelationshipLabel[]
  intentions: string[]
  customLabel: string
  visibility: VisibilityScope
  status: 'pending' | 'active' | 'declined' | 'ended'
  ceremony: Ceremony
  sharedKeyActive: boolean
  memoryAccessRevoked: boolean
  photoAccessRevoked: boolean
  assets: SharedAsset[]
  gestures: GestureRecord[]
  settlementStatus: 'none' | 'pending' | 'proposed' | 'settled'
  settlementProposal: { by: string; overrides: TransferOverride[]; acceptedBy: string[] } | null
  resolution: AssetResolution[] | null
  endedBy: string | null
  endedAt: number | null
  createdAt: number
  expiresAt: number
  updatedAt: number
}

function nameOf(nk: NK, id: string): string {
  const r = get(nk, people, id)?.value as { profile?: { name?: string } } | undefined
  return r?.profile?.name || 'Resident'
}

function isSuspended(nk: NK, id: string): boolean {
  return !!(get(nk, people, id)?.value as { suspended?: boolean } | undefined)?.suspended
}

function closeAgreement(nk: NK, ag: AgreementRecord, endedBy: string, now: number): AgreementRecord {
  const closedGestures = ag.gestures.map(g =>
    g.status === 'pending' ? { ...g, status: 'revoked' as const } : g
  )
  // Revoke any active social café/beach sessions, shared homes, guests, and memory access immediately.
  for (let i = 0; i < ag.members.length; i++) {
    for (let j = i + 1; j < ag.members.length; j++) {
      revokePairSocial(nk, ag.members[i], ag.members[j], now)
      separatePairFamilies(nk, ag.members[i], ag.members[j], now)
      revokePairMemories(nk, ag.members[i], ag.members[j], now, 'agreement_ended')
    }
  }
  revokeSharedOnSeparation(nk, ag.id, ag.members, now)
  return {
    ...ag,
    status: ag.status === 'pending' ? 'declined' : 'ended',
    sharedKeyActive: false,
    memoryAccessRevoked: true,
    photoAccessRevoked: true,
    gestures: closedGestures,
    settlementStatus: ag.status === 'active' ? (ag.assets.length ? 'pending' : 'settled') : ag.settlementStatus,
    resolution: ag.status === 'active' && !ag.assets.length ? [] : ag.resolution,
    endedBy,
    endedAt: now,
    updatedAt: now
  }
}

export function revokePairRelationships(nk: NK, a: string, b: string, now: number) {
  for (const row of list(nk, relStore)) {
    const ag = row.value as AgreementRecord
    if (!ag || !Array.isArray(ag.members)) continue
    if (ag.members.includes(a) && ag.members.includes(b) && (ag.status === 'active' || ag.status === 'pending')) {
      const closed = closeAgreement(nk, ag, a, now)
      try { nk.storageWrite([put(relStore, ag.id, closed, row.version)]) } catch { /* retry safe */ }
    }
  }
}

export function revokeAllRelationships(nk: NK, userId: string, now: number) {
  for (const row of list(nk, relStore)) {
    const ag = row.value as AgreementRecord
    if (!ag || !Array.isArray(ag.members)) continue
    if (ag.members.includes(userId) && (ag.status === 'active' || ag.status === 'pending')) {
      const closed = closeAgreement(nk, ag, userId, now)
      try { nk.storageWrite([put(relStore, ag.id, closed, row.version)]) } catch { /* retry safe */ }
    }
  }
}

function hydrateAgreement(nk: NK, ag: AgreementRecord, now: number) {
  const gestures = ag.gestures.map(g =>
    g.status === 'pending' && g.expiresAt <= now ? { ...g, status: 'expired' as const } : g
  )
  const memberNames: Record<string, string> = {}
  for (const id of ag.affectedIds) memberNames[id] = nameOf(nk, id)
  return { ...ag, gestures, memberNames }
}

function saveAgreement(nk: NK, id: string, updater: (ag: AgreementRecord) => AgreementRecord, now: number): AgreementRecord {
  for (let i = 0; i < 6; i++) {
    const row = get(nk, relStore, id)
    if (!row) deny()
    const next = { ...updater(row.value as AgreementRecord), updatedAt: now }
    try {
      nk.storageWrite([put(relStore, id, next, row.version)])
      return next
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Agreement changed concurrently. Retry.' }
}

function isMemberOrAffected(ag: AgreementRecord, id: string): boolean {
  return ag.members.includes(id) || ag.affectedIds.includes(id)
}

export const relationship: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)

  if (req.action === 'self') {
    const mine = list(nk, relStore)
      .map(r => r.value as AgreementRecord)
      .filter(ag => ag && Array.isArray(ag.affectedIds) && ag.affectedIds.includes(me))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(ag => hydrateAgreement(nk, ag, now))
    return JSON.stringify({ items: mine, now })
  }

  if (req.action === 'get') {
    const id = String(req.id || '')
    if (!uid(id)) deny()
    const row = get(nk, relStore, id)
    if (!row) deny()
    const ag = row.value as AgreementRecord
    if (!isMemberOrAffected(ag, me)) deny()
    return JSON.stringify({ item: hydrateAgreement(nk, ag, now) })
  }

  if (isSuspended(nk, me)) deny()

  if (req.action === 'propose') {
    const rawTargets = Array.isArray(req.partners) ? req.partners : [req.target]
    const members: string[] = [me]
    for (const t of rawTargets) {
      if (!uid(t) || t === me || members.includes(t)) continue
      if (!permitted(nk, me, t)) deny()
      members.push(t)
    }
    if (members.length < 2) throw { code: 3, message: 'Choose at least one eligible partner.' }

    // Affected IDs include every member plus any existing active partners requested for CNM consent.
    const affectedIds = [...members]
    if (Array.isArray(req.existingAffected)) {
      for (const id of req.existingAffected) {
        if (uid(id) && !affectedIds.includes(id) && permitted(nk, me, id)) affectedIds.push(id)
      }
    }
    const labels = cleanLabels(req.labels)
    if (!labels.length) throw { code: 3, message: 'Select at least one relationship label.' }
    const intentions = Array.isArray(req.intentions)
      ? req.intentions.map((x: unknown) => sanitizeText(x, 40)).filter(Boolean).slice(0, 5)
      : []
    const visibility: VisibilityScope = visibilityScopes.includes(req.visibility) ? req.visibility : 'private'
    const approvals: Record<string, 'pending' | 'approved' | 'declined'> = {}
    for (const id of affectedIds) approvals[id] = id === me ? 'approved' : 'pending'

    const ag: AgreementRecord = {
      version: 1,
      id: nk.uuidv4(),
      proposer: me,
      members,
      affectedIds,
      approvals,
      labels,
      intentions,
      customLabel: sanitizeText(req.customLabel, 40),
      visibility,
      status: 'pending',
      ceremony: cleanCeremony(req.ceremony),
      sharedKeyActive: false,
      memoryAccessRevoked: false,
      photoAccessRevoked: false,
      assets: [],
      gestures: [],
      settlementStatus: 'none',
      settlementProposal: null,
      resolution: null,
      endedBy: null,
      endedAt: null,
      createdAt: now,
      expiresAt: now + proposalExpiryMs,
      updatedAt: now
    }
    nk.storageWrite([put(relStore, ag.id, ag, '*')])
    return JSON.stringify({ item: hydrateAgreement(nk, ag, now) })
  }

  const agId = String(req.id || '')
  if (!uid(agId)) deny()

  if (req.action === 'respondProposal') {
    const decision: 'approved' | 'declined' | null = req.decision === 'approve' ? 'approved' : req.decision === 'decline' ? 'declined' : null
    if (!decision) throw { code: 3, message: 'Invalid response.' }
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.affectedIds.includes(me)) deny()
      if (ag.status !== 'pending' || ag.expiresAt <= now) deny()
      const approvals: AgreementRecord['approvals'] = { ...ag.approvals, [me]: decision }
      if (decision === 'declined') {
        return { ...ag, approvals, status: 'declined', sharedKeyActive: false }
      }
      const active = allApproved(ag.affectedIds, approvals)
      return { ...ag, approvals, status: active ? 'active' : 'pending', sharedKeyActive: active }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'updateVisibility') {
    const visibility: VisibilityScope = visibilityScopes.includes(req.visibility) ? req.visibility : 'private'
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me) || ag.status !== 'active') deny()
      return { ...ag, visibility }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'ceremony') {
    const ceremony = cleanCeremony(req.ceremony)
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me) || ag.status !== 'active') deny()
      return { ...ag, ceremony }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'requestGesture') {
    const kind = req.kind as GestureKind
    const to = String(req.to || '')
    if (!gestureKinds.includes(kind) || !uid(to) || to === me) throw { code: 3, message: 'Choose a valid gesture and partner.' }
    if (!permitted(nk, me, to)) deny()
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me) || !ag.members.includes(to) || ag.status !== 'active' || !ag.sharedKeyActive) deny()
      const g: GestureRecord = {
        id: nk.uuidv4(),
        from: me,
        to,
        kind,
        status: 'pending',
        createdAt: now,
        expiresAt: now + gestureExpiryMs,
        note: kind === 'kiss_hearts' ? 'Consensual affection only — no family effect.' : undefined
      }
      return { ...ag, gestures: [g, ...ag.gestures].slice(0, 30) }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'respondGesture') {
    const gestureId = String(req.gestureId || '')
    const resp = req.decision as 'accept' | 'decline' | 'revoke'
    if (!['accept', 'decline', 'revoke'].includes(resp)) throw { code: 3, message: 'Invalid gesture response.' }
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me)) deny()
      const idx = ag.gestures.findIndex(g => g.id === gestureId)
      if (idx < 0) deny()
      const g = ag.gestures[idx]
      if (resp === 'revoke') {
        if (g.from !== me && g.to !== me) deny()
        const nextG = [...ag.gestures]
        nextG[idx] = { ...g, status: 'revoked' }
        return { ...ag, gestures: nextG }
      }
      if (g.to !== me || g.status !== 'pending' || g.expiresAt <= now) deny()
      const nextG = [...ag.gestures]
      nextG[idx] = { ...g, status: resp === 'accept' ? 'accepted' : 'declined' }
      return { ...ag, gestures: nextG }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'addAsset') {
    const allowed: AssetKind[] = [
      'individual_purchase', 'gift', 'date_ticket', 'joint_property',
      'joint_business', 'free_shared_design', 'pet', 'family_storyline'
    ]
    const kind = req.kind as AssetKind
    const title = sanitizeText(req.title, 60)
    if (!allowed.includes(kind) || !title) throw { code: 3, message: 'Invalid ownership record.' }
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me) || ag.status !== 'active') deny()
      const asset: SharedAsset = { id: 'ast-' + nk.uuidv4().slice(0, 8), kind, title, members: [...ag.members] }
      if (kind === 'individual_purchase' || kind === 'date_ticket') {
        asset.recordedBuyerId = ag.members.includes(req.recordedBuyerId) ? req.recordedBuyerId : me
      }
      if (kind === 'gift') {
        const rec = String(req.recipientId || '')
        asset.recipientId = ag.members.includes(rec) ? rec : ag.members.find(x => x !== me) || me
      }
      if (kind === 'joint_property' || kind === 'joint_business') {
        const rawShares = (req.shares && typeof req.shares === 'object' ? req.shares : {}) as Record<string, number>
        if (!validateShares(ag.members, rawShares)) throw { code: 3, message: 'Ownership shares must total 100%.' }
        asset.shares = rawShares
      }
      return { ...ag, assets: [...ag.assets, asset].slice(-40) }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'leave') {
    const saved = saveAgreement(nk, agId, ag => {
      if (!isMemberOrAffected(ag, me)) deny()
      if (ag.status === 'ended' || ag.status === 'declined') return ag
      return closeAgreement(nk, ag, me, now)
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'proposeSettlement') {
    const overrides: TransferOverride[] = Array.isArray(req.overrides) ? req.overrides.slice(0, 40) : []
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me) || ag.status !== 'ended') deny()
      return {
        ...ag,
        settlementStatus: 'proposed',
        settlementProposal: { by: me, overrides, acceptedBy: [me] }
      }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'acceptSettlement') {
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me) || ag.status !== 'ended' || !ag.settlementProposal) deny()
      const acceptedBy = ag.settlementProposal.acceptedBy.includes(me)
        ? ag.settlementProposal.acceptedBy
        : [...ag.settlementProposal.acceptedBy, me]
      const done = ag.members.every(id => acceptedBy.includes(id))
      return {
        ...ag,
        settlementProposal: { ...ag.settlementProposal, acceptedBy },
        settlementStatus: done ? 'settled' : 'proposed',
        resolution: done ? resolveSeparation(ag.assets, ag.members, ag.settlementProposal.overrides) : ag.resolution
      }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  if (req.action === 'settleDefault') {
    const saved = saveAgreement(nk, agId, ag => {
      if (!ag.members.includes(me) || ag.status !== 'ended') deny()
      return {
        ...ag,
        settlementStatus: 'settled',
        resolution: resolveSeparation(ag.assets, ag.members, [])
      }
    }, now)
    return JSON.stringify({ item: hydrateAgreement(nk, saved, now) })
  }

  throw { code: 3, message: 'Unknown relationship action' }
}
