import {
  assertSession, auth, clock, deny, get, member, people, permitted, put, uid
} from './store'
import { createPairInvite, findPairInvite, getProfileRow, isUserOnline } from './cafe'
import { avatarOptions, clean } from '../shared/city'
import { resolveMeetingMode, scoreMatch } from '../shared/cafe'
import { visible } from '../shared/resident'
import {
  canSeeCityPlayer, CITY_NEARBY_RADIUS, CITY_NEARBY_TOLERANCE, CITY_SHARD_CAPACITY,
  cityOpcodes, isNearbyPlayer, sanitizeCityPose,
  type CityPlayer, type CityPose, type NearbyPlayerDetails
} from '../shared/city_presence'

type NK = nkruntime.Nakama
const cityStore = 'city_v1'

function findOrCreateCityShard(nk: NK): string {
  const shardKey = 'active'
  const existingRow = get(nk, cityStore, shardKey)
  const existingId = typeof existingRow?.value?.matchId === 'string' ? existingRow.value.matchId : ''
  if (existingId) {
    const live = nk.matchGet(existingId)
    if (live && live.label === 'city_v1' && live.size < CITY_SHARD_CAPACITY) return existingId
  }
  const listed = nk.matchList(10, true, 'city_v1', 0, CITY_SHARD_CAPACITY - 1, '')
  const candidate = listed[0]?.matchId || nk.matchCreate('city_v1', {})
  try {
    nk.storageWrite([put(cityStore, shardKey, { matchId: candidate }, existingRow?.version)])
    return candidate
  } catch {
    const winner = get(nk, cityStore, shardKey)?.value?.matchId
    if (typeof winner === 'string' && winner) return winner
    return candidate
  }
}

type CityMember = {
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

type CityMatchState = {
  members: Record<string, CityMember>
  pendingEpochs: Record<string, string>
  nextSlot: number
  ticks: number
  emptyTicks: number
}

type PersonRecord = {
  suspended?: boolean
  blocked?: string[]
  cityHidden?: boolean
  avatar?: unknown
}

function readPerson(nk: NK, userId: string): PersonRecord {
  return (get(nk, people, userId)?.value as PersonRecord | undefined) || {}
}

function toPublic(m: CityMember): CityPlayer {
  return { slot: m.slot, ...m.pose }
}

function visiblePeers(state: CityMatchState, viewer: CityMember): CityPlayer[] {
  const peers: CityPlayer[] = []
  for (const sid of Object.keys(state.members)) {
    const other = state.members[sid]
    if (canSeeCityPlayer(viewer, other)) peers.push(toPublic(other))
  }
  return peers
}

function sendSnapshotTo(dispatcher: nkruntime.MatchDispatcher, state: CityMatchState, viewer: CityMember) {
  dispatcher.broadcastMessage(
    cityOpcodes.presence,
    JSON.stringify({ players: visiblePeers(state, viewer) }),
    [viewer.presence]
  )
}

function sendAllSnapshots(dispatcher: nkruntime.MatchDispatcher, state: CityMatchState) {
  for (const sid of Object.keys(state.members)) {
    sendSnapshotTo(dispatcher, state, state.members[sid])
  }
}

function allowedRecipients(state: CityMatchState, actor: CityMember): nkruntime.Presence[] {
  const targets: nkruntime.Presence[] = []
  for (const sid of Object.keys(state.members)) {
    const viewer = state.members[sid]
    if (canSeeCityPlayer(viewer, actor)) targets.push(viewer.presence)
  }
  return targets
}

function refreshMember(nk: NK, m: CityMember) {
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

export const cityPresenceRpc: nkruntime.RpcFunction = (ctx, _logger, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const rec = readPerson(nk, me)
  if (rec.suspended) deny()
  const now = clock(ctx)

  const req = JSON.parse(payload || '{}') as { action?: string; hidden?: boolean; matchId?: string; slot?: string }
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

  if (req.action === 'join') {
    const matchId = findOrCreateCityShard(nk)
    return JSON.stringify({ matchId, hidden: Boolean(rec.cityHidden) })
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
        slot,
        discoverable: false,
        canInvite: false,
        name: 'Nearby resident',
        avatar,
        inviteState: existing.state,
        inviteId: existing.inviteId,
        dateId: existing.dateId,
        reason: 'This resident keeps their profile private.'
      } satisfies NearbyPlayerDetails)
    }
    const pub = visible(targetId, other.profile, other.profile.online && isUserOnline(nk, targetId))
    const scored = scoreMatch(
      { id: me, adult: true, suspended: mine.suspended, blocked: false, profile: mine.profile },
      { id: targetId, adult: true, suspended: false, blocked: false, profile: other.profile }
    )
    let canInvite = false
    let reason: string | undefined
    if (existing.state === 'active') reason = 'You already have an active date together.'
    else if (existing.state === 'pending_out') reason = 'Date invitation sent.'
    else if (existing.state === 'pending_in') reason = 'They invited you — check Matches to reply.'
    else if (!scored) {
      reason = resolveMeetingMode(mine.profile.modes, other.profile.modes)
        ? 'Dating age ranges do not overlap.'
        : 'Your selected intentions do not overlap yet.'
    } else {
      canInvite = true
    }
    return JSON.stringify({
      slot,
      discoverable: true,
      canInvite,
      name: pub.name || 'Nearby resident',
      online: pub.online,
      avatar,
      interests: pub.interests,
      gender: pub.gender,
      pronouns: pub.pronouns,
      occupation: pub.occupation,
      attraction: pub.attraction,
      modes: pub.modes,
      compatibility: scored?.score ?? null,
      inviteState: existing.state,
      inviteId: existing.inviteId,
      dateId: existing.dateId,
      reason
    } satisfies NearbyPlayerDetails)
  }

  if (req.action === 'invite') {
    const slot = typeof req.slot === 'string' ? req.slot : ''
    const targetId = resolveNearbySlot(nk, req.matchId, me, slot)
    if (!targetId || !permitted(nk, me, targetId)) deny()
    const other = getProfileRow(nk, targetId)
    if (!other || !other.profile.discover || other.muted.includes(me)) deny()
    const res = createPairInvite(nk, me, targetId, now, undefined, 'stranger')
    return JSON.stringify({
      slot,
      inviteId: res.id,
      duplicate: res.duplicate,
      inviteState: 'pending_out',
      meetingMode: res.meetingMode
    })
  }

  deny()
}

export const cityMatch: nkruntime.MatchHandler<CityMatchState> = {
  matchInit() {
    const state: CityMatchState = {
      members: {},
      pendingEpochs: {},
      nextSlot: 1,
      ticks: 0,
      emptyTicks: 0
    }
    return { state, tickRate: 10, label: 'city_v1' }
  },
  matchJoinAttempt(ctx, _logger, nk, _dispatcher, _tick, state, presence) {
    const userId = presence.userId
    if (!userId || !member(nk, userId)) {
      return { state, accept: false, rejectMessage: 'Sign in to join the shared city' }
    }
    const required = get(nk, auth, 'security-' + userId)?.value.epoch
    if (required && ctx.vars?.epoch !== required) {
      return { state, accept: false, rejectMessage: 'Session ended' }
    }
    const rec = readPerson(nk, userId)
    if (rec.suspended) {
      return { state, accept: false, rejectMessage: 'Account unavailable' }
    }
    if (Object.keys(state.members).length >= CITY_SHARD_CAPACITY) {
      return { state, accept: false, rejectMessage: 'Shard full' }
    }
    state.pendingEpochs[presence.sessionId] = String(ctx.vars?.epoch || '')
    return { state, accept: true }
  },
  matchJoin(_ctx, _logger, nk, dispatcher, _tick, state, presences) {
    for (const p of presences) {
      const rec = readPerson(nk, p.userId)
      const sessionEpoch = state.pendingEpochs[p.sessionId] || ''
      delete state.pendingEpochs[p.sessionId]
      const entry: CityMember = {
        presence: p,
        userId: p.userId,
        sessionEpoch,
        slot: 'p' + state.nextSlot++,
        hidden: Boolean(rec.cityHidden),
        suspended: Boolean(rec.suspended),
        blocked: Array.isArray(rec.blocked) ? rec.blocked.filter((id): id is string => typeof id === 'string') : [],
        pose: {
          x: 0,
          y: 0,
          z: 5.4,
          yaw: 0,
          walking: false,
          avatar: clean(avatarOptions, rec.avatar)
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
  matchLoop(_ctx, _logger, nk, dispatcher, _tick, state, messages) {
    state.ticks++
    if (state.ticks % 20 === 0) {
      let changed = false
      const toKick: nkruntime.Presence[] = []
      for (const sid of Object.keys(state.members)) {
        const entry = state.members[sid]
        const prevBlocked = entry.blocked.join(',')
        const prevHidden = entry.hidden
        const prevSusp = entry.suspended
        refreshMember(nk, entry)
        const required = get(nk, auth, 'security-' + entry.userId)?.value.epoch
        if (entry.suspended || !member(nk, entry.userId) || (required && entry.sessionEpoch !== required)) {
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
          if (hidden) {
            dispatcher.broadcastMessage(cityOpcodes.leave, JSON.stringify({ slot: actor.slot }), targets)
          } else {
            dispatcher.broadcastMessage(cityOpcodes.state, JSON.stringify({ player: toPublic(actor) }), targets)
          }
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
    let viewer: CityMember | undefined
    let target: CityMember | undefined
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
