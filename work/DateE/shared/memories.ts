import { sanitizeText } from './life.ts'

export const scrapbookCategories = [
  'first_meeting',
  'activity',
  'photo',
  'gift',
  'anniversary',
  'travel',
  'discovery'
] as const
export type ScrapbookCategory = typeof scrapbookCategories[number]

export const categoryTitles: Record<ScrapbookCategory, string> = {
  first_meeting: 'First meeting',
  activity: 'Shared activity',
  photo: 'Photo memory',
  gift: 'Gift exchanged',
  anniversary: 'Anniversary',
  travel: 'Travel memory',
  discovery: 'Named discovery'
}

export type TreeStage = {
  id: 'seedling' | 'sprout' | 'blooming_sapling' | 'lantern_tree' | 'grand_canopy'
  label: string
  leaves: number
}

export function treeStage(milestoneCount: number): TreeStage {
  const n = Math.max(0, Math.floor(milestoneCount))
  if (n >= 9) return { id: 'grand_canopy', label: 'Grand canopy', leaves: 9 }
  if (n >= 6) return { id: 'lantern_tree', label: 'Lantern tree', leaves: 6 }
  if (n >= 3) return { id: 'blooming_sapling', label: 'Blooming sapling', leaves: 4 }
  if (n >= 1) return { id: 'sprout', label: 'Sprout', leaves: 2 }
  return { id: 'seedling', label: 'Seedling', leaves: 1 }
}

export type ScrapbookEntry = {
  id: string
  category: ScrapbookCategory
  title: string
  note: string
  createdBy: string
  approvedBy: string[]
  removedBy: string[]
  createdAt: number
}

export type TimeCapsule = {
  id: string
  title: string
  body: string
  writtenBy: string
  unlockAt: number
  createdAt: number
}

export type ReplaySnapshot = {
  id: string
  title: string
  sceneVersion: string
  venueId: string
  venueName: string
  weather: string
  decor: string
  seats: string[]
  outfits: Record<string, string>
  approvedBy: string[]
  withdrawn: boolean
  createdAt: number
}

export function sanitizeReplaySnapshot(raw: unknown, id: string, createdBy: string, now: number): ReplaySnapshot {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const seats = Array.isArray(r.seats) ? r.seats.map(s => sanitizeText(s, 32)).filter(Boolean).slice(0, 4) : []
  const outfits: Record<string, string> = {}
  if (r.outfits && typeof r.outfits === 'object') {
    for (const [k, v] of Object.entries(r.outfits as Record<string, unknown>).slice(0, 4)) {
      const sk = sanitizeText(k, 40)
      if (sk) outfits[sk] = sanitizeText(v, 60)
    }
  }
  return {
    id,
    title: sanitizeText(r.title, 60) || 'Saved first date',
    sceneVersion: sanitizeText(r.sceneVersion, 32) || 'sunbeam.v1.418',
    venueId: sanitizeText(r.venueId, 32) || 'bloom',
    venueName: sanitizeText(r.venueName, 60) || 'Bloom Café',
    weather: sanitizeText(r.weather, 30) || 'Clear',
    decor: sanitizeText(r.decor, 80) || 'Window candles',
    seats: seats.length ? seats : ['bloom.window.0', 'bloom.window.1'],
    outfits,
    approvedBy: [createdBy],
    withdrawn: false,
    createdAt: now
  }
}

export function isCapsuleUnlocked(cap: { unlockAt: number }, now: number): boolean {
  return Number.isFinite(cap.unlockAt) && now >= cap.unlockAt
}

export function canAccessMemory(
  doc: { members: readonly string[]; status: string; revokedBy: readonly string[] },
  viewerId: string
): boolean {
  return doc.status === 'active' && doc.revokedBy.length === 0 && doc.members.includes(viewerId)
}

export function buildScrapbookExport(input: {
  title: string
  members: readonly string[]
  entries: readonly ScrapbookEntry[]
  capsules: readonly TimeCapsule[]
  landmarks: readonly { id: string; customName: string; baseName: string }[]
  replays: readonly ReplaySnapshot[]
  now: number
}): {
  version: 1
  title: string
  exportedAt: number
  tree: TreeStage
  entries: { id: string; category: ScrapbookCategory; title: string; note: string; createdAt: number }[]
  unlockedCapsules: { id: string; title: string; body: string; unlockAt: number }[]
  landmarks: { id: string; customName: string; baseName: string }[]
  replays: { id: string; title: string; sceneVersion: string; venueName: string; weather: string; decor: string; seats: string[] }[]
} {
  const activeEntries = input.entries.filter(
    e => e.removedBy.length === 0 && input.members.every(m => e.approvedBy.includes(m))
  )
  const unlockedCapsules = input.capsules
    .filter(c => isCapsuleUnlocked(c, input.now))
    .map(c => ({ id: c.id, title: c.title, body: c.body, unlockAt: c.unlockAt }))
  const approvedReplays = input.replays
    .filter(r => !r.withdrawn && input.members.every(m => r.approvedBy.includes(m)))
    .map(r => ({
      id: r.id, title: r.title, sceneVersion: r.sceneVersion, venueName: r.venueName,
      weather: r.weather, decor: r.decor, seats: [...r.seats]
    }))
  return {
    version: 1,
    title: input.title,
    exportedAt: input.now,
    tree: treeStage(activeEntries.length + unlockedCapsules.length + input.landmarks.length + approvedReplays.length),
    entries: activeEntries.map(e => ({ id: e.id, category: e.category, title: e.title, note: e.note, createdAt: e.createdAt })),
    unlockedCapsules,
    landmarks: input.landmarks.map(l => ({ id: l.id, customName: l.customName, baseName: l.baseName })),
    replays: approvedReplays
  }
}
