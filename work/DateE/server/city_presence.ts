import {
  assertSession, auth, clock, deny, get, member, people, put
} from './store'
import { avatarOptions, clean } from '../shared/city'
import {
  canSeeCityPlayer, CITY_SHARD_CAPACITY, cityOpcodes, sanitizeCityPose,
  type CityPlayer, type CityPose
} from '../shared/city_presence'

type NK = nkruntime.Nakama

type CityMember = {
  presence: nkruntime.Presence
  userId: string
  sessionEpoch: string
  slot: string
  hidden: boolean
  suspended: boolean
  blocked: string[]
  pose: CityPose
  lastSentAt: number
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

export const cityPresenceRpc: nkruntime.RpcFunction = (ctx, _logger, nk, payload) => {
  const me = ctx.userId
  if (!me) throw { code: 16, message: 'Sign in first' }
  assertSession(ctx, nk)
  if (!member(nk, me)) deny()
  const rec = readPerson(nk, me)
  if (rec.suspended) deny()

  const req = JSON.parse(payload || '{}') as { action?: string; hidden?: boolean }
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
    const matches = nk.matchList(10, true, 'city_v1', 0, CITY_SHARD_CAPACITY - 1, '')
    const matchId = matches.length ? matches[0].matchId : nk.matchCreate('city_v1', {})
    return JSON.stringify({ matchId, hidden: Boolean(rec.cityHidden) })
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
  matchJoin(ctx, _logger, nk, dispatcher, _tick, state, presences) {
    const now = clock(ctx)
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
        lastSentAt: now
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
    const now = clock(ctx)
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
        if (now - actor.lastSentAt < 60) continue
        const pose = sanitizeCityPose(parsed)
        if (!pose) continue
        actor.pose = pose
        actor.lastSentAt = now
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
  matchSignal(_ctx, _logger, _nk, _dispatcher, _tick, state) {
    return { state }
  }
}
