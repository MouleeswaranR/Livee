import {
  assertSession, auth, clock, consentAudit, deny, get, list, member, memStore, people, permitted, put, uid
} from './store'
import { sanitizeText } from '../shared/life'
import {
  buildScrapbookExport, canAccessMemory, isCapsuleUnlocked, sanitizeReplaySnapshot,
  scrapbookCategories, treeStage,
  type ReplaySnapshot, type ScrapbookCategory, type ScrapbookEntry, type TimeCapsule
} from '../shared/memories'

type NK = nkruntime.Nakama

type LandmarkDoc = { id: string; baseName: string; customName: string; namedBy: string; at: number }
type AnniversaryDoc = { id: string; title: string; dateIso: string; surpriseNote: string; at: number }
type PhotoDoc = { id: string; caption: string; sceneRef: string; uploadedBy: string; removed: boolean; at: number }

type BookDoc = {
  version: 1
  id: string
  title: string
  members: string[]
  status: 'active' | 'revoked'
  revokedBy: string[]
  entries: ScrapbookEntry[]
  capsules: TimeCapsule[]
  landmarks: LandmarkDoc[]
  anniversaries: AnniversaryDoc[]
  photos: PhotoDoc[]
  replays: ReplaySnapshot[]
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

function writeConsentAudit(nk: NK, bookId: string, members: string[], actorId: string, event: string, detail: string, now: number) {
  const id = 'ca-' + nk.uuidv4()
  nk.storageWrite([put(consentAudit, id, { id, bookId, members: [...members], actorId, event, detail, at: now }, '*')])
}

function saveBook(nk: NK, id: string, updater: (doc: BookDoc) => BookDoc, now: number): BookDoc {
  for (let i = 0; i < 6; i++) {
    const row = get(nk, memStore, id)
    if (!row) deny()
    const next = { ...updater(row.value as BookDoc), updatedAt: now }
    try {
      nk.storageWrite([put(memStore, id, next, row.version)])
      return next
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Scrapbook changed concurrently. Retry.' }
}

export function revokePairMemories(nk: NK, a: string, b: string, now: number, reason = 'revoked') {
  for (const row of list(nk, memStore)) {
    const doc = row.value as BookDoc
    if (!doc || !Array.isArray(doc.members) || doc.status === 'revoked') continue
    if (doc.members.includes(a) && doc.members.includes(b)) {
      const revokedBy = doc.revokedBy.includes(a) ? doc.revokedBy : [...doc.revokedBy, a]
      const next: BookDoc = {
        ...doc,
        status: 'revoked',
        revokedBy,
        replays: doc.replays.map(r => ({ ...r, withdrawn: true })),
        updatedAt: now
      }
      try {
        nk.storageWrite([put(memStore, doc.id, next, row.version)])
        writeConsentAudit(nk, doc.id, doc.members, a, reason, 'Memory, map, replay, photo, and export access revoked.', now)
      } catch { /* retry safe */ }
    }
  }
}

export function revokeAllUserMemories(nk: NK, userId: string, now: number, reason = 'account_closed') {
  for (const row of list(nk, memStore)) {
    const doc = row.value as BookDoc
    if (!doc || !Array.isArray(doc.members) || doc.status === 'revoked') continue
    if (doc.members.includes(userId)) {
      const revokedBy = doc.revokedBy.includes(userId) ? doc.revokedBy : [...doc.revokedBy, userId]
      const next: BookDoc = {
        ...doc,
        status: 'revoked',
        revokedBy,
        replays: doc.replays.map(r => ({ ...r, withdrawn: true })),
        updatedAt: now
      }
      try {
        nk.storageWrite([put(memStore, doc.id, next, row.version)])
        writeConsentAudit(nk, doc.id, doc.members, userId, reason, 'Memory, map, replay, photo, and export access revoked.', now)
      } catch { /* retry safe */ }
    }
  }
}

function hydrateBook(nk: NK, doc: BookDoc, viewerId: string, now: number) {
  const memberNames: Record<string, string> = {}
  for (const id of doc.members) memberNames[id] = nameOf(nk, id)
  const visibleEntries = doc.entries.filter(e => e.removedBy.length === 0)
  const approvedCount = visibleEntries.filter(e => doc.members.every(m => e.approvedBy.includes(m))).length
  const unlockedCount = doc.capsules.filter(c => isCapsuleUnlocked(c, now)).length
  const approvedReplays = doc.replays.filter(r => !r.withdrawn && doc.members.every(m => r.approvedBy.includes(m))).length
  const milestones = approvedCount + unlockedCount + doc.landmarks.length + approvedReplays
  return {
    id: doc.id,
    title: doc.title,
    members: doc.members,
    memberNames,
    status: doc.status,
    tree: treeStage(milestones),
    milestoneCount: milestones,
    entries: visibleEntries.map(e => ({
      ...e,
      fullyApproved: doc.members.every(m => e.approvedBy.includes(m))
    })),
    capsules: doc.capsules.map(c => {
      const unlocked = isCapsuleUnlocked(c, now)
      return {
        id: c.id,
        title: c.title,
        writtenBy: c.writtenBy,
        unlockAt: c.unlockAt,
        unlocked,
        body: unlocked || c.writtenBy === viewerId ? c.body : null
      }
    }),
    landmarks: doc.landmarks,
    anniversaries: doc.anniversaries,
    photos: doc.photos.filter(p => !p.removed),
    replays: doc.replays.filter(r => !r.withdrawn).map(r => ({
      ...r,
      fullyApproved: doc.members.every(m => r.approvedBy.includes(m))
    })),
    now
  }
}

export const memories: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)

  // Moderator-only restricted consent audit history (preserved after revocation/deletion).
  if (req.action === 'consentAudit') {
    if (!get(nk, auth, 'moderator-' + me) || isSuspended(nk, me)) deny()
    const items = list(nk, consentAudit)
      .map(r => r.value)
      .sort((a, b) => Number(b.at || 0) - Number(a.at || 0))
    return JSON.stringify({ items })
  }

  if (req.action === 'listBooks') {
    const items = list(nk, memStore)
      .map(r => r.value as BookDoc)
      .filter(doc => doc && canAccessMemory(doc, me))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(doc => hydrateBook(nk, doc, me, now))
    return JSON.stringify({ items, now })
  }

  if (isSuspended(nk, me)) deny()

  if (req.action === 'createBook') {
    const partner = String(req.partnerId || '')
    if (!uid(partner) || partner === me || !permitted(nk, me, partner)) deny()
    const doc: BookDoc = {
      version: 1,
      id: nk.uuidv4(),
      title: sanitizeText(req.title, 60) || 'Our Story',
      members: [me, partner],
      status: 'active',
      revokedBy: [],
      entries: [],
      capsules: [],
      landmarks: [],
      anniversaries: [],
      photos: [],
      replays: [],
      createdAt: now,
      updatedAt: now
    }
    nk.storageWrite([put(memStore, doc.id, doc, '*')])
    writeConsentAudit(nk, doc.id, doc.members, me, 'book_created', 'Shared scrapbook initialized.', now)
    return JSON.stringify({ book: hydrateBook(nk, doc, me, now) })
  }

  const bookId = String(req.bookId || req.id || '')
  if (!uid(bookId)) deny()

  if (req.action === 'getBook') {
    const row = get(nk, memStore, bookId)
    if (!row) deny()
    const doc = row.value as BookDoc
    if (!canAccessMemory(doc, me)) deny()
    return JSON.stringify({ book: hydrateBook(nk, doc, me, now) })
  }

  if (req.action === 'addEntry') {
    const category = req.category as ScrapbookCategory
    const title = sanitizeText(req.title, 60)
    const note = sanitizeText(req.note, 260)
    if (!scrapbookCategories.includes(category) || !title) throw { code: 3, message: 'Pick a category and title.' }
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const entry: ScrapbookEntry = {
        id: 'ent-' + nk.uuidv4().slice(0, 8),
        category, title, note, createdBy: me, approvedBy: [me], removedBy: [], createdAt: now
      }
      return { ...doc, entries: [entry, ...doc.entries].slice(0, 80) }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'approveEntry') {
    const entryId = String(req.entryId || '')
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const entries = doc.entries.map(e => {
        if (e.id !== entryId || e.removedBy.length > 0) return e
        return e.approvedBy.includes(me) ? e : { ...e, approvedBy: [...e.approvedBy, me] }
      })
      return { ...doc, entries }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'removeEntry') {
    const entryId = String(req.entryId || '')
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const entries = doc.entries.map(e => {
        if (e.id !== entryId) return e
        return e.removedBy.includes(me) ? e : { ...e, removedBy: [...e.removedBy, me] }
      })
      return { ...doc, entries }
    }, now)
    writeConsentAudit(nk, bookId, saved.members, me, 'entry_removed', `Entry ${entryId} removed from views and exports.`, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'addCapsule') {
    const title = sanitizeText(req.title, 60)
    const body = sanitizeText(req.body, 400)
    const unlockAt = Number(req.unlockAt)
    if (!title || !body || !Number.isFinite(unlockAt)) throw { code: 3, message: 'Provide capsule title, letter, and unlock date.' }
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const cap: TimeCapsule = { id: 'cap-' + nk.uuidv4().slice(0, 8), title, body, writtenBy: me, unlockAt, createdAt: now }
      return { ...doc, capsules: [cap, ...doc.capsules].slice(0, 30) }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'openCapsule') {
    const capId = String(req.capsuleId || '')
    const row = get(nk, memStore, bookId)
    if (!row) deny()
    const doc = row.value as BookDoc
    if (!canAccessMemory(doc, me)) deny()
    const cap = doc.capsules.find(c => c.id === capId)
    if (!cap) deny()
    if (!isCapsuleUnlocked(cap, now)) throw { code: 7, message: 'This time capsule is still sealed until its calendar date.' }
    return JSON.stringify({ capsule: cap })
  }

  if (req.action === 'nameLandmark') {
    const baseName = sanitizeText(req.baseName, 40) || 'Hidden Waterfall'
    const customName = sanitizeText(req.customName, 40)
    if (!customName) throw { code: 3, message: 'Provide a custom landmark name.' }
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const lm: LandmarkDoc = { id: 'lm-' + nk.uuidv4().slice(0, 8), baseName, customName, namedBy: me, at: now }
      return { ...doc, landmarks: [lm, ...doc.landmarks].slice(0, 20) }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'addAnniversary') {
    const title = sanitizeText(req.title, 60)
    const dateIso = sanitizeText(req.dateIso, 20)
    const surpriseNote = sanitizeText(req.surpriseNote, 200)
    if (!title || !dateIso) throw { code: 3, message: 'Provide title and date.' }
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      return { ...doc, anniversaries: [{ id: 'an-' + nk.uuidv4().slice(0, 8), title, dateIso, surpriseNote, at: now }, ...doc.anniversaries].slice(0, 20) }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'addPhoto') {
    const caption = sanitizeText(req.caption, 120)
    const sceneRef = sanitizeText(req.sceneRef, 60) || 'Sunset Beach'
    if (!caption) throw { code: 3, message: 'Provide a photo caption.' }
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const p: PhotoDoc = { id: 'ph-' + nk.uuidv4().slice(0, 8), caption, sceneRef, uploadedBy: me, removed: false, at: now }
      return { ...doc, photos: [p, ...doc.photos].slice(0, 40) }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'deletePhoto') {
    const photoId = String(req.photoId || '')
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      return { ...doc, photos: doc.photos.map(p => p.id === photoId ? { ...p, removed: true } : p) }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'saveReplay') {
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const rep = sanitizeReplaySnapshot(req.replay, 'rep-' + nk.uuidv4().slice(0, 8), me, now)
      return { ...doc, replays: [rep, ...doc.replays].slice(0, 20) }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'approveReplay') {
    const replayId = String(req.replayId || '')
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      const replays = doc.replays.map(r => {
        if (r.id !== replayId || r.withdrawn) return r
        return r.approvedBy.includes(me) ? r : { ...r, approvedBy: [...r.approvedBy, me] }
      })
      return { ...doc, replays }
    }, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'openReplay') {
    const replayId = String(req.replayId || '')
    const row = get(nk, memStore, bookId)
    if (!row) deny()
    const doc = row.value as BookDoc
    if (!canAccessMemory(doc, me)) deny()
    const rep = doc.replays.find(r => r.id === replayId && !r.withdrawn)
    if (!rep) deny()
    if (!doc.members.every(m => rep.approvedBy.includes(m))) deny()
    return JSON.stringify({ replay: rep })
  }

  if (req.action === 'withdrawReplay') {
    const replayId = String(req.replayId || '')
    const saved = saveBook(nk, bookId, doc => {
      if (!canAccessMemory(doc, me)) deny()
      return { ...doc, replays: doc.replays.map(r => r.id === replayId ? { ...r, withdrawn: true } : r) }
    }, now)
    writeConsentAudit(nk, bookId, saved.members, me, 'replay_withdrawn', `Replay ${replayId} withdrawn.`, now)
    return JSON.stringify({ book: hydrateBook(nk, saved, me, now) })
  }

  if (req.action === 'exportBook') {
    const row = get(nk, memStore, bookId)
    if (!row) deny()
    const doc = row.value as BookDoc
    if (!canAccessMemory(doc, me)) deny()
    return JSON.stringify({
      exportBook: buildScrapbookExport({
        title: doc.title,
        members: doc.members,
        entries: doc.entries,
        capsules: doc.capsules,
        landmarks: doc.landmarks,
        replays: doc.replays,
        now
      })
    })
  }

  if (req.action === 'revokeBook') {
    const saved = saveBook(nk, bookId, doc => {
      if (!doc.members.includes(me)) deny()
      return {
        ...doc,
        status: 'revoked',
        revokedBy: doc.revokedBy.includes(me) ? doc.revokedBy : [...doc.revokedBy, me],
        replays: doc.replays.map(r => ({ ...r, withdrawn: true }))
      }
    }, now)
    writeConsentAudit(nk, bookId, saved.members, me, 'book_revoked', 'Participant revoked scrapbook, map, photo, replay, and export permissions.', now)
    return JSON.stringify({ revoked: true })
  }

  throw { code: 3, message: 'Unknown memories action' }
}
