import {
  assertSession, auth, clock, deny, get, member, people, permitted, put, uid, worldStore
} from './store'
import { sanitizeText } from '../shared/life'
import {
  allProfessionsUnlocked, blendMysteryDate, cinemaCatalog, cityDistricts, culturalFestivals,
  dreamWorldThemes, neighborhoods, secretAdmirerView, skyEvents, transitModes, translateLocal,
  worldSeasons, worldWeathers,
  type DistrictId, type DreamWorldTheme, type TransitModeId
} from '../shared/world'

type NK = nkruntime.Nakama

type ProjectDoc = { id: string; title: string; kind: 'bridge' | 'library' | 'garden' | 'festival'; district: DistrictId; proposerId: string; proposerName: string; status: 'pending' | 'approved' | 'declined'; at: number }
type NewsDoc = { id: string; authorId: string; authorName: string; headline: string; consentConfirmed: boolean; at: number }
type AdmirerDoc = { id: string; from: string; to: string; hint: string; mutual: boolean; declined: boolean; at: number }
type DreamWorldDoc = { id: string; members: string[]; theme: DreamWorldTheme; title: string; notes: string[]; at: number }
type GroupDoc = { id: string; kind: 'double_date' | 'group_adventure' | 'blind_date'; title: string; members: string[]; messages: { id: string; by: string; name: string; text: string; at: number }[]; revealProfiles: boolean; at: number }
type MysteryDoc = { id: string; members: string[]; picks: Record<string, string>; result: { destination: string; description: string } | null; at: number }
type EventDoc = { id: string; festivalId: string; attendees: string[] }

type WorldState = {
  version: 1
  season: string
  weather: string
  skyEvent: string
  projects: ProjectDoc[]
  newspaper: NewsDoc[]
  admirers: AdmirerDoc[]
  dreamWorlds: DreamWorldDoc[]
  groups: GroupDoc[]
  mysteries: MysteryDoc[]
  events: EventDoc[]
  cinema: { reelId: string; playing: boolean; offsetSec: number; updatedAt: number }
}

function emptyWorld(now: number): WorldState {
  return {
    version: 1,
    season: 'spring',
    weather: 'clear',
    skyEvent: 'meteor_shower',
    projects: [],
    newspaper: [],
    admirers: [],
    dreamWorlds: [],
    groups: [],
    mysteries: [],
    events: culturalFestivals.map(f => ({ id: 'ev-' + f.id, festivalId: f.id, attendees: [] })),
    cinema: { reelId: cinemaCatalog[0].id, playing: false, offsetSec: 0, updatedAt: now }
  }
}

function readWorld(nk: NK, now: number): { value: WorldState; version: string } {
  const row = get(nk, worldStore, 'state')
  if (!row) return { value: emptyWorld(now), version: '*' }
  return { value: { ...emptyWorld(now), ...(row.value as Partial<WorldState>) }, version: row.version }
}

function updateWorld<T>(nk: NK, now: number, fn: (w: WorldState) => { state: WorldState; result: T }): T {
  for (let i = 0; i < 6; i++) {
    const cur = readWorld(nk, now)
    const { state, result } = fn(cur.value)
    try {
      nk.storageWrite([put(worldStore, 'state', state, cur.version)])
      return result
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'World state changed concurrently. Retry.' }
}

function nameOf(nk: NK, id: string): string {
  const r = get(nk, people, id)?.value as { profile?: { name?: string } } | undefined
  return r?.profile?.name || 'Resident'
}

function isMod(nk: NK, id: string): boolean {
  return !!get(nk, auth, 'moderator-' + id)
}

export const world: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)

  if (req.action === 'snapshot') {
    const w = readWorld(nk, now).value
    return JSON.stringify({
      districts: cityDistricts,
      neighborhoods,
      transitModes,
      festivals: culturalFestivals,
      professions: allProfessionsUnlocked,
      season: w.season,
      weather: w.weather,
      skyEvent: w.skyEvent,
      landmarks: w.projects.filter(p => p.status === 'approved'),
      pendingProjects: isMod(nk, me) ? w.projects.filter(p => p.status === 'pending') : [],
      newspaper: w.newspaper,
      events: w.events.map(e => ({ ...e, count: e.attendees.length, joined: e.attendees.includes(me) })),
      admirers: w.admirers
        .filter(a => a.from === me || a.to === me)
        .map(a => secretAdmirerView(a, me)),
      dreamWorlds: w.dreamWorlds.filter(d => d.members.includes(me)),
      groups: w.groups.filter(g => g.members.includes(me)),
      mysteries: w.mysteries.filter(m => m.members.includes(me)).map(m => ({
        id: m.id,
        members: m.members,
        myPick: m.picks[me] || '',
        result: m.result
      })),
      cinema: w.cinema,
      cinemaCatalog
    })
  }

  if (req.action === 'ride') {
    const mode = transitModes.find(t => t.id === (req.modeId as TransitModeId))
    const dest = cityDistricts.find(d => d.id === (req.districtId as DistrictId))
    if (!mode || !dest) throw { code: 3, message: 'Choose a valid transit mode and district.' }
    return JSON.stringify({
      mode: mode.name,
      destination: dest.name,
      template: dest.template,
      cost: 0,
      sharedRide: req.shared === true
    })
  }

  if (req.action === 'setAtmosphere') {
    const season = worldSeasons.includes(req.season) ? req.season : 'spring'
    const weather = worldWeathers.includes(req.weather) ? req.weather : 'clear'
    const skyEvent = skyEvents.includes(req.skyEvent) ? req.skyEvent : 'none'
    return JSON.stringify(updateWorld(nk, now, w => ({
      state: { ...w, season, weather, skyEvent },
      result: { season, weather, skyEvent }
    })))
  }

  if (req.action === 'joinEvent') {
    const festivalId = String(req.festivalId || '')
    if (!culturalFestivals.some(f => f.id === festivalId)) throw { code: 3, message: 'Unknown festival.' }
    return JSON.stringify(updateWorld(nk, now, w => {
      const events = w.events.map(e => {
        if (e.festivalId !== festivalId) return e
        const attendees = e.attendees.includes(me) ? e.attendees : [...e.attendees, me]
        return { ...e, attendees }
      })
      return { state: { ...w, events }, result: { joined: true, festivalId } }
    }))
  }

  if (req.action === 'newspaperSubmit') {
    if (req.consent !== true) throw { code: 3, message: 'Explicit consent is required to publish in the city newspaper.' }
    const headline = sanitizeText(req.headline, 120)
    if (!headline) throw { code: 3, message: 'Enter a headline.' }
    const entry: NewsDoc = { id: 'nw-' + nk.uuidv4().slice(0, 8), authorId: me, authorName: nameOf(nk, me), headline, consentConfirmed: true, at: now }
    return JSON.stringify(updateWorld(nk, now, w => ({
      state: { ...w, newspaper: [entry, ...w.newspaper].slice(0, 30) },
      result: { item: entry }
    })))
  }

  if (req.action === 'proposeProject') {
    const title = sanitizeText(req.title, 60)
    const kind = (['bridge', 'library', 'garden', 'festival'].includes(req.kind) ? req.kind : 'garden') as ProjectDoc['kind']
    const district = cityDistricts.some(d => d.id === req.district) ? req.district as DistrictId : 'community'
    if (!title) throw { code: 3, message: 'Provide a project title.' }
    const proj: ProjectDoc = {
      id: 'prj-' + nk.uuidv4().slice(0, 8), title, kind, district,
      proposerId: me, proposerName: nameOf(nk, me), status: 'pending', at: now
    }
    return JSON.stringify(updateWorld(nk, now, w => ({
      state: { ...w, projects: [proj, ...w.projects].slice(0, 40) },
      result: { project: proj }
    })))
  }

  if (req.action === 'reviewProject') {
    if (!isMod(nk, me)) deny()
    const id = String(req.projectId || ''), approve = req.approve === true
    return JSON.stringify(updateWorld(nk, now, w => {
      const projects = w.projects.map(p => p.id === id ? { ...p, status: (approve ? 'approved' : 'declined') as ProjectDoc['status'] } : p)
      return { state: { ...w, projects }, result: { reviewed: true, approved: approve } }
    }))
  }

  if (req.action === 'sendAdmirer') {
    const to = String(req.to || '')
    const hint = sanitizeText(req.hint, 100) || 'Someone who loves rainy window seats.'
    if (!uid(to) || to === me || !permitted(nk, me, to)) deny()
    const adm: AdmirerDoc = { id: 'adm-' + nk.uuidv4().slice(0, 8), from: me, to, hint, mutual: false, declined: false, at: now }
    return JSON.stringify(updateWorld(nk, now, w => ({
      state: { ...w, admirers: [adm, ...w.admirers].slice(0, 40) },
      result: { admirer: secretAdmirerView(adm, me) }
    })))
  }

  if (req.action === 'respondAdmirer') {
    const id = String(req.admirerId || ''), accept = req.accept === true
    return JSON.stringify(updateWorld(nk, now, w => {
      const idx = w.admirers.findIndex(a => a.id === id)
      if (idx < 0 || w.admirers[idx].to !== me) deny()
      const target: AdmirerDoc = { ...w.admirers[idx], mutual: accept, declined: !accept }
      const admirers = [...w.admirers]
      admirers[idx] = target
      return { state: { ...w, admirers }, result: { admirer: secretAdmirerView(target, me) } }
    }))
  }

  if (req.action === 'createDreamWorld') {
    const theme: DreamWorldTheme = dreamWorldThemes.includes(req.theme) ? req.theme : 'floating_island'
    const title = sanitizeText(req.title, 60) || 'Cloud Hideaway'
    const members = [me]
    if (req.partnerId && uid(req.partnerId) && req.partnerId !== me && permitted(nk, me, req.partnerId)) {
      members.push(req.partnerId)
    }
    const dw: DreamWorldDoc = { id: nk.uuidv4(), members, theme, title, notes: [], at: now }
    return JSON.stringify(updateWorld(nk, now, w => ({
      state: { ...w, dreamWorlds: [dw, ...w.dreamWorlds].slice(0, 40) },
      result: { dreamWorld: dw }
    })))
  }

  if (req.action === 'viewDreamWorld') {
    const id = String(req.id || '')
    const w = readWorld(nk, now).value
    const dw = w.dreamWorlds.find(d => d.id === id)
    if (!dw || !dw.members.includes(me)) deny()
    return JSON.stringify({ dreamWorld: dw })
  }

  if (req.action === 'createGroup') {
    const kind = (['double_date', 'group_adventure', 'blind_date'].includes(req.kind) ? req.kind : 'group_adventure') as GroupDoc['kind']
    const title = sanitizeText(req.title, 60) || 'Sunset outing'
    const rawMembers = Array.isArray(req.members) ? req.members : []
    const members = [me]
    for (const id of rawMembers) {
      if (uid(id) && !members.includes(id) && permitted(nk, me, id)) members.push(id)
    }
    const grp: GroupDoc = { id: nk.uuidv4(), kind, title, members, messages: [], revealProfiles: kind !== 'blind_date', at: now }
    return JSON.stringify(updateWorld(nk, now, w => ({
      state: { ...w, groups: [grp, ...w.groups].slice(0, 40) },
      result: { group: grp }
    })))
  }

  if (req.action === 'groupSend') {
    const id = String(req.groupId || ''), text = sanitizeText(req.text, 240)
    if (!text) throw { code: 3, message: 'Enter a message.' }
    const lang = (['en', 'ta', 'hi', 'es'].includes(req.translateTo) ? req.translateTo : 'en') as 'en' | 'ta' | 'hi' | 'es'
    return JSON.stringify(updateWorld(nk, now, w => {
      const idx = w.groups.findIndex(g => g.id === id)
      if (idx < 0 || !w.groups[idx].members.includes(me)) deny()
      const g = w.groups[idx]
      const msg = { id: 'gm-' + nk.uuidv4().slice(0, 6), by: me, name: g.revealProfiles ? nameOf(nk, me) : 'Guest', text, at: now }
      const found: GroupDoc = { ...g, messages: [...g.messages, msg].slice(-40) }
      const groups = [...w.groups]
      groups[idx] = found
      return { state: { ...w, groups }, result: { group: found, translated: translateLocal(text, lang) } }
    }))
  }

  if (req.action === 'mysteryStart') {
    const partner = String(req.partnerId || '')
    if (!uid(partner) || partner === me || !permitted(nk, me, partner)) deny()
    const m: MysteryDoc = { id: nk.uuidv4(), members: [me, partner], picks: {}, result: null, at: now }
    return JSON.stringify(updateWorld(nk, now, w => ({
      state: { ...w, mysteries: [m, ...w.mysteries].slice(0, 30) },
      result: { mystery: m }
    })))
  }

  if (req.action === 'mysteryPick') {
    const id = String(req.mysteryId || ''), pick = sanitizeText(req.pick, 40)
    if (!pick) throw { code: 3, message: 'Choose a destination or interest.' }
    return JSON.stringify(updateWorld(nk, now, w => {
      const idx = w.mysteries.findIndex(m => m.id === id)
      if (idx < 0 || !w.mysteries[idx].members.includes(me)) deny()
      const m = w.mysteries[idx]
      const picks = { ...m.picks, [me]: pick }
      const both = m.members.every(u => !!picks[u])
      const out: MysteryDoc = {
        ...m,
        picks,
        result: both ? blendMysteryDate(picks[m.members[0]], picks[m.members[1]]) : null
      }
      const mysteries = [...w.mysteries]
      mysteries[idx] = out
      return { state: { ...w, mysteries }, result: { id, result: out.result } }
    }))
  }

  if (req.action === 'cinemaSync') {
    const reelId = cinemaCatalog.some(c => c.id === req.reelId) ? req.reelId : cinemaCatalog[0].id
    const playing = req.playing === true
    const offsetSec = Math.max(0, Math.min(3600, Number(req.offsetSec) || 0))
    return JSON.stringify(updateWorld(nk, now, w => {
      const cinema = { reelId, playing, offsetSec, updatedAt: now }
      return { state: { ...w, cinema }, result: { cinema } }
    }))
  }

  throw { code: 3, message: 'Unknown world action' }
}
