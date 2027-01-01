import {
  assertSession, auth, clock, deny, get, list, member, people, permitted, put, uid
} from './store'
import { createPairInvite, findPairInvite, getProfileRow, isUserOnline } from './cafe'
import { hasUserPlaceAccess, userUnlockedPlaces } from './economy'
import { avatarOptions, clean } from '../shared/city'
import { scoreMatch } from '../shared/cafe'
import { visible } from '../shared/resident'
import {
  canSeeCityPlayer, CITY_NEARBY_RADIUS, CITY_NEARBY_TOLERANCE,
  cityOpcodes, isNearbyPlayer, sanitizeCityPose,
  type CityPlayer, type CityPose, type NearbyPlayerDetails
} from '../shared/city_presence'
import {
  canJoinPrivateRoom, getPremiumPlace, isPremiumPlaceId, PREMIUM_PLACES,
  type PlacePartySize, type PlaceRoomDoc, type PremiumPlaceId
} from '../shared/premiumPlaces'

type NK = nkruntime.Nakama
const premiumStore = 'premium_place_v1'

type PersonRecord = {
  suspended?: boolean
  blocked?: string[]
  cityHidden?: boolean
  avatar?: unknown
}

function readPerson(nk: NK, userId: string): PersonRecord {
  return (get(nk, people, userId)?.value as PersonRecord | undefined) || {}
}

function blockedBetween(nk: NK, a: string, b: string): boolean {
  if (a === b) return false
  const pa = readPerson(nk, a)
  const pb = readPerson(nk, b)
  if (pa.suspended || pb.suspended) return true
  if (Array.isArray(pa.blocked) && pa.blocked.includes(b)) return true
  if (Array.isArray(pb.blocked) && pb.blocked.includes(a)) return true
  return false
}

function readRoom(nk: NK, roomId: string): { room: PlaceRoomDoc; version: string } | null {
  const row = get(nk, premiumStore, 'room-' + roomId)
  if (!row) return null
  return { room: row.value as PlaceRoomDoc, version: row.version }
}

function roomByCode(nk: NK, code: string): string | null {
  const cleanCode = code.trim().toLowerCase()
  if (!/^[a-z0-9]{6,24}$/.test(cleanCode)) return null
  const row = get(nk, premiumStore, 'code-' + cleanCode)
  const roomId = row?.value?.roomId
  return typeof roomId === 'string' && roomId ? roomId : null
}

function updateRoom<T>(nk: NK, roomId: string, fn: (room: PlaceRoomDoc) => { room: PlaceRoomDoc; result: T; write?: boolean }): T | null {
  for (let i = 0; i < 8; i++) {
    const cur = readRoom(nk, roomId)
    if (!cur) return null
    const { room, result, write = true } = fn(cur.room)
    if (!write) return result
    try {
      nk.storageWrite([put(premiumStore, 'room-' + roomId, room, cur.version)])
      return result
    } catch { /* optimistic retry */ }
  }
  throw { code: 6, message: 'Room updated concurrently. Retry.' }
}

function nameOf(nk: NK, userId: string): string {
  const row = get(nk, people, userId)?.value as { profile?: { name?: string } } | undefined
  return row?.profile?.name || 'Guest'
}

function sanitizeRoomView(nk: NK, room: PlaceRoomDoc, viewerId: string) {
  const isHost = room.hostId === viewerId
  return {
    id: room.id,
    placeId: room.placeId,
    hostId: room.hostId,
    hostName: nameOf(nk, room.hostId),
    partySize: room.partySize,
    isHost,
    matchId: room.matchId,
    inviteCode: isHost ? room.inviteCode : undefined,
    memberIds: room.memberIds,
    members: room.memberIds.map(id => ({ id, name: nameOf(nk, id), isHost: id === room.hostId })),
    invitedIds: isHost ? room.invitedIds : undefined,
    closed: room.closed,
    createdAt: room.createdAt
  }
}

type PlaceMember = {
  presence: nkruntime.Presence
  userId: string
  sessionEpoch: string
  slot: string
  hidden: boolean
  suspended: boolean
  blocked: string[]
  pose: CityPose
  lastSentTick: number
}

type PlaceMatchState = {
  placeId: PremiumPlaceId
  roomId: string
  hostId: string
  partySize: PlacePartySize
  members: Record<string, PlaceMember>
  pendingEpochs: Record<string, string>
  nextSlot: number
  ticks: number
  emptyTicks: number
}

function toPublic(m: PlaceMember): CityPlayer {
  return { slot: m.slot, ...m.pose }
}

function visiblePeers(state: PlaceMatchState, viewer: PlaceMember): CityPlayer[] {
  const peers: CityPlayer[] = []
  for (const sid of Object.keys(state.members)) {
    const other = state.members[sid]
    if (canSeeCityPlayer(viewer, other)) peers.push(toPublic(other))
  }
  return peers
}

function sendSnapshotTo(dispatcher: nkruntime.MatchDispatcher, state: PlaceMatchState, viewer: PlaceMember) {
  dispatcher.broadcastMessage(
    cityOpcodes.presence,
    JSON.stringify({ players: visiblePeers(state, viewer) }),
    [viewer.presence]
  )
}

function sendAllSnapshots(dispatcher: nkruntime.MatchDispatcher, state: PlaceMatchState) {
  for (const sid of Object.keys(state.members)) {
    sendSnapshotTo(dispatcher, state, state.members[sid])
  }
}

function allowedRecipients(state: PlaceMatchState, actor: PlaceMember): nkruntime.Presence[] {
  const targets: nkruntime.Presence[] = []
  for (const sid of Object.keys(state.members)) {
    const viewer = state.members[sid]
    if (canSeeCityPlayer(viewer, actor)) targets.push(viewer.presence)
  }
  return targets
}

function refreshMember(nk: NK, m: PlaceMember) {
  const rec = readPerson(nk, m.userId)
  m.suspended = Boolean(rec.suspended)
  m.blocked = Array.isArray(rec.blocked) ? rec.blocked.filter((id): id is string => typeof id === 'string') : []
  if (typeof rec.cityHidden === 'boolean') m.hidden = rec.cityHidden
}

function resolveNearbySlot(nk: NK, matchId: unknown, viewerId: string, slot: unknown): string | null {
  if (typeof matchId !== 'string' || !matchId || typeof slot !== 'string' || !/^p\d+$/.test(slot)) return null
  let raw = ''
  try {
    raw = nk.matchSignal(matchId, JSON.stringify({ type: 'resolve', viewerId, slot }))
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const res = JSON.parse(raw) as { ok?: boolean; userId?: unknown }
    return res.ok && uid(res.userId) ? res.userId : null
  } catch {
    return null
  }
}

export const premiumPlaceRpc: nkruntime.RpcFunction = (ctx, _logger, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const rec = readPerson(nk, me)
  if (rec.suspended) deny()
  const now = clock(ctx)

  const req = JSON.parse(payload || '{}') as {
    action?: string
    placeId?: string
    roomId?: string
    inviteCode?: string
    partySize?: number
    inviteeIds?: string[]
    targetId?: string
    hidden?: boolean
    matchId?: string
    slot?: string
  }

  if (req.action === 'catalog') {
    const unlocked = userUnlockedPlaces(nk, me, now)
    const myRooms = list(nk, premiumStore)
      .filter(row => row.key.startsWith('room-'))
      .map(row => row.value as PlaceRoomDoc)
      .filter(room => !room.closed && (room.hostId === me || room.memberIds.includes(me) || room.invitedIds.includes(me)))
      .filter(room => hasUserPlaceAccess(nk, room.hostId, room.placeId, now))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(room => sanitizeRoomView(nk, room, me))
    return JSON.stringify({
      unlockedPlaces: unlocked,
      rooms: myRooms,
      places: PREMIUM_PLACES.map(p => ({
        id: p.id,
        name: p.name,
        shortName: p.shortName,
        region: p.region,
        skuId: p.skuId,
        priceInr: p.priceInr,
        unlocked: unlocked.includes(p.id),
        mapPoint: p.mapPoint
      }))
    })
  }

  if (req.action === 'createRoom' || req.action === 'join') {
    if (!isPremiumPlaceId(req.placeId)) throw { code: 3, message: 'Unknown destination.' }
    if (!hasUserPlaceAccess(nk, me, req.placeId, now)) {
      throw { code: 7, message: 'Unlock this destination pass to host a private date room.' }
    }
    const partySize: PlacePartySize = req.partySize === 4 ? 4 : 2
    const invitedIds: string[] = []
    if (Array.isArray(req.inviteeIds)) {
      for (const rawId of req.inviteeIds) {
        if (uid(rawId) && rawId !== me && permitted(nk, me, rawId) && !invitedIds.includes(rawId)) {
          invitedIds.push(rawId)
        }
        if (invitedIds.length >= partySize - 1) break
      }
    }
    const roomId = 'rm-' + nk.uuidv4().replace(/-/g, '').slice(0, 12)
    const inviteCode = nk.uuidv4().replace(/-/g, '').slice(0, 12).toLowerCase()
    const matchId = nk.matchCreate('premium_place_v1', {
      placeId: req.placeId,
      roomId,
      partySize,
      hostId: me
    })
    const room: PlaceRoomDoc = {
      id: roomId,
      placeId: req.placeId,
      hostId: me,
      matchId,
      partySize,
      inviteCode,
      invitedIds,
      memberIds: [me],
      closed: false,
      createdAt: now
    }
    nk.storageWrite([
      put(premiumStore, 'room-' + roomId, room),
      put(premiumStore, 'code-' + inviteCode, { roomId })
    ])
    return JSON.stringify({
      matchId,
      roomId,
      placeId: req.placeId,
      partySize,
      inviteCode,
      hidden: Boolean(rec.cityHidden),
      room: sanitizeRoomView(nk, room, me)
    })
  }

  if (req.action === 'joinRoom') {
    const requestedCode = typeof req.inviteCode === 'string' ? req.inviteCode.trim().toLowerCase() : ''
    const resolvedId = (typeof req.roomId === 'string' && req.roomId.trim()) || (requestedCode ? roomByCode(nk, requestedCode) : '')
    if (!resolvedId) throw { code: 7, message: 'Private room or invite link not found.' }
    const res = updateRoom<{ ok: true; room: PlaceRoomDoc } | { ok: false; message: string }>(nk, resolvedId, room => {
      const codeOk = Boolean(requestedCode) && room.inviteCode === requestedCode
      const hostHasPass = hasUserPlaceAccess(nk, room.hostId, room.placeId, now)
      const check = canJoinPrivateRoom(room, me, codeOk, hostHasPass, (a, b) => blockedBetween(nk, a, b))
      if (!check.ok) return { room, result: { ok: false, message: check.reason }, write: false }
      const nextMembers = room.memberIds.includes(me) ? room.memberIds : [...room.memberIds, me]
      let liveMatch = room.matchId
      const existingMatch = liveMatch ? nk.matchGet(liveMatch) : null
      if (!existingMatch) {
        liveMatch = nk.matchCreate('premium_place_v1', {
          placeId: room.placeId,
          roomId: room.id,
          partySize: room.partySize,
          hostId: room.hostId
        })
      }
      const nextRoom: PlaceRoomDoc = { ...room, memberIds: nextMembers, matchId: liveMatch }
      return { room: nextRoom, result: { ok: true, room: nextRoom }, write: nextMembers !== room.memberIds || liveMatch !== room.matchId }
    })
    if (!res) throw { code: 7, message: 'Private room unavailable.' }
    if (!res.ok) throw { code: 7, message: res.message }
    return JSON.stringify({
      matchId: res.room.matchId,
      roomId: res.room.id,
      placeId: res.room.placeId,
      partySize: res.room.partySize,
      hidden: Boolean(rec.cityHidden),
      room: sanitizeRoomView(nk, res.room, me)
    })
  }

  if (req.action === 'roomInfo') {
    const roomId = typeof req.roomId === 'string' ? req.roomId.trim() : ''
    const cur = roomId ? readRoom(nk, roomId) : null
    if (!cur || (cur.room.hostId !== me && !cur.room.memberIds.includes(me))) deny()
    return JSON.stringify({ room: sanitizeRoomView(nk, cur.room, me) })
  }

  if (req.action === 'inviteToRoom') {
    const roomId = typeof req.roomId === 'string' ? req.roomId.trim() : ''
    const targetId = typeof req.targetId === 'string' ? req.targetId.trim() : ''
    if (!roomId || !uid(targetId) || !permitted(nk, me, targetId)) deny()
    const updated = updateRoom<{ ok: true; room: PlaceRoomDoc } | { ok: false; message: string }>(nk, roomId, room => {
      if (room.hostId !== me || room.closed) return { room, result: { ok: false, message: 'Only the host can invite guests.' }, write: false }
      if (room.invitedIds.includes(targetId) || room.memberIds.includes(targetId)) {
        return { room, result: { ok: true, room }, write: false }
      }
      if (room.invitedIds.length >= room.partySize - 1 + 4) {
        return { room, result: { ok: false, message: 'Too many pending invites.' }, write: false }
      }
      const next: PlaceRoomDoc = { ...room, invitedIds: [...room.invitedIds, targetId] }
      return { room: next, result: { ok: true, room: next } }
    })
    if (!updated || !updated.ok) throw { code: 7, message: updated ? updated.message : 'Room unavailable.' }
    return JSON.stringify({ room: sanitizeRoomView(nk, updated.room, me) })
  }

  if (req.action === 'kickGuest') {
    const roomId = typeof req.roomId === 'string' ? req.roomId.trim() : ''
    const targetId = typeof req.targetId === 'string' ? req.targetId.trim() : ''
    if (!roomId || !uid(targetId) || targetId === me) deny()
    const updated = updateRoom<{ ok: true; room: PlaceRoomDoc } | { ok: false; message: string }>(nk, roomId, room => {
      if (room.hostId !== me) return { room, result: { ok: false, message: 'Host only.' }, write: false }
      const next: PlaceRoomDoc = {
        ...room,
        memberIds: room.memberIds.filter(id => id !== targetId),
        invitedIds: room.invitedIds.filter(id => id !== targetId)
      }
      return { room: next, result: { ok: true, room: next } }
    })
    if (!updated || !updated.ok) deny()
    return JSON.stringify({ room: sanitizeRoomView(nk, updated.room, me) })
  }

  if (req.action === 'rotateInviteCode') {
    const roomId = typeof req.roomId === 'string' ? req.roomId.trim() : ''
    if (!roomId) deny()
    const nextCode = nk.uuidv4().replace(/-/g, '').slice(0, 12).toLowerCase()
    const updated = updateRoom<{ oldCode: string; room: PlaceRoomDoc } | null>(nk, roomId, room => {
      if (room.hostId !== me || room.closed) return { room, result: null, write: false }
      const next: PlaceRoomDoc = { ...room, inviteCode: nextCode }
      return { room: next, result: { oldCode: room.inviteCode, room: next } }
    })
    if (!updated) deny()
    try { nk.storageDelete([{ collection: premiumStore, key: 'code-' + updated.oldCode, userId: '00000000-0000-0000-0000-000000000000' }]) } catch { /* ignore */ }
    nk.storageWrite([put(premiumStore, 'code-' + nextCode, { roomId })])
    return JSON.stringify({ room: sanitizeRoomView(nk, updated.room, me) })
  }

  if (req.action === 'closeRoom') {
    const roomId = typeof req.roomId === 'string' ? req.roomId.trim() : ''
    if (!roomId) deny()
    const updated = updateRoom<PlaceRoomDoc | null>(nk, roomId, room => {
      if (room.hostId !== me) return { room, result: null, write: false }
      return { room: { ...room, closed: true }, result: { ...room, closed: true } }
    })
    if (!updated) deny()
    return JSON.stringify({ closed: true, roomId })
  }

  if (req.action === 'visibility') {
    const hidden = Boolean(req.hidden)
    const row = get(nk, people, me)
    if (row) {
      nk.storageWrite([put(people, me, { ...(row.value as object), cityHidden: hidden }, row.version)])
    } else {
      nk.storageWrite([put(people, me, { cityHidden: hidden })])
    }
    return JSON.stringify({ hidden })
  }

  if (req.action === 'inspect') {
    const slot = typeof req.slot === 'string' ? req.slot : ''
    const targetId = resolveNearbySlot(nk, req.matchId, me, slot)
    if (!targetId || !permitted(nk, me, targetId)) {
      return JSON.stringify({ slot, unavailable: true } satisfies NearbyPlayerDetails)
    }
    const mine = getProfileRow(nk, me)
    const other = getProfileRow(nk, targetId)
    if (!mine || !other || other.muted.includes(me)) {
      return JSON.stringify({ slot, unavailable: true } satisfies NearbyPlayerDetails)
    }
    const existing = findPairInvite(nk, me, targetId, now)
    const avatar = clean(avatarOptions, other.designs?.avatar)
    if (!other.profile.discover) {
      return JSON.stringify({
        slot, discoverable: false, canInvite: false, name: 'Date guest', avatar,
        inviteState: existing.state, inviteId: existing.inviteId, dateId: existing.dateId,
        reason: 'This resident keeps their profile private.'
      } satisfies NearbyPlayerDetails)
    }
    const pub = visible(targetId, other.profile, other.profile.online && isUserOnline(nk, targetId))
    const scored = scoreMatch(
      { id: me, adult: true, suspended: mine.suspended, blocked: false, profile: mine.profile },
      { id: targetId, adult: true, suspended: false, blocked: false, profile: other.profile }
    )
    return JSON.stringify({
      slot, discoverable: true, canInvite: Boolean(scored && existing.state === 'none'),
      name: pub.name || 'Date guest', online: pub.online, avatar,
      interests: pub.interests, gender: pub.gender, pronouns: pub.pronouns,
      occupation: pub.occupation, attraction: pub.attraction, modes: pub.modes,
      compatibility: scored?.score ?? null, inviteState: existing.state,
      inviteId: existing.inviteId, dateId: existing.dateId,
      reason: existing.state === 'active' ? 'You already have an active date together.' : undefined
    } satisfies NearbyPlayerDetails)
  }

  if (req.action === 'invite') {
    const slot = typeof req.slot === 'string' ? req.slot : ''
    const targetId = resolveNearbySlot(nk, req.matchId, me, slot)
    if (!targetId || !permitted(nk, me, targetId)) deny()
    const other = getProfileRow(nk, targetId)
    if (!other || !other.profile.discover || other.muted.includes(me)) deny()
    const res = createPairInvite(nk, me, targetId, now, undefined, 'stranger')
    return JSON.stringify({ slot, inviteId: res.id, duplicate: res.duplicate, inviteState: 'pending_out', meetingMode: res.meetingMode })
  }

  deny()
}

export const premiumPlaceMatch: nkruntime.MatchHandler<PlaceMatchState> = {
  matchInit(_ctx, _logger, _nk, params) {
    const placeId = isPremiumPlaceId(params?.placeId) ? params.placeId : 'santorini_terrace'
    const roomId = typeof params?.roomId === 'string' ? params.roomId : ''
    const hostId = typeof params?.hostId === 'string' ? params.hostId : ''
    const partySize: PlacePartySize = params?.partySize === 4 ? 4 : 2
    const state: PlaceMatchState = {
      placeId,
      roomId,
      hostId,
      partySize,
      members: {},
      pendingEpochs: {},
      nextSlot: 1,
      ticks: 0,
      emptyTicks: 0
    }
    return { state, tickRate: 10, label: 'premium_place_v1:' + roomId }
  },
  matchJoinAttempt(ctx, _logger, nk, _dispatcher, _tick, state, presence) {
    const userId = presence.userId
    if (!userId || !member(nk, userId)) {
      return { state, accept: false, rejectMessage: 'Sign in to join this private destination' }
    }
    const required = get(nk, auth, 'security-' + userId)?.value.epoch
    if (required && ctx.vars?.epoch !== required) {
      return { state, accept: false, rejectMessage: 'Session ended' }
    }
    const rec = readPerson(nk, userId)
    if (rec.suspended) {
      return { state, accept: false, rejectMessage: 'Account unavailable' }
    }
    const roomRow = state.roomId ? readRoom(nk, state.roomId) : null
    if (!roomRow || roomRow.room.closed) {
      return { state, accept: false, rejectMessage: 'Private room closed or unavailable' }
    }
    const hostHasPass = hasUserPlaceAccess(nk, roomRow.room.hostId, state.placeId, clock(ctx))
    if (!hostHasPass) {
      return { state, accept: false, rejectMessage: 'Host destination pass required' }
    }
    if (roomRow.room.hostId !== userId && !roomRow.room.memberIds.includes(userId)) {
      return { state, accept: false, rejectMessage: 'Private invitation required for this room' }
    }
    for (const sid of Object.keys(state.members)) {
      const m = state.members[sid]
      if (m.userId !== userId && blockedBetween(nk, m.userId, userId)) {
        return { state, accept: false, rejectMessage: 'Unavailable' }
      }
    }
    const activeSameUser = Object.keys(state.members).some(sid => state.members[sid].userId === userId)
    if (!activeSameUser && Object.keys(state.members).length >= state.partySize) {
      return { state, accept: false, rejectMessage: `Private room is full (${state.partySize}/${state.partySize})` }
    }
    state.pendingEpochs[presence.sessionId] = String(ctx.vars?.epoch || '')
    return { state, accept: true }
  },
  matchJoin(_ctx, _logger, nk, dispatcher, _tick, state, presences) {
    const spec = getPremiumPlace(state.placeId)!
    for (const p of presences) {
      const rec = readPerson(nk, p.userId)
      const sessionEpoch = state.pendingEpochs[p.sessionId] || ''
      delete state.pendingEpochs[p.sessionId]
      const entry: PlaceMember = {
        presence: p,
        userId: p.userId,
        sessionEpoch,
        slot: 'p' + state.nextSlot++,
        hidden: Boolean(rec.cityHidden),
        suspended: Boolean(rec.suspended),
        blocked: Array.isArray(rec.blocked) ? rec.blocked.filter((id): id is string => typeof id === 'string') : [],
        pose: {
          x: spec.spawn.x, y: 0, z: spec.spawn.z, yaw: spec.spawn.yaw,
          walking: false, avatar: clean(avatarOptions, rec.avatar)
        },
        lastSentTick: -1
      }
      state.members[p.sessionId] = entry
      const targets = allowedRecipients(state, entry)
      if (targets.length) {
        dispatcher.broadcastMessage(cityOpcodes.state, JSON.stringify({ player: toPublic(entry) }), targets)
      }
      sendSnapshotTo(dispatcher, state, entry)
    }
    state.emptyTicks = 0
    return { state }
  },
  matchLeave(_ctx, _logger, _nk, dispatcher, _tick, state, presences) {
    for (const p of presences) {
      const entry = state.members[p.sessionId]
      if (!entry) continue
      delete state.members[p.sessionId]
      const targets = allowedRecipients(state, entry)
      if (targets.length) {
        dispatcher.broadcastMessage(cityOpcodes.leave, JSON.stringify({ slot: entry.slot }), targets)
      }
    }
    return { state }
  },
  matchLoop(ctx, _logger, nk, dispatcher, _tick, state, messages) {
    state.ticks++
    if (state.ticks % 20 === 0) {
      const now = clock(ctx)
      const roomRow = state.roomId ? readRoom(nk, state.roomId) : null
      const roomClosed = !roomRow || roomRow.room.closed
      const hostHasPass = roomRow ? hasUserPlaceAccess(nk, roomRow.room.hostId, state.placeId, now) : false
      let changed = false
      const toKick: nkruntime.Presence[] = []
      for (const sid of Object.keys(state.members)) {
        const entry = state.members[sid]
        const prevBlocked = entry.blocked.join(',')
        const prevHidden = entry.hidden
        const prevSusp = entry.suspended
        refreshMember(nk, entry)
        const required = get(nk, auth, 'security-' + entry.userId)?.value.epoch
        const stillAllowed =
          !roomClosed &&
          hostHasPass &&
          roomRow &&
          (roomRow.room.hostId === entry.userId || roomRow.room.memberIds.includes(entry.userId))
        if (!stillAllowed || entry.suspended || !member(nk, entry.userId) || (required && entry.sessionEpoch !== required)) {
          toKick.push(entry.presence)
          delete state.members[sid]
          changed = true
          continue
        }
        if (entry.blocked.join(',') !== prevBlocked || entry.hidden !== prevHidden || entry.suspended !== prevSusp) {
          changed = true
        }
      }
      if (toKick.length) dispatcher.matchKick(toKick)
      if (changed) sendAllSnapshots(dispatcher, state)
    }

    for (const m of messages) {
      const actor = state.members[m.sender.sessionId]
      if (!actor) continue
      let parsed: unknown
      try { parsed = JSON.parse(nk.binaryToString(m.data)) } catch { continue }

      if (m.opCode === cityOpcodes.hidden) {
        const hidden = Boolean((parsed as { hidden?: unknown })?.hidden)
        if (actor.hidden === hidden) continue
        actor.hidden = hidden
        const targets = allowedRecipients(state, actor)
        if (targets.length) {
          dispatcher.broadcastMessage(
            hidden ? cityOpcodes.leave : cityOpcodes.state,
            JSON.stringify(hidden ? { slot: actor.slot } : { player: toPublic(actor) }),
            targets
          )
        }
        continue
      }

      if (m.opCode === cityOpcodes.state) {
        if (state.ticks === actor.lastSentTick) continue
        const pose = sanitizeCityPose(parsed)
        if (!pose) continue
        actor.pose = pose
        actor.lastSentTick = state.ticks
        const targets = allowedRecipients(state, actor)
        if (targets.length) {
          dispatcher.broadcastMessage(cityOpcodes.state, JSON.stringify({ player: toPublic(actor) }), targets)
        }
      }
    }

    if (!Object.keys(state.members).length) {
      state.emptyTicks++
      if (state.emptyTicks > 300) return null
    } else {
      state.emptyTicks = 0
    }
    return { state }
  },
  matchTerminate(_ctx, _logger, _nk, _dispatcher, _tick, state) {
    return { state }
  },
  matchSignal(_ctx, _logger, _nk, _dispatcher, _tick, state, data) {
    let payload: { type?: string; viewerId?: string; slot?: string } | null = null
    try { payload = JSON.parse(data) } catch { return { state, data: JSON.stringify({ ok: false }) } }
    if (payload?.type !== 'resolve' || !payload.viewerId || !payload.slot) {
      return { state, data: JSON.stringify({ ok: false }) }
    }
    let viewer: PlaceMember | undefined
    let target: PlaceMember | undefined
    for (const sid of Object.keys(state.members)) {
      const m = state.members[sid]
      if (!viewer && m.userId === payload.viewerId) viewer = m
      if (!target && m.slot === payload.slot) target = m
    }
    if (!viewer || !target || !canSeeCityPlayer(viewer, target)) {
      return { state, data: JSON.stringify({ ok: false }) }
    }
    if (!isNearbyPlayer(viewer.pose, target.pose, CITY_NEARBY_RADIUS + CITY_NEARBY_TOLERANCE)) {
      return { state, data: JSON.stringify({ ok: false }) }
    }
    return { state, data: JSON.stringify({ ok: true, userId: target.userId }) }
  }
}
