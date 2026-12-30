import {
  assertSession, clock, deny, familyStore, get, list, member, people, permitted, put, uid
} from './store'
import { sanitizeText } from '../shared/life'
import {
  childLifeStage, cleanNursery, computeAdultVisualYears, computePregnancyProgress,
  createSimulatedChild, familyPaths, parentingActivities, resolvePregnancyOutcome,
  type FamilyPath, type NurseryConfig, type ParentingActivity, type SimulatedChild
} from '../shared/family'

type NK = nkruntime.Nakama

type AttemptRecord = {
  attemptId: string
  requestedBy: string
  confirmedBy: string | null
  status: 'pending' | 'resolved'
  roll: number | null
  outcome: 'pregnant' | 'not_pregnant' | null
  startedAt: number | null
  childName: string
  resolvedAt: number | null
}

type FamilyDoc = {
  version: 1
  id: string
  members: string[]
  approvals: Record<string, 'pending' | 'approved' | 'declined'>
  status: 'pending' | 'active' | 'declined' | 'separated'
  path: FamilyPath
  nursery: NurseryConfig
  children: SimulatedChild[]
  milestones: { id: string; title: string; at: number }[]
  album: { id: string; caption: string; by: string; at: number }[]
  activities: { id: string; kind: ParentingActivity; note: string; at: number }[]
  attempts: AttemptRecord[]
  clockScale: number
  adultVisualAging: Record<string, { enabled: boolean; startedAt: number }>
  copiedFrom: string | null
  createdAt: number
  updatedAt: number
}

function nameOf(nk: NK, id: string): string {
  const r = get(nk, people, id)?.value as { profile?: { name?: string } } | undefined
  return r?.profile?.name || 'Resident'
}

function isSuspended(nk: NK, id: string): boolean {
  return !!(get(nk, people, id)?.value as { suspended?: boolean } | undefined)?.suspended
}

function saveFamily(nk: NK, id: string, updater: (doc: FamilyDoc) => FamilyDoc, now: number): FamilyDoc {
  for (let i = 0; i < 6; i++) {
    const row = get(nk, familyStore, id)
    if (!row) deny()
    const next = { ...updater(row.value as FamilyDoc), updatedAt: now }
    try {
      nk.storageWrite([put(familyStore, id, next, row.version)])
      return next
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Family record changed concurrently. Retry.' }
}

export function separatePairFamilies(nk: NK, a: string, b: string, now: number) {
  for (const row of list(nk, familyStore)) {
    const doc = row.value as FamilyDoc
    if (!doc || !Array.isArray(doc.members)) continue
    if (doc.status === 'active' && doc.members.includes(a) && doc.members.includes(b)) {
      const writes: nkruntime.StorageWriteRequest[] = [
        put(familyStore, doc.id, { ...doc, status: 'separated', updatedAt: now }, row.version)
      ]
      for (const mId of doc.members) {
        const copyId = nk.uuidv4()
        writes.push(put(familyStore, copyId, {
          ...doc,
          id: copyId,
          members: [mId],
          approvals: { [mId]: 'approved' },
          status: 'active',
          attempts: doc.attempts.map(at => at.status === 'pending' ? { ...at, status: 'resolved' as const, outcome: 'not_pregnant' as const } : at),
          copiedFrom: doc.id,
          createdAt: now,
          updatedAt: now
        }, '*'))
      }
      try { nk.storageWrite(writes) } catch { /* retry safe */ }
    }
  }
}

function hydrateFamily(nk: NK, doc: FamilyDoc, viewerId: string, now: number) {
  const memberNames: Record<string, string> = {}
  for (const id of doc.members) memberNames[id] = nameOf(nk, id)
  const activePreg = doc.attempts.find(a => a.outcome === 'pregnant' && a.startedAt !== null)
  const pregnancy = activePreg && activePreg.startedAt !== null
    ? { ...computePregnancyProgress(activePreg.startedAt, now, doc.clockScale), attemptId: activePreg.attemptId, childName: activePreg.childName }
    : null
  const aging = doc.adultVisualAging[viewerId] || { enabled: false, startedAt: now }
  return {
    ...doc,
    memberNames,
    pregnancy,
    children: doc.children.map(c => ({ ...c, stage: childLifeStage(c.bornAt, now, doc.clockScale) })),
    adultAging: {
      enabled: aging.enabled,
      startedAt: aging.startedAt,
      virtualYearsAdded: computeAdultVisualYears(aging.startedAt, now, aging.enabled)
    }
  }
}

// Deterministic pseudo-random float in [0, 1) from Nakama UUID entropy.
function randomRoll(nk: NK): number {
  const hex = nk.uuidv4().replace(/-/g, '').slice(0, 8)
  return parseInt(hex, 16) / 0x100000000
}

export const family: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)

  if (req.action === 'self') {
    const items = list(nk, familyStore)
      .map(r => r.value as FamilyDoc)
      .filter(doc => doc && Array.isArray(doc.members) && doc.members.includes(me))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(doc => hydrateFamily(nk, doc, me, now))
    return JSON.stringify({ items, now })
  }

  if (req.action === 'get') {
    const id = String(req.id || '')
    if (!uid(id)) deny()
    const row = get(nk, familyStore, id)
    if (!row) deny()
    const doc = row.value as FamilyDoc
    if (!doc.members.includes(me)) deny()
    return JSON.stringify({ item: hydrateFamily(nk, doc, me, now) })
  }

  if (isSuspended(nk, me)) deny()

  if (req.action === 'proposeFamily') {
    const path: FamilyPath = familyPaths.includes(req.path) ? req.path : 'child_free'
    const members: string[] = [me]
    const partner = req.partnerId ? String(req.partnerId) : ''
    if (partner) {
      if (!uid(partner) || partner === me || !permitted(nk, me, partner)) deny()
      members.push(partner)
    }
    const approvals: FamilyDoc['approvals'] = { [me]: 'approved' }
    if (partner) approvals[partner] = 'pending'
    const active = members.length === 1
    const doc: FamilyDoc = {
      version: 1,
      id: nk.uuidv4(),
      members,
      approvals,
      status: active ? 'active' : 'pending',
      path,
      nursery: cleanNursery({}),
      children: [],
      milestones: [],
      album: [],
      activities: [],
      attempts: [],
      clockScale: 1,
      adultVisualAging: { [me]: { enabled: false, startedAt: now } },
      copiedFrom: null,
      createdAt: now,
      updatedAt: now
    }
    nk.storageWrite([put(familyStore, doc.id, doc, '*')])
    return JSON.stringify({ item: hydrateFamily(nk, doc, me, now) })
  }

  const id = String(req.id || '')
  if (!uid(id)) deny()

  if (req.action === 'respondFamily') {
    const accept = req.accept === true
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'pending') deny()
      const approvals: FamilyDoc['approvals'] = { ...doc.approvals, [me]: accept ? 'approved' : 'declined' }
      return { ...doc, approvals, status: accept ? 'active' : 'declined' }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'choosePath') {
    const path: FamilyPath = familyPaths.includes(req.path) ? req.path : 'child_free'
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, path }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'adopt') {
    const childName = sanitizeText(req.name, 30) || 'Little Star'
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      const child = createSimulatedChild('ch-' + nk.uuidv4().slice(0, 8), childName, 'adoption', now)
      return {
        ...doc,
        path: 'adoption',
        children: [...doc.children, child],
        milestones: [{ id: 'ms-' + nk.uuidv4().slice(0, 6), title: `Welcomed ${child.name} through adoption`, at: now }, ...doc.milestones].slice(0, 30)
      }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'proposeAttempt') {
    const attemptId = sanitizeText(req.attemptId, 64) || nk.uuidv4()
    const childName = sanitizeText(req.childName, 30) || 'Sunrise'
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      if (doc.path !== 'pregnancy') throw { code: 3, message: 'Switch family path to pregnancy first.' }
      if (doc.attempts.some(a => a.attemptId === attemptId)) return doc
      const rec: AttemptRecord = {
        attemptId,
        requestedBy: me,
        confirmedBy: doc.members.length === 1 ? me : null,
        status: doc.members.length === 1 ? 'resolved' : 'pending',
        roll: null,
        outcome: null,
        startedAt: null,
        childName,
        resolvedAt: null
      }
      if (doc.members.length === 1) {
        const useTest = ctx.env.DATEE_MODE === 'test' && Number.isFinite(Number(req.testForceRoll))
        const roll = useTest ? Math.max(0, Math.min(0.9999, Number(req.testForceRoll))) : randomRoll(nk)
        rec.roll = roll
        rec.outcome = resolvePregnancyOutcome(roll)
        rec.resolvedAt = now
        if (rec.outcome === 'pregnant') rec.startedAt = now
      }
      return { ...doc, attempts: [rec, ...doc.attempts].slice(0, 30) }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'confirmAttempt') {
    const attemptId = sanitizeText(req.attemptId, 64)
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      const idx = doc.attempts.findIndex(a => a.attemptId === attemptId)
      if (idx < 0) deny()
      const existing = doc.attempts[idx]
      // Idempotent: retrying confirmAttempt always returns the EXACT stored outcome!
      if (existing.status === 'resolved') return doc
      if (existing.requestedBy === me) throw { code: 7, message: 'Partner must confirm this mutually agreed attempt.' }
      const useTest = ctx.env.DATEE_MODE === 'test' && Number.isFinite(Number(req.testForceRoll))
      const roll = useTest ? Math.max(0, Math.min(0.9999, Number(req.testForceRoll))) : randomRoll(nk)
      const outcome = resolvePregnancyOutcome(roll)
      const resolved: AttemptRecord = {
        ...existing,
        confirmedBy: me,
        status: 'resolved',
        roll,
        outcome,
        startedAt: outcome === 'pregnant' ? now : null,
        resolvedAt: now
      }
      const nextAttempts = [...doc.attempts]
      nextAttempts[idx] = resolved
      return { ...doc, attempts: nextAttempts }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'completePregnancy') {
    const attemptId = sanitizeText(req.attemptId, 64)
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      const at = doc.attempts.find(a => a.attemptId === attemptId && a.outcome === 'pregnant' && a.startedAt !== null)
      if (!at || at.startedAt === null) deny()
      const prog = computePregnancyProgress(at.startedAt, now, doc.clockScale)
      if (!prog.complete) throw { code: 3, message: 'Pregnancy timeline has not reached 10 virtual months yet.' }
      if (doc.children.some(c => c.id === 'preg-' + attemptId)) return doc
      const child = createSimulatedChild('preg-' + attemptId, at.childName, 'pregnancy', now)
      return {
        ...doc,
        children: [...doc.children, child],
        milestones: [{ id: 'ms-' + nk.uuidv4().slice(0, 6), title: `Welcomed ${child.name} after 10 virtual months`, at: now }, ...doc.milestones].slice(0, 30)
      }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'decorateNursery') {
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, nursery: cleanNursery(req.nursery) }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'addMilestone') {
    const title = sanitizeText(req.title, 80)
    if (!title) throw { code: 3, message: 'Enter a milestone title.' }
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, milestones: [{ id: 'ms-' + nk.uuidv4().slice(0, 6), title, at: now }, ...doc.milestones].slice(0, 30) }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'addAlbumEntry') {
    const caption = sanitizeText(req.caption, 140)
    if (!caption) throw { code: 3, message: 'Enter a caption.' }
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, album: [{ id: 'alb-' + nk.uuidv4().slice(0, 6), caption, by: nameOf(nk, me), at: now }, ...doc.album].slice(0, 30) }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'parentingActivity') {
    const kind = req.kind as ParentingActivity
    if (!parentingActivities.includes(kind)) throw { code: 3, message: 'Invalid activity.' }
    const note = sanitizeText(req.note, 140)
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, activities: [{ id: 'act-' + nk.uuidv4().slice(0, 6), kind, note, at: now }, ...doc.activities].slice(0, 30) }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'setClockScale') {
    const scale = Math.max(1, Math.min(100000, Number(req.scale) || 1))
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, clockScale: scale }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'setAdultAging') {
    const enabled = req.enabled === true
    const saved = saveFamily(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, adultVisualAging: { ...doc.adultVisualAging, [me]: { enabled, startedAt: doc.adultVisualAging[me]?.startedAt || now } } }
    }, now)
    return JSON.stringify({ item: hydrateFamily(nk, saved, me, now) })
  }

  if (req.action === 'withdraw') {
    const row = get(nk, familyStore, id)
    if (!row) deny()
    const doc = row.value as FamilyDoc
    if (!doc.members.includes(me) || doc.status === 'separated') deny()
    const writes: nkruntime.StorageWriteRequest[] = [
      put(familyStore, doc.id, { ...doc, status: 'separated', updatedAt: now }, row.version)
    ]
    let myCopy: FamilyDoc | null = null
    for (const mId of doc.members) {
      const copyId = nk.uuidv4()
      const copy: FamilyDoc = {
        ...doc,
        id: copyId,
        members: [mId],
        approvals: { [mId]: 'approved' },
        status: 'active',
        attempts: doc.attempts.map(at => at.status === 'pending' ? { ...at, status: 'resolved' as const, outcome: 'not_pregnant' as const } : at),
        copiedFrom: doc.id,
        createdAt: now,
        updatedAt: now
      }
      if (mId === me) myCopy = copy
      writes.push(put(familyStore, copyId, copy, '*'))
    }
    nk.storageWrite(writes)
    return JSON.stringify({ separated: true, privateCopy: myCopy ? hydrateFamily(nk, myCopy, me, now) : null })
  }

  throw { code: 3, message: 'Unknown family action' }
}
