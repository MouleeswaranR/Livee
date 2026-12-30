import {
  assertSession, clock, deny, get, list, mailStore, member, people, permitted, petStore, put, relStore, sharedHomeStore, uid
} from './store'
import { sanitizeText, type StarterProfessionId } from '../shared/life'
import {
  buildSundayPrompts, clampFurniture, cleanSundayAnswers, cleanTemplates, combineProfessionRooms,
  homeTemplates, isMailVisible, lightingModes, mailKinds, petAccessories, petHouses, petSpecies,
  petTricks, positiveReturnGreeting,
  type HomeTemplate, type LightingMode, type MailKind, type PetSpecies, type PlacedFurniture, type SundayAnswers
} from '../shared/shared_home'

type NK = nkruntime.Nakama

type SharedHomeDoc = {
  version: 1
  id: string
  agreementId: string
  members: string[]
  status: 'active' | 'revoked'
  combinedProfessions: StarterProfessionId[]
  templates: HomeTemplate[]
  lighting: LightingMode
  furniture: PlacedFurniture[]
  savedLayouts: { id: string; name: string; lighting: LightingMode; templates: HomeTemplate[]; furniture: PlacedFurniture[] }[]
  privateRooms: Record<string, { label: string; note: string }>
  cookedDishes: { id: string; by: string; dish: string; at: number }[]
  guests: string[]
  sunday: {
    answers: Record<string, SundayAnswers>
    revealedBy: string[]
  }
  createdAt: number
  updatedAt: number
}

type PetDoc = {
  version: 1
  id: string
  name: string
  species: PetSpecies
  owners: string[]
  pendingCoOwner: string | null
  sharedHomeId: string | null
  agreementId: string | null
  tricks: string[]
  walks: number
  accessory: string
  house: string
  birthday: string
  competitions: { id: string; ribbon: string; at: number }[]
  lastVisitBy: Record<string, number>
  copiedFrom: string | null
  createdAt: number
}

type MailDoc = {
  version: 1
  id: string
  from: string
  to: string
  kind: MailKind
  title: string
  body: string
  deliverAt: number
  giftTag?: string
  readAt: number | null
  createdAt: number
}

function nameOf(nk: NK, id: string): string {
  const r = get(nk, people, id)?.value as { profile?: { name?: string } } | undefined
  return r?.profile?.name || 'Resident'
}

function isSuspended(nk: NK, id: string): boolean {
  return !!(get(nk, people, id)?.value as { suspended?: boolean } | undefined)?.suspended
}

function getAgreement(nk: NK, agId: string) {
  const row = get(nk, relStore, agId)
  if (!row) return null
  return row.value as { id: string; members: string[]; status: string; sharedKeyActive: boolean }
}

function saveHome(nk: NK, id: string, updater: (doc: SharedHomeDoc) => SharedHomeDoc, now: number): SharedHomeDoc {
  for (let i = 0; i < 6; i++) {
    const row = get(nk, sharedHomeStore, id)
    if (!row) deny()
    const next = { ...updater(row.value as SharedHomeDoc), updatedAt: now }
    try {
      nk.storageWrite([put(sharedHomeStore, id, next, row.version)])
      return next
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Shared home changed concurrently. Retry.' }
}

function savePet(nk: NK, id: string, updater: (doc: PetDoc) => PetDoc): PetDoc {
  for (let i = 0; i < 6; i++) {
    const row = get(nk, petStore, id)
    if (!row) deny()
    const next = updater(row.value as PetDoc)
    try {
      nk.storageWrite([put(petStore, id, next, row.version)])
      return next
    } catch { /* retry */ }
  }
  throw { code: 6, message: 'Pet record changed concurrently. Retry.' }
}

// Called immediately when an agreement ends or a member blocks/deletes:
// closes shared home + guest passes and duplicates shared pets into private copies!
export function revokeSharedOnSeparation(nk: NK, agreementId: string, members: string[], now: number) {
  for (const row of list(nk, sharedHomeStore)) {
    const doc = row.value as SharedHomeDoc
    if (!doc || doc.agreementId !== agreementId || doc.status === 'revoked') continue
    const closed: SharedHomeDoc = { ...doc, status: 'revoked', guests: [], updatedAt: now }
    try { nk.storageWrite([put(sharedHomeStore, doc.id, closed, row.version)]) } catch { /* retry safe */ }
  }
  for (const row of list(nk, petStore)) {
    const pet = row.value as PetDoc
    if (!pet || pet.agreementId !== agreementId) continue
    if (pet.owners.length > 1) {
      // Remove shared copy link & give each partner their own private copy (no loss!).
      const writes: nkruntime.StorageWriteRequest[] = []
      const owners = [...pet.owners]
      writes.push(put(petStore, pet.id, {
        ...pet, owners: [owners[0]], pendingCoOwner: null, sharedHomeId: null, agreementId: null
      }, row.version))
      for (let i = 1; i < owners.length; i++) {
        const copyId = nk.uuidv4()
        writes.push(put(petStore, copyId, {
          ...pet, id: copyId, owners: [owners[i]], pendingCoOwner: null, sharedHomeId: null,
          agreementId: null, copiedFrom: pet.id, createdAt: now
        }, '*'))
      }
      try { nk.storageWrite(writes) } catch { /* retry safe */ }
    } else if (pet.pendingCoOwner && members.includes(pet.pendingCoOwner)) {
      try {
        nk.storageWrite([put(petStore, pet.id, { ...pet, pendingCoOwner: null, agreementId: null, sharedHomeId: null }, row.version)])
      } catch { /* retry safe */ }
    }
  }
}

function hydrateHome(nk: NK, doc: SharedHomeDoc, viewerId: string) {
  const isMember = doc.members.includes(viewerId)
  const bothRevealed = doc.members.length >= 2 && doc.members.every(id => doc.sunday.revealedBy.includes(id))
  const memberNames: Record<string, string> = {}
  for (const id of doc.members) memberNames[id] = nameOf(nk, id)
  return {
    id: doc.id,
    agreementId: doc.agreementId,
    members: doc.members,
    memberNames,
    status: doc.status,
    combinedProfessions: doc.combinedProfessions,
    templates: doc.templates,
    lighting: doc.lighting,
    furniture: doc.furniture,
    savedLayouts: isMember ? doc.savedLayouts : [],
    // Guests NEVER see any resident's private room contents!
    privateRoom: isMember ? (doc.privateRooms[viewerId] || { label: 'My private room', note: '' }) : null,
    cookedDishes: doc.cookedDishes,
    guests: isMember ? doc.guests : [],
    sunday: isMember ? {
      myAnswers: doc.sunday.answers[viewerId] || {},
      partnerSubmitted: doc.members.some(id => id !== viewerId && !!doc.sunday.answers[id]),
      myRevealed: doc.sunday.revealedBy.includes(viewerId),
      bothRevealed,
      prompts: bothRevealed ? buildSundayPrompts(
        doc.members.map(id => ({ by: nameOf(nk, id), answers: doc.sunday.answers[id] || {} })),
        true
      ) : []
    } : null
  }
}

export const sharedHome: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const req = JSON.parse(payload || '{}')
  const now = clock(ctx)

  if (req.action === 'listHomes') {
    const out = []
    for (const row of list(nk, sharedHomeStore)) {
      const doc = row.value as SharedHomeDoc
      if (!doc || !Array.isArray(doc.members)) continue
      const isMember = doc.members.includes(me)
      const isGuest = doc.status === 'active' && doc.guests.includes(me) && doc.members.every(id => permitted(nk, me, id))
      if (isMember || isGuest) out.push(hydrateHome(nk, doc, me))
    }
    return JSON.stringify({ items: out, now })
  }

  if (req.action === 'listPets') {
    const out = []
    for (const row of list(nk, petStore)) {
      const p = row.value as PetDoc
      if (!p || !Array.isArray(p.owners)) continue
      if (p.owners.includes(me) || p.pendingCoOwner === me) {
        const lastVisit = p.lastVisitBy?.[me] || p.createdAt
        out.push({ ...p, greeting: positiveReturnGreeting(p.name, lastVisit, now), pendingForMe: p.pendingCoOwner === me })
      }
    }
    return JSON.stringify({ items: out, now })
  }

  if (req.action === 'inbox') {
    const inbox = []
    const sent = []
    for (const row of list(nk, mailStore)) {
      const m = row.value as MailDoc
      if (!m) continue
      if (m.to === me && isMailVisible(m, me, now) && permitted(nk, me, m.from)) {
        inbox.push({ ...m, fromName: nameOf(nk, m.from) })
      } else if (m.from === me) {
        sent.push({ ...m, toName: nameOf(nk, m.to), delivered: m.deliverAt <= now })
      }
    }
    inbox.sort((a, b) => b.deliverAt - a.deliverAt)
    sent.sort((a, b) => b.createdAt - a.createdAt)
    return JSON.stringify({ inbox, sent, now })
  }

  if (isSuspended(nk, me)) deny()

  if (req.action === 'createHome') {
    const agId = String(req.agreementId || '')
    if (!uid(agId)) deny()
    const ag = getAgreement(nk, agId)
    if (!ag || !ag.members.includes(me) || ag.status !== 'active' || !ag.sharedKeyActive) deny()
    for (const id of ag.members) if (id !== me && !permitted(nk, me, id)) deny()

    const existing = list(nk, sharedHomeStore).find(r => (r.value as SharedHomeDoc)?.agreementId === agId && (r.value as SharedHomeDoc)?.status === 'active')
    if (existing) return JSON.stringify({ home: hydrateHome(nk, existing.value as SharedHomeDoc, me) })

    const privateRooms: SharedHomeDoc['privateRooms'] = {}
    for (const id of ag.members) privateRooms[id] = { label: nameOf(nk, id) + '’s private room', note: '' }
    const doc: SharedHomeDoc = {
      version: 1,
      id: nk.uuidv4(),
      agreementId: agId,
      members: [...ag.members],
      status: 'active',
      combinedProfessions: combineProfessionRooms(req.combinedProfessions),
      templates: cleanTemplates(req.templates),
      lighting: lightingModes.includes(req.lighting) ? req.lighting : 'warm_evening',
      furniture: clampFurniture(req.furniture),
      savedLayouts: [],
      privateRooms,
      cookedDishes: [],
      guests: [],
      sunday: { answers: {}, revealedBy: [] },
      createdAt: now,
      updatedAt: now
    }
    nk.storageWrite([put(sharedHomeStore, doc.id, doc, '*')])
    return JSON.stringify({ home: hydrateHome(nk, doc, me) })
  }

  if (req.action === 'viewHome') {
    const id = String(req.id || '')
    if (!uid(id)) deny()
    const row = get(nk, sharedHomeStore, id)
    if (!row) deny()
    const doc = row.value as SharedHomeDoc
    const isMember = doc.members.includes(me)
    const isGuest = doc.status === 'active' && doc.guests.includes(me) && doc.members.every(m => permitted(nk, me, m))
    if (!isMember && !isGuest) deny()
    return JSON.stringify({ home: hydrateHome(nk, doc, me) })
  }

  // Strictly owner-only private room inside a shared home (guests AND partners get 403!).
  if (req.action === 'viewPrivateRoom') {
    const id = String(req.id || ''), ownerId = String(req.ownerId || me)
    if (!uid(id) || ownerId !== me) deny()
    const row = get(nk, sharedHomeStore, id)
    if (!row) deny()
    const doc = row.value as SharedHomeDoc
    if (!doc.members.includes(me) || doc.status !== 'active') deny()
    return JSON.stringify({ privateRoom: doc.privateRooms[me] || { label: 'My private room', note: '' } })
  }

  if (req.action === 'updateHome') {
    const id = String(req.id || '')
    if (!uid(id)) deny()
    const saved = saveHome(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      const next = { ...doc }
      if (req.combinedProfessions !== undefined) next.combinedProfessions = combineProfessionRooms(req.combinedProfessions)
      if (req.templates !== undefined) next.templates = cleanTemplates(req.templates)
      if (lightingModes.includes(req.lighting)) next.lighting = req.lighting
      if (req.furniture !== undefined) next.furniture = clampFurniture(req.furniture)
      if (req.privateNote !== undefined) {
        next.privateRooms = {
          ...doc.privateRooms,
          [me]: { label: doc.privateRooms[me]?.label || 'My private room', note: sanitizeText(req.privateNote, 200) }
        }
      }
      return next
    }, now)
    return JSON.stringify({ home: hydrateHome(nk, saved, me) })
  }

  if (req.action === 'saveLayout') {
    const id = String(req.id || ''), name = sanitizeText(req.name, 40)
    if (!uid(id) || !name) throw { code: 3, message: 'Provide a layout name.' }
    const saved = saveHome(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      const layout = { id: 'lay-' + nk.uuidv4().slice(0, 8), name, lighting: doc.lighting, templates: [...doc.templates], furniture: [...doc.furniture] }
      return { ...doc, savedLayouts: [layout, ...doc.savedLayouts].slice(0, 12) }
    }, now)
    return JSON.stringify({ home: hydrateHome(nk, saved, me) })
  }

  if (req.action === 'cook') {
    const id = String(req.id || ''), dish = sanitizeText(req.dish, 60)
    if (!uid(id) || !dish) throw { code: 3, message: 'Enter a dish name.' }
    const saved = saveHome(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      return { ...doc, cookedDishes: [{ id: 'dish-' + nk.uuidv4().slice(0, 8), by: nameOf(nk, me), dish, at: now }, ...doc.cookedDishes].slice(0, 20) }
    }, now)
    return JSON.stringify({ home: hydrateHome(nk, saved, me) })
  }

  if (req.action === 'setGuests') {
    const id = String(req.id || ''), guestId = String(req.guestId || ''), allow = req.allow !== false
    if (!uid(id) || !uid(guestId)) deny()
    const saved = saveHome(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      if (doc.members.includes(guestId)) return doc
      if (allow && !doc.members.every(m => permitted(nk, m, guestId))) deny()
      const guests = doc.guests.filter(g => g !== guestId)
      if (allow) guests.push(guestId)
      return { ...doc, guests }
    }, now)
    return JSON.stringify({ home: hydrateHome(nk, saved, me) })
  }

  if (req.action === 'sundayAnswer') {
    const id = String(req.id || '')
    if (!uid(id)) deny()
    const answers = cleanSundayAnswers(req.answers)
    const reveal = req.reveal === true
    const saved = saveHome(nk, id, doc => {
      if (!doc.members.includes(me) || doc.status !== 'active') deny()
      const nextAns = { ...doc.sunday.answers, [me]: answers }
      const nextRev = reveal && !doc.sunday.revealedBy.includes(me) ? [...doc.sunday.revealedBy, me] : doc.sunday.revealedBy
      return { ...doc, sunday: { answers: nextAns, revealedBy: nextRev } }
    }, now)
    return JSON.stringify({ home: hydrateHome(nk, saved, me) })
  }

  if (req.action === 'adoptPet') {
    const name = sanitizeText(req.name, 30)
    const species = req.species as PetSpecies
    if (!name || !petSpecies.includes(species)) throw { code: 3, message: 'Pick a pet name and species.' }
    let pendingCoOwner: string | null = null
    let agreementId: string | null = null
    let sharedHomeId: string | null = null
    if (req.sharedHomeId && uid(req.sharedHomeId)) {
      const hRow = get(nk, sharedHomeStore, req.sharedHomeId)
      const h = hRow?.value as SharedHomeDoc | undefined
      if (!h || h.status !== 'active' || !h.members.includes(me)) deny()
      const partner = h.members.find(id => id !== me) || null
      if (partner) {
        if (!permitted(nk, me, partner)) deny()
        pendingCoOwner = partner
        agreementId = h.agreementId
        sharedHomeId = h.id
      }
    }
    const pet: PetDoc = {
      version: 1,
      id: nk.uuidv4(),
      name,
      species,
      owners: [me],
      pendingCoOwner,
      sharedHomeId,
      agreementId,
      tricks: [],
      walks: 0,
      accessory: petAccessories.includes(req.accessory) ? req.accessory : 'none',
      house: petHouses.includes(req.house) ? req.house : 'basket',
      birthday: sanitizeText(req.birthday, 20),
      competitions: [],
      lastVisitBy: { [me]: now },
      copiedFrom: null,
      createdAt: now
    }
    nk.storageWrite([put(petStore, pet.id, pet, '*')])
    return JSON.stringify({ pet })
  }

  if (req.action === 'respondPetAdoption') {
    const id = String(req.id || ''), accept = req.accept === true
    if (!uid(id)) deny()
    const saved = savePet(nk, id, p => {
      if (p.pendingCoOwner !== me) deny()
      if (!accept) return { ...p, pendingCoOwner: null, agreementId: null, sharedHomeId: null }
      return { ...p, owners: p.owners.includes(me) ? p.owners : [...p.owners, me], pendingCoOwner: null, lastVisitBy: { ...p.lastVisitBy, [me]: now } }
    })
    return JSON.stringify({ pet: saved })
  }

  if (req.action === 'petAction') {
    const id = String(req.id || ''), kind = String(req.kind || '')
    if (!uid(id)) deny()
    const saved = savePet(nk, id, p => {
      if (!p.owners.includes(me)) deny()
      const next: PetDoc = { ...p, lastVisitBy: { ...p.lastVisitBy, [me]: now } }
      if (kind === 'train' && petTricks.includes(req.trick)) {
        next.tricks = p.tricks.includes(req.trick) ? p.tricks : [...p.tricks, req.trick]
      } else if (kind === 'walk') {
        next.walks = p.walks + 1
      } else if (kind === 'accessory' && petAccessories.includes(req.accessory)) {
        next.accessory = req.accessory
      } else if (kind === 'house' && petHouses.includes(req.house)) {
        next.house = req.house
      } else if (kind === 'birthday') {
        next.birthday = sanitizeText(req.birthday, 20)
      } else if (kind === 'compete') {
        next.competitions = [{ id: 'cmp-' + nk.uuidv4().slice(0, 6), ribbon: p.tricks.length >= 2 ? 'Joyful Star Ribbon' : 'Friendly Paw Ribbon', at: now }, ...p.competitions].slice(0, 12)
      } else if (kind === 'visit') {
        // Positive visit only! Zero decay/penalties ever.
      } else {
        throw { code: 3, message: 'Unknown pet action.' }
      }
      return next
    })
    return JSON.stringify({ pet: saved, greeting: positiveReturnGreeting(saved.name, now, now) })
  }

  if (req.action === 'sendMail') {
    const to = String(req.to || '')
    const kind = req.kind as MailKind
    const title = sanitizeText(req.title, 60)
    const body = sanitizeText(req.body, 400)
    if (!uid(to) || to === me || !mailKinds.includes(kind) || !title) throw { code: 3, message: 'Invalid message details.' }
    if (!permitted(nk, me, to)) deny()
    const rawDeliver = Number(req.deliverAt)
    const deliverAt = (kind === 'scheduled_message' || kind === 'surprise') && Number.isFinite(rawDeliver) ? rawDeliver : now
    const doc: MailDoc = {
      version: 1,
      id: nk.uuidv4(),
      from: me,
      to,
      kind,
      title,
      body,
      deliverAt,
      giftTag: kind === 'gift' ? sanitizeText(req.giftTag, 40) || 'Handmade keepsake' : undefined,
      readAt: null,
      createdAt: now
    }
    nk.storageWrite([put(mailStore, doc.id, doc, '*')])
    return JSON.stringify({ item: doc, delivered: doc.deliverAt <= now })
  }

  if (req.action === 'readMail') {
    const id = String(req.id || '')
    if (!uid(id)) deny()
    const row = get(nk, mailStore, id)
    if (!row) deny()
    const m = row.value as MailDoc
    if (!isMailVisible(m, me, now) || !permitted(nk, me, m.from)) deny()
    if (m.to === me && !m.readAt) {
      nk.storageWrite([put(mailStore, id, { ...m, readAt: now }, row.version)])
      return JSON.stringify({ item: { ...m, readAt: now, fromName: nameOf(nk, m.from) } })
    }
    return JSON.stringify({ item: { ...m, fromName: nameOf(nk, m.from) } })
  }

  if (req.action === 'templates') {
    return JSON.stringify({ templates: homeTemplates, lightingModes })
  }

  throw { code: 3, message: 'Unknown shared home action' }
}
