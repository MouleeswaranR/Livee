import {
  assertSession, clock, community, deny, get, homes, key, lifeStore, list, member, people, permitted, put, uid
} from './store'
import {
  buildings, cityId, housingBuildings, standardCapacity, unitAddress, clean as cleanChoices, roomOptions,
  type HousingBuildingId, type Room
} from '../shared/city'
import {
  activityReward, buildPublicShowroom, cityVenues, cleanShowroomItems, computeActivityOutput,
  exploreLandmarks, getStarterProfession, hobbyClubs, sanitizeText, starterAllowance,
  suggestProfessions, weekMs,
  type ProfessionMode, type ShowroomConfig, type StarterProfessionId
} from '../shared/life'

type NK = nkruntime.Nakama

type AssignedHome = {
  city: string
  buildingId: HousingBuildingId
  unit: number
  address: string
  assignedAt: number
}

type Belonging = {
  id: string
  kind: StarterProfessionId
  title: string
  detail: string
  createdAt: number
}

type LifeRecord = {
  version: 1
  home: AssignedHome | null
  hall: Room | null
  professionMode: ProfessionMode
  professionId: StarterProfessionId | null
  employer: string
  showEmployer: boolean
  belongings: Belonging[]
  milestones: string[]
  coins: number
  lastAllowanceWeek: number | null
  activityKeys: string[]
  showroom: ShowroomConfig
  clubs: string[]
  discovered: string[]
  lastVenue: string
  updatedAt: number
}

type BuildingState = {
  version: 1
  city: string
  buildingId: HousingBuildingId
  capacity: number
  occupants: Record<string, number>
}

type LibraryNote = { id: string; authorId: string; authorName: string; title: string; note: string; at: number }
type ClubPost = { id: string; clubId: string; authorId: string; authorName: string; text: string; at: number }
type ContestEntry = { id: string; authorId: string; authorName: string; venue: string; title: string; lens: string; light: string; votes: string[]; at: number }

function emptyLife(now: number): LifeRecord {
  return {
    version: 1,
    home: null,
    hall: null,
    professionMode: 'skip',
    professionId: null,
    employer: '',
    showEmployer: false,
    belongings: [],
    milestones: [],
    coins: 0,
    lastAllowanceWeek: null,
    activityKeys: [],
    showroom: { enabled: false, experienceEnabled: false, inviteText: '', items: [] },
    clubs: [],
    discovered: [],
    lastVenue: 'plaza',
    updatedAt: now
  }
}

function readLife(nk: NK, userId: string, now: number): { value: LifeRecord; version: string } {
  const row = get(nk, lifeStore, userId)
  if (!row) return { value: emptyLife(now), version: '*' }
  return { value: { ...emptyLife(now), ...(row.value as Partial<LifeRecord>) }, version: row.version }
}

function writeLife(nk: NK, userId: string, record: LifeRecord, now: number, version = '*') {
  const next = { ...record, updatedAt: now }
  nk.storageWrite([put(lifeStore, userId, next, version)])
  return next
}

function readBuilding(nk: NK, buildingId: HousingBuildingId): { value: BuildingState; version: string } {
  const row = get(nk, homes, 'building-' + buildingId)
  if (!row) {
    return {
      value: { version: 1, city: cityId, buildingId, capacity: standardCapacity, occupants: {} },
      version: '*'
    }
  }
  const val = row.value as BuildingState
  return { value: { ...val, occupants: { ...(val.occupants || {}) } }, version: row.version }
}

function nextFreeUnit(occupants: Record<string, number>): number | null {
  const used: Record<number, boolean> = {}
  for (const k of Object.keys(occupants)) used[occupants[k]] = true
  for (let u = 1; u <= standardCapacity; u++) {
    if (!used[u]) return u
  }
  return null
}

export function releaseUserHome(nk: NK, userId: string) {
  for (const buildingId of housingBuildings) {
    for (let i = 0; i < 6; i++) {
      const b = readBuilding(nk, buildingId)
      if (!b.value.occupants[userId]) break
      delete b.value.occupants[userId]
      try {
        nk.storageWrite([put(homes, 'building-' + buildingId, b.value, b.version)])
        break
      } catch { /* retry */ }
    }
  }
}

function tryAllocateUnit(nk: NK, userId: string, buildingId: HousingBuildingId, now: number): AssignedHome | null {
  for (let attempt = 0; attempt < 16; attempt++) {
    const b = readBuilding(nk, buildingId)
    if (b.value.occupants[userId]) {
      const unit = b.value.occupants[userId]
      return { city: cityId, buildingId, unit, address: unitAddress(unit, buildingId), assignedAt: now }
    }
    const unit = nextFreeUnit(b.value.occupants)
    if (unit === null) return null
    b.value.occupants[userId] = unit
    try {
      nk.storageWrite([put(homes, 'building-' + buildingId, b.value, b.version)])
      return { city: cityId, buildingId, unit, address: unitAddress(unit, buildingId), assignedAt: now }
    } catch {
      // Version conflict from a competing claim — re-read and retry atomically.
    }
  }
  throw { code: 6, message: 'High demand assigning home. Please retry.' }
}

function residentName(nk: NK, id: string): string {
  const r = get(nk, people, id)?.value as { profile?: { name?: string } } | undefined
  return r?.profile?.name || 'Resident'
}

function isSuspended(nk: NK, id: string): boolean {
  return !!(get(nk, people, id)?.value as { suspended?: boolean } | undefined)?.suspended
}

function showOccupationFlag(nk: NK, id: string): boolean {
  return !!(get(nk, people, id)?.value as { profile?: { showOccupation?: boolean } } | undefined)?.profile?.showOccupation
}

function residentInterests(nk: NK, id: string): string {
  return String((get(nk, people, id)?.value as { profile?: { interests?: string } } | undefined)?.profile?.interests || '')
}

function readCommunityDoc<T>(nk: NK, id: string, fallback: T): { value: T; version: string } {
  const row = get(nk, community, id)
  return row ? { value: row.value as T, version: row.version } : { value: fallback, version: '*' }
}

function serializeSelf(nk: NK, userId: string, rec: LifeRecord) {
  const showOcc = showOccupationFlag(nk, userId)
  const room = rec.hall || (get(nk, people, userId)?.value as { designs?: { room?: Room } } | undefined)?.designs?.room || null
  return {
    home: rec.home,
    hall: room ? cleanChoices(roomOptions, room) : null,
    professionMode: rec.professionMode,
    professionId: rec.professionId,
    employer: rec.employer,
    showEmployer: rec.showEmployer,
    showOccupation: showOcc,
    belongings: rec.belongings,
    milestones: rec.milestones,
    coins: rec.coins,
    lastAllowanceWeek: rec.lastAllowanceWeek,
    showroom: rec.showroom,
    clubs: rec.clubs,
    discovered: rec.discovered,
    lastVenue: rec.lastVenue,
    suggestions: suggestProfessions(residentInterests(nk, userId), userId)
  }
}

export const life: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)

  if (req.action === 'resetHomesTest') {
    if (ctx.env.DATEE_MODE !== 'test') deny()
    nk.storageDelete([
      key(homes, 'building-terrace'),
      key(homes, 'building-meadow'),
      key(community, 'library'),
      key(community, 'clubs'),
      key(community, 'contests')
    ])
    return JSON.stringify({ reset: true })
  }

  if (isSuspended(nk, me) && !['self', 'buildings'].includes(req.action)) deny()

  if (req.action === 'buildings') {
    const rec = readLife(nk, me, now).value
    const listOut = housingBuildings.map(id => {
      const b = readBuilding(nk, id).value
      return {
        id,
        city: cityId,
        name: buildings[id].name,
        capacity: standardCapacity,
        occupied: Object.keys(b.occupants).length
      }
    })
    return JSON.stringify({ city: cityId, buildings: listOut, home: rec.home })
  }

  if (req.action === 'self') {
    const rec = readLife(nk, me, now).value
    return JSON.stringify(serializeSelf(nk, me, rec))
  }

  if (req.action === 'suggest') {
    return JSON.stringify({ suggestions: suggestProfessions(residentInterests(nk, me), me) })
  }

  if (req.action === 'claimHome') {
    const preferred: HousingBuildingId = req.buildingId === 'meadow' ? 'meadow' : 'terrace'
    const autoFallback = req.autoFallback === true
    let cur = readLife(nk, me, now)
    if (cur.value.home) return JSON.stringify({ home: cur.value.home, reused: true })

    let assigned = tryAllocateUnit(nk, me, preferred, now)
    if (!assigned && autoFallback) {
      const alt: HousingBuildingId = preferred === 'terrace' ? 'meadow' : 'terrace'
      assigned = tryAllocateUnit(nk, me, alt, now)
    }
    if (!assigned) {
      throw { code: 6, message: `${buildings[preferred].name} is full (200/200). Choose another building in Sunbeam City.` }
    }
    for (let i = 0; i < 6; i++) {
      cur = readLife(nk, me, now)
      if (cur.value.home) return JSON.stringify({ home: cur.value.home, reused: true })
      const next: LifeRecord = { ...cur.value, home: assigned }
      if (!next.hall) {
        const savedRoom = (get(nk, people, me)?.value as { designs?: { room?: Room } } | undefined)?.designs?.room
        next.hall = savedRoom ? cleanChoices(roomOptions, savedRoom) : cleanChoices(roomOptions, {})
      }
      if (!next.milestones.includes('home_claimed')) next.milestones = [...next.milestones, 'home_claimed']
      try {
        writeLife(nk, me, next, now, cur.version)
        return JSON.stringify({ home: assigned, reused: false })
      } catch { /* retry on concurrent life update */ }
    }
    throw { code: 6, message: 'Could not save home assignment. Retry.' }
  }

  if (req.action === 'saveHome') {
    const room = cleanChoices(roomOptions, req.hall)
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      const next: LifeRecord = { ...cur.value, hall: room }
      try {
        writeLife(nk, me, next, now, cur.version)
        return JSON.stringify({ hall: room })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not save room layout.' }
  }

  // Strictly owner-only private residence access — showroom visitors are ALWAYS denied (403).
  if (req.action === 'enterHome') {
    const target = req.target ? String(req.target) : me
    if (target !== me) deny()
    const rec = readLife(nk, me, now).value
    if (!rec.home) throw { code: 9, message: 'Claim a free starter home first.' }
    return JSON.stringify({
      home: rec.home,
      hall: rec.hall || cleanChoices(roomOptions, {}),
      rooms: ['hall', 'bedroom', 'kitchen', 'restroom'],
      professionId: rec.professionId,
      belongings: rec.belongings
    })
  }

  if (req.action === 'setProfession') {
    const mode = req.mode as ProfessionMode
    if (!['real', 'dream', 'suggested', 'skip'].includes(mode)) throw { code: 3, message: 'Invalid selection mode.' }
    let professionId: StarterProfessionId | null = null
    if (mode !== 'skip') {
      const found = getStarterProfession(req.professionId)
      if (!found) throw { code: 3, message: 'Choose one of the 5 starter professions or skip.' }
      professionId = found.id
    }
    const employer = sanitizeText(req.employer, 80)
    const showEmployer = req.showEmployer === true
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      // Preserve belongings, milestones, home, and coins across every career switch.
      const next: LifeRecord = { ...cur.value, professionMode: mode, professionId, employer, showEmployer }
      try {
        const saved = writeLife(nk, me, next, now, cur.version)
        return JSON.stringify(serializeSelf(nk, me, saved))
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not update profession.' }
  }

  if (req.action === 'doActivity') {
    const requested = getStarterProfession(req.professionId)
    const curCheck = readLife(nk, me, now).value
    const prof = requested || (curCheck.professionId ? getStarterProfession(curCheck.professionId) : null)
    if (!prof) throw { code: 3, message: 'Choose a starter profession first.' }
    const out = computeActivityOutput(prof.id, req.choices)
    const idKey = sanitizeText(req.idempotencyKey, 64) || `${prof.id}:${out.choices.join('-')}`
    const dayKey = `${prof.id}:${Math.floor(now / 86400000)}`
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      if (cur.value.activityKeys.includes('act:' + idKey)) {
        return JSON.stringify({ duplicate: true, coins: cur.value.coins, belongings: cur.value.belongings, milestones: cur.value.milestones })
      }
      const rewarded = !cur.value.activityKeys.includes('day:' + dayKey)
      const nextKeys = [...cur.value.activityKeys, 'act:' + idKey]
      if (rewarded) nextKeys.push('day:' + dayKey)
      const item: Belonging = { id: 'bel-' + nk.uuidv4().slice(0, 8), kind: prof.id, title: out.label, detail: out.detail, createdAt: now }
      const milestone = 'activity_' + prof.id
      const next: LifeRecord = {
        ...cur.value,
        belongings: [item, ...cur.value.belongings].slice(0, 60),
        milestones: cur.value.milestones.includes(milestone) ? cur.value.milestones : [...cur.value.milestones, milestone],
        coins: cur.value.coins + (rewarded ? activityReward : 0),
        activityKeys: nextKeys.slice(-200)
      }
      try {
        writeLife(nk, me, next, now, cur.version)
        return JSON.stringify({ item, rewarded: rewarded ? activityReward : 0, coins: next.coins, belongings: next.belongings, milestones: next.milestones })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not save activity.' }
  }

  if (req.action === 'claimAllowance') {
    const thisWeek = Math.floor(now / weekMs)
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      if (cur.value.lastAllowanceWeek === thisWeek) {
        return JSON.stringify({ claimed: false, coins: cur.value.coins, message: 'Weekly allowance already claimed.' })
      }
      const next: LifeRecord = { ...cur.value, lastAllowanceWeek: thisWeek, coins: cur.value.coins + starterAllowance }
      try {
        writeLife(nk, me, next, now, cur.version)
        return JSON.stringify({ claimed: true, amount: starterAllowance, coins: next.coins })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not claim allowance.' }
  }

  if (req.action === 'travel') {
    const venue = cityVenues.find(v => v.id === req.venueId)
    if (!venue) throw { code: 3, message: 'Unknown city destination.' }
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      try {
        writeLife(nk, me, { ...cur.value, lastVenue: venue.id }, now, cur.version)
        return JSON.stringify({ venue, cost: 0 })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not update location.' }
  }

  if (req.action === 'saveShowroom') {
    const showroom: ShowroomConfig = {
      enabled: req.enabled === true,
      experienceEnabled: req.experienceEnabled === true,
      inviteText: sanitizeText(req.inviteText, 180),
      items: cleanShowroomItems(req.items)
    }
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      try {
        writeLife(nk, me, { ...cur.value, showroom }, now, cur.version)
        return JSON.stringify({ showroom })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not save showroom.' }
  }

  if (req.action === 'listShowrooms') {
    const out = []
    for (const row of list(nk, lifeStore)) {
      const id = row.key
      if (id === me || !uid(id)) continue
      const rec = row.value as Partial<LifeRecord>
      if (!rec.showroom?.enabled) continue
      if (!permitted(nk, me, id)) continue
      out.push(buildPublicShowroom({
        id,
        name: residentName(nk, id),
        showroom: rec.showroom,
        showOccupation: showOccupationFlag(nk, id),
        showEmployer: rec.showEmployer === true,
        professionId: rec.professionId || null,
        employer: rec.employer || ''
      }))
    }
    return JSON.stringify({ items: out })
  }

  if (req.action === 'viewShowroom') {
    const target = String(req.target || '')
    if (!uid(target)) deny()
    if (target !== me && !permitted(nk, me, target)) deny()
    const rec = readLife(nk, target, now).value
    if (target !== me && !rec.showroom.enabled) deny()
    return JSON.stringify({
      showroom: buildPublicShowroom({
        id: target,
        name: residentName(nk, target),
        showroom: rec.showroom,
        showOccupation: showOccupationFlag(nk, target),
        showEmployer: rec.showEmployer,
        professionId: rec.professionId,
        employer: rec.employer
      })
    })
  }

  if (req.action === 'library') {
    const doc = readCommunityDoc<{ items: LibraryNote[] }>(nk, 'library', { items: [] })
    return JSON.stringify({ items: doc.value.items })
  }

  if (req.action === 'libraryPost') {
    const title = sanitizeText(req.title, 60)
    const note = sanitizeText(req.note, 200)
    if (!title || !note) throw { code: 3, message: 'Enter a book title and short note.' }
    const entry: LibraryNote = { id: 'lib-' + nk.uuidv4().slice(0, 8), authorId: me, authorName: residentName(nk, me), title, note, at: now }
    for (let i = 0; i < 6; i++) {
      const doc = readCommunityDoc<{ items: LibraryNote[] }>(nk, 'library', { items: [] })
      const items = [entry, ...(doc.value.items || [])].slice(0, 40)
      try {
        nk.storageWrite([put(community, 'library', { items }, doc.version)])
        return JSON.stringify({ item: entry, items })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not save book note.' }
  }

  if (req.action === 'clubs') {
    const doc = readCommunityDoc<{ members: Record<string, string[]>; posts: ClubPost[] }>(nk, 'clubs', { members: {}, posts: [] })
    const rec = readLife(nk, me, now).value
    const out = hobbyClubs.map(c => ({
      ...c,
      count: (doc.value.members[c.id] || []).length,
      joined: rec.clubs.includes(c.id),
      posts: (doc.value.posts || []).filter(p => p.clubId === c.id).slice(0, 12)
    }))
    return JSON.stringify({ clubs: out })
  }

  if (req.action === 'clubToggle') {
    const club = hobbyClubs.find(c => c.id === req.clubId)
    if (!club) throw { code: 3, message: 'Unknown hobby club.' }
    let joined = false
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      joined = !cur.value.clubs.includes(club.id)
      const clubs = joined ? [...cur.value.clubs, club.id] : cur.value.clubs.filter(x => x !== club.id)
      try {
        writeLife(nk, me, { ...cur.value, clubs }, now, cur.version)
        break
      } catch { /* retry */ }
    }
    for (let i = 0; i < 6; i++) {
      const doc = readCommunityDoc<{ members: Record<string, string[]>; posts: ClubPost[] }>(nk, 'clubs', { members: {}, posts: [] })
      const listIds = (doc.value.members[club.id] || []).filter(id => id !== me)
      if (joined) listIds.push(me)
      const next = { ...doc.value, members: { ...doc.value.members, [club.id]: listIds } }
      try {
        nk.storageWrite([put(community, 'clubs', next, doc.version)])
        return JSON.stringify({ clubId: club.id, joined, count: listIds.length })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not update club membership.' }
  }

  if (req.action === 'clubPost') {
    const club = hobbyClubs.find(c => c.id === req.clubId)
    const text = sanitizeText(req.text, 200)
    if (!club || !text) throw { code: 3, message: 'Choose a club and enter a short note.' }
    const rec = readLife(nk, me, now).value
    if (!rec.clubs.includes(club.id)) throw { code: 7, message: 'Join this club first.' }
    const post: ClubPost = { id: 'post-' + nk.uuidv4().slice(0, 8), clubId: club.id, authorId: me, authorName: residentName(nk, me), text, at: now }
    for (let i = 0; i < 6; i++) {
      const doc = readCommunityDoc<{ members: Record<string, string[]>; posts: ClubPost[] }>(nk, 'clubs', { members: {}, posts: [] })
      const posts = [post, ...(doc.value.posts || [])].slice(0, 60)
      try {
        nk.storageWrite([put(community, 'clubs', { ...doc.value, posts }, doc.version)])
        return JSON.stringify({ post })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not post club note.' }
  }

  if (req.action === 'contests') {
    const doc = readCommunityDoc<{ entries: ContestEntry[] }>(nk, 'contests', { entries: [] })
    const items = (doc.value.entries || []).map(e => ({
      id: e.id, authorId: e.authorId, authorName: e.authorName, venue: e.venue, title: e.title,
      lens: e.lens, light: e.light, voteCount: e.votes.length, voted: e.votes.includes(me), mine: e.authorId === me, at: e.at
    }))
    return JSON.stringify({ entries: items })
  }

  if (req.action === 'contestSubmit') {
    const title = sanitizeText(req.title, 60)
    const venue = sanitizeText(req.venue, 40) || 'Bloom Café'
    const lens = sanitizeText(req.lens, 30) || '35mm prime'
    const light = sanitizeText(req.light, 30) || 'Golden hour'
    if (!title) throw { code: 3, message: 'Give your photo entry a title.' }
    const entry: ContestEntry = { id: 'pic-' + nk.uuidv4().slice(0, 8), authorId: me, authorName: residentName(nk, me), venue, title, lens, light, votes: [], at: now }
    for (let i = 0; i < 6; i++) {
      const doc = readCommunityDoc<{ entries: ContestEntry[] }>(nk, 'contests', { entries: [] })
      const entries = [entry, ...(doc.value.entries || [])].slice(0, 40)
      try {
        nk.storageWrite([put(community, 'contests', { entries }, doc.version)])
        return JSON.stringify({ entry: { ...entry, voteCount: 0, voted: false, mine: true } })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not submit contest entry.' }
  }

  if (req.action === 'contestVote') {
    const entryId = sanitizeText(req.entryId, 40)
    for (let i = 0; i < 6; i++) {
      const doc = readCommunityDoc<{ entries: ContestEntry[] }>(nk, 'contests', { entries: [] })
      const entries = [...(doc.value.entries || [])]
      const idx = entries.findIndex(e => e.id === entryId)
      if (idx < 0) throw { code: 3, message: 'Entry not found.' }
      const target = entries[idx]
      if (target.authorId === me) throw { code: 7, message: 'Cannot vote for your own photo.' }
      if (target.votes.includes(me)) return JSON.stringify({ duplicate: true, voteCount: target.votes.length })
      entries[idx] = { ...target, votes: [...target.votes, me] }
      try {
        nk.storageWrite([put(community, 'contests', { entries }, doc.version)])
        return JSON.stringify({ duplicate: false, voteCount: entries[idx].votes.length })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not record vote.' }
  }

  if (req.action === 'discover') {
    const landmark = exploreLandmarks.find(l => l.id === req.landmarkId)
    if (!landmark) throw { code: 3, message: 'Unknown landmark.' }
    for (let i = 0; i < 6; i++) {
      const cur = readLife(nk, me, now)
      if (cur.value.discovered.includes(landmark.id)) {
        return JSON.stringify({ duplicate: true, discovered: cur.value.discovered, coins: cur.value.coins })
      }
      const next: LifeRecord = {
        ...cur.value,
        discovered: [...cur.value.discovered, landmark.id],
        milestones: cur.value.milestones.includes('explore_' + landmark.id) ? cur.value.milestones : [...cur.value.milestones, 'explore_' + landmark.id],
        coins: cur.value.coins + activityReward
      }
      try {
        writeLife(nk, me, next, now, cur.version)
        return JSON.stringify({ duplicate: false, discovered: next.discovered, rewarded: activityReward, coins: next.coins })
      } catch { /* retry */ }
    }
    throw { code: 6, message: 'Could not record discovery.' }
  }

  throw { code: 3, message: 'Unknown life action' }
}
