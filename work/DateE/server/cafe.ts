import { plaza } from '../shared/scene'
import { defaults, visible, type Person, type Profile } from '../shared/resident'
import {
  cafeOpcodes, dayMs, defaultPose, entrances, getCafe, getEntrance,
  notificationText, pickNearestCafe, resolveMeetingMode, sanitizeMessageText,
  scoreMatch, validatePose,
  type CafePrefs, type ChatMessage, type DateInvite, type DateInviteView,
  type FriendRequest, type NotificationItem, type Pose, type Recommendation, type VenueKind
} from '../shared/cafe'
import {
  applyActivityCommand, emptyActivities, muralVisible, mysteryCluesA, mysteryCluesB,
  resolvePostDate, type ActivitiesState, type ActivityCommand, type PostChoice, type SharedMemory
} from '../shared/date'
import {
  assertSession, auth, clock, deny, get, key, list, member, pairKey,
  people, permitted, put, social, uid
} from './store'
import { pilotDashboard, recordPilotEvent } from './pilot'

type NK = nkruntime.Nakama
type MatchState = {
  dateId: string; from: string; to: string; epoch: string; seed: number; venue: VenueKind
  poses: Record<string, Pose>
  presences: Record<string, { presence: nkruntime.Presence; userId: string }>
  dirty: boolean; ticks: number; emptyTicks: number
}

function isOnline(nk: NK, id: string) {
  return (nk.streamUserList({ mode: 0, subject: id }, true, true) || []).length > 0
}
function pairEpoch(nk: NK, a: string, b: string) {
  return String(get(nk, auth, pairKey(a, b))?.value.epoch || '')
}
function quietThreshold(ctx: nkruntime.Context) {
  const raw = Number(ctx.env.DATEE_QUIET_MS)
  return Number.isFinite(raw) && raw >= 500 ? raw : 60000
}
export function getProfileRow(nk: NK, id: string) {
  const m = member(nk, id)
  if (!m) return null
  const row = get(nk, people, id)?.value
  const profile = (row?.profile as Profile | undefined) || defaults(m.intent)
  return {
    id, adult: true, suspended: !!row?.suspended,
    blocked: (row?.blocked as string[] | undefined) || [],
    muted: (row?.muted as string[] | undefined) || [],
    profile, designs: row?.designs
  }
}

export function isUserOnline(nk: NK, id: string) {
  return isOnline(nk, id)
}

export function findPairInvite(nk: NK, me: string, target: string, now: number): {
  state: 'none' | 'pending_out' | 'pending_in' | 'active'
  inviteId?: string
  dateId?: string
} {
  const epoch = pairEpoch(nk, me, target)
  const existing = list(nk, social).find(x =>
    x.key.startsWith('invite-') &&
    ((x.value.from === me && x.value.to === target) || (x.value.from === target && x.value.to === me)) &&
    ((x.value.state === 'pending' && Number(x.value.expiresAt) > now) || x.value.state === 'active') &&
    (x.value.epoch || '') === epoch
  )
  if (!existing) return { state: 'none' }
  if (existing.value.state === 'active') return { state: 'active', dateId: String(existing.value.id) }
  return existing.value.from === me
    ? { state: 'pending_out', inviteId: String(existing.value.id) }
    : { state: 'pending_in', inviteId: String(existing.value.id) }
}

export function createPairInvite(
  nk: NK,
  me: string,
  target: string,
  now: number,
  entrance?: string,
  origin: 'invite' | 'stranger' = 'stranger'
) {
  if (!uid(target) || target === me) deny()
  const mine = getProfileRow(nk, me)
  const other = getProfileRow(nk, target)
  if (!mine || !other || mine.suspended || !permitted(nk, me, target) || other.muted.includes(me)) deny()
  const epoch = pairEpoch(nk, me, target)
  const meeting = resolveMeetingMode(mine.profile.modes, other.profile.modes)
  if (!meeting) deny()
  const romance = mine.profile.modes.some(m => m !== 'Social living') && other.profile.modes.some(m => m !== 'Social living')
  if (romance && Math.max(mine.profile.min, other.profile.min) > Math.min(mine.profile.max, other.profile.max)) deny()
  const existing = list(nk, social).find(x =>
    x.key.startsWith('invite-') &&
    ((x.value.from === me && x.value.to === target) || (x.value.from === target && x.value.to === me)) &&
    ((x.value.state === 'pending' && Number(x.value.expiresAt) > now) || x.value.state === 'active') &&
    (x.value.epoch || '') === epoch
  )
  if (existing) return { id: String(existing.value.id), duplicate: true, meetingMode: String(existing.value.meetingMode || meeting.mode), realWorldAllowed: existing.value.realWorldAllowed === true }
  const myPrefs = getPrefs(nk, me)
  const fromEntrance = typeof entrance === 'string' && getEntrance(entrance) ? entrance : myPrefs.entrance
  const toEntrance = getPrefs(nk, target).entrance
  const planned = pickNearestCafe(fromEntrance, toEntrance)
  const id = nk.uuidv4()
  const invite: DateInvite = {
    id, from: me, to: target, fromEntrance, toEntrance,
    cafeId: planned.cafe.id, sceneSeed: planned.cafe.seed,
    venue: 'cafe',
    meetingMode: meeting.mode,
    realWorldAllowed: meeting.realWorldAllowed,
    origin,
    state: 'pending', createdAt: now, expiresAt: now + dayMs, updatedAt: now,
    epoch, poses: {}, messages: [], seq: 0, activities: emptyActivities()
  }
  nk.storageWrite([put(social, 'invite-' + id, invite)])
  pushNotice(nk, target, 'invite', mine.profile.name, now)
  return { id, duplicate: false, meetingMode: meeting.mode, realWorldAllowed: meeting.realWorldAllowed }
}
function getPrefs(nk: NK, id: string): CafePrefs {
  const stored = get(nk, social, 'prefs-' + id)?.value
  const entrance = typeof stored?.entrance === 'string' && getEntrance(stored.entrance)
    ? stored.entrance : entrances[0].id
  return { entrance, quiet: stored?.quiet === true, discreet: stored?.discreet === true }
}
function pushNotice(nk: NK, userId: string, kind: NotificationItem['kind'], fromName: string, now: number) {
  const prefs = getPrefs(nk, userId)
  const id = nk.uuidv4()
  const item: NotificationItem = {
    id, kind, at: now, quiet: prefs.quiet,
    text: notificationText(kind, fromName || 'A resident', prefs.discreet)
  }
  nk.storageWrite([put(social, 'notice-' + userId + '-' + id, { ...item, userId })])
  const existing = list(nk, social).filter(x => x.key.startsWith('notice-' + userId + '-'))
    .sort((a, b) => Number(b.value.at) - Number(a.value.at))
  if (existing.length > 25) {
    nk.storageDelete(existing.slice(25).map(x => key(social, x.key)))
  }
}
// Never reveal either resident's starting entrance in the client view.
function viewInvite(invite: DateInvite): DateInviteView {
  const cafe = getCafe(invite.cafeId)
  return {
    id: invite.id, from: invite.from, to: invite.to,
    cafeId: invite.cafeId, cafeName: cafe?.name || 'Bloom Café',
    sceneSeed: invite.sceneSeed, matchId: invite.matchId,
    venue: invite.venue || 'cafe',
    meetingMode: invite.meetingMode || 'Virtual date',
    realWorldAllowed: invite.realWorldAllowed === true,
    scheduledFor: invite.scheduledFor,
    state: invite.state, createdAt: invite.createdAt,
    expiresAt: invite.expiresAt, updatedAt: invite.updatedAt,
    completedAt: invite.completedAt
  }
}
function signalSafe(nk: NK, matchId: string | undefined, payload: object) {
  if (!matchId) return
  try { nk.matchSignal(matchId, JSON.stringify(payload)) } catch { /* match already closed */ }
}
function authorizeInvite(nk: NK, invite: DateInvite | undefined, me: string, allowedStates: DateInvite['state'][]) {
  if (!invite) return false
  if (me !== invite.from && me !== invite.to) return false
  if (!allowedStates.includes(invite.state)) return false
  if (!permitted(nk, invite.from, invite.to)) return false
  return (invite.epoch || '') === pairEpoch(nk, invite.from, invite.to)
}
function persistPoses(nk: NK, state: MatchState, now: number) {
  const rec = get(nk, social, 'invite-' + state.dateId)
  if (!rec) return
  const inv = rec.value as DateInvite
  if (inv.state !== 'active') return
  try {
    nk.storageWrite([put(social, rec.key, { ...inv, poses: state.poses, updatedAt: now }, rec.version)])
  } catch { /* ignore concurrent chat/activity write */ }
}
function safePerson(nk: NK, viewerMuted: string[], id: string): Person | undefined {
  const row = getProfileRow(nk, id)
  if (!row || !row.profile.discover) return undefined
  return {
    ...visible(id, row.profile, row.profile.online && isOnline(nk, id)),
    muted: viewerMuted.includes(id),
    avatar: row.designs?.avatar
  }
}
function ensureMatch(nk: NK, inviteRec: nkruntime.StorageObject, invite: DateInvite): string {
  if (invite.matchId) {
    try { if (nk.matchGet(invite.matchId)) return invite.matchId } catch { /* recreate below */ }
  }
  const matchId = nk.matchCreate('cafe_v3', { dateId: invite.id })
  nk.storageWrite([put(social, inviteRec.key, { ...invite, matchId }, inviteRec.version)])
  return matchId
}
function memoryKey(a: string, b: string) {
  return 'memory-' + [a, b].sort().join('-')
}
function readActivities(inv: DateInvite): ActivitiesState {
  const raw = inv.activities as ActivitiesState | undefined
  if (raw && raw.napkin && raw.mystery && raw.sandcastle && Array.isArray(raw.processedActionIds)) return raw
  return emptyActivities()
}
function sessionPayload(nk: NK, ctx: nkruntime.Context, inv: DateInvite, me: string, other: string) {
  const mem = get(nk, social, memoryKey(inv.from, inv.to))?.value as SharedMemory | undefined
  const memAllowed = mem && mem.status !== 'withdrawn' ? mem : null
  const showMural = muralVisible(memAllowed, inv.id, inv.from, inv.to)
  const myClues = me === inv.from ? mysteryCluesA : mysteryCluesB
  return {
    venue: inv.venue || 'cafe',
    activities: readActivities(inv),
    memory: memAllowed ? {
      id: memAllowed.id, sourceDateId: memAllowed.sourceDateId, sceneVersion: memAllowed.sceneVersion,
      status: memAllowed.status, approvals: memAllowed.approvals,
      approvedByMe: memAllowed.approvals.includes(me),
      drawing: showMural || memAllowed.approvals.includes(me) ? memAllowed.drawing : []
    } : null,
    muralVisible: showMural,
    muralDrawing: showMural && memAllowed ? memAllowed.drawing : null,
    myClues,
    quietMs: quietThreshold(ctx),
    lastActivityAt: inv.lastActivityAt || inv.updatedAt,
    completedBy: inv.completedBy || {},
    myChoice: inv.postChoices?.[me] || null,
    postOutcome: resolvePostDate(inv.postChoices, me, other)
  }
}

export function revokePairSocial(nk: NK, a: string, b: string, now: number) {
  const rows = list(nk, social)
  const deletes: nkruntime.StorageDeleteRequest[] = []
  const updates: nkruntime.StorageWriteRequest[] = []
  for (const row of rows) {
    const v = row.value
    const pairMatch = (v.from === a && v.to === b) || (v.from === b && v.to === a)
    if (row.key === memoryKey(a, b) && v.status !== 'withdrawn') {
      updates.push(put(social, row.key, { ...v, status: 'withdrawn', approvals: [], updatedAt: now }, row.version))
      continue
    }
    if (!pairMatch) continue
    if (row.key.startsWith('interest-')) {
      deletes.push(key(social, row.key))
    } else if (row.key.startsWith('friend-') && (v.state === 'pending' || v.state === 'accepted')) {
      updates.push(put(social, row.key, { ...v, state: 'cancelled', updatedAt: now }, row.version))
    } else if (row.key.startsWith('invite-') && (v.state === 'pending' || v.state === 'active')) {
      if (v.matchId) signalSafe(nk, String(v.matchId), { type: 'revoke' })
      updates.push(put(social, row.key, { ...v, state: 'ended', endedEarly: true, updatedAt: now }, row.version))
    }
  }
  if (deletes.length) nk.storageDelete(deletes)
  if (updates.length) nk.storageWrite(updates)
}

export function revokeAllUserSocial(nk: NK, userId: string, now: number, removeAll = false) {
  const rows = list(nk, social)
  const deletes: nkruntime.StorageDeleteRequest[] = []
  const updates: nkruntime.StorageWriteRequest[] = []
  for (const row of rows) {
    const v = row.value
    const involves = v.from === userId || v.to === userId || v.userId === userId ||
      row.key === 'prefs-' + userId || row.key.startsWith('notice-' + userId + '-') ||
      (row.key.startsWith('memory-') && row.key.indexOf(userId) !== -1)
    if (!involves) continue
    if (row.key.startsWith('invite-') && v.matchId) signalSafe(nk, String(v.matchId), { type: 'revoke' })
    if (removeAll) {
      deletes.push(key(social, row.key))
    } else if (row.key.startsWith('memory-') && v.status !== 'withdrawn') {
      updates.push(put(social, row.key, { ...v, status: 'withdrawn', approvals: [], updatedAt: now }, row.version))
    } else if (row.key.startsWith('invite-') && (v.state === 'pending' || v.state === 'active')) {
      updates.push(put(social, row.key, { ...v, state: 'ended', endedEarly: true, updatedAt: now }, row.version))
    } else if (row.key.startsWith('friend-') && v.state === 'pending') {
      updates.push(put(social, row.key, { ...v, state: 'cancelled', updatedAt: now }, row.version))
    }
  }
  if (deletes.length) nk.storageDelete(deletes)
  if (updates.length) nk.storageWrite(updates)
}

export const cafe: nkruntime.RpcFunction = (ctx, _logger, nk, payload) => {
  const me = ctx.userId
  if (!me) deny()
  assertSession(ctx, nk)
  const mine = getProfileRow(nk, me)
  if (!mine) deny()
  const req = JSON.parse(payload || '{}'), action = req.action, now = clock(ctx)
  const myPrefs = getPrefs(nk, me)

  if (action === 'pilotEvent') {
    if (req.kind === 'preview_open' || req.kind === 'avatar_saved') {
      if (mine.profile.analyticsOptIn === true) {
        recordPilotEvent(nk, req.kind, now, { userIds: [me] })
      }
      return JSON.stringify({ ok: true })
    }
    deny()
  }
  if (action === 'pilotDashboard') {
    const moderator = !!get(nk, auth, 'moderator-' + me) && !mine.suspended
    if (!moderator) deny()
    return JSON.stringify(pilotDashboard(nk, now))
  }

  if (action === 'prefs') {
    if (req.entrance !== undefined || req.quiet !== undefined || req.discreet !== undefined) {
      const next: CafePrefs = {
        entrance: typeof req.entrance === 'string' && getEntrance(req.entrance) ? req.entrance : myPrefs.entrance,
        quiet: typeof req.quiet === 'boolean' ? req.quiet : myPrefs.quiet,
        discreet: typeof req.discreet === 'boolean' ? req.discreet : myPrefs.discreet
      }
      const prev = get(nk, social, 'prefs-' + me)
      nk.storageWrite([put(social, 'prefs-' + me, next, prev?.version)])
      return JSON.stringify({ prefs: next })
    }
    return JSON.stringify({ prefs: myPrefs })
  }

  if (action === 'leave' && uid(req.dateId)) {
    const rec = get(nk, social, 'invite-' + req.dateId)
    if (!rec) deny()
    const inv = rec.value as DateInvite
    if (inv.from !== me && inv.to !== me) deny()
    if (inv.state === 'active' || inv.state === 'pending') {
      const early = inv.state === 'active'
      nk.storageWrite([put(social, rec.key, { ...inv, state: 'ended', endedEarly: early, updatedAt: now }, rec.version)])
      if (early) {
        recordPilotEvent(nk, 'early_exit', now, {
          pairId: pairKey(inv.from, inv.to), dateId: inv.id, origin: inv.origin || 'stranger', userIds: [inv.from, inv.to]
        })
      }
      signalSafe(nk, inv.matchId, { type: 'revoke' })
    }
    return JSON.stringify({ ended: true })
  }

  if (mine.suspended) deny()

  const expireRow = (rec: nkruntime.StorageObject) => {
    const v = rec.value
    if (v.state === 'pending' && Number(v.expiresAt) <= now) {
      try { nk.storageWrite([put(social, rec.key, { ...v, state: 'expired', updatedAt: now }, rec.version)]) } catch { /* ignore */ }
      return { ...v, state: 'expired' }
    }
    return v
  }

  if (action === 'recommendations' || action === 'list') {
    const allSocial = list(nk, social)
    const interests = new Set<string>()
    const interestedInMe = new Set<string>()
    const friends: FriendRequest[] = []
    const invites: DateInvite[] = []
    const notifications: NotificationItem[] = []
    const validPair = (a: string, b: string, epoch: string) =>
      permitted(nk, a, b) && (epoch || '') === pairEpoch(nk, a, b)

    for (const row of allSocial) {
      if (row.key.startsWith('interest-')) {
        const v = row.value
        if (v.from === me && validPair(me, v.to, v.epoch)) interests.add(v.to)
        else if (v.to === me && validPair(me, v.from, v.epoch)) interestedInMe.add(v.from)
      } else if (row.key.startsWith('friend-')) {
        const v = expireRow(row) as FriendRequest
        if ((v.from === me || v.to === me) && validPair(v.from, v.to, v.epoch)) friends.push(v)
      } else if (row.key.startsWith('invite-')) {
        const v = expireRow(row) as DateInvite
        if ((v.from === me || v.to === me) && validPair(v.from, v.to, v.epoch)) invites.push(v)
      } else if (row.key.startsWith('notice-' + me + '-')) {
        const v = row.value as NotificationItem
        notifications.push({ id: v.id, kind: v.kind, at: v.at, text: v.text, quiet: v.quiet })
      }
    }

    const activeFriends = (other: string) => {
      const fr = friends.find(f => (f.from === other || f.to === other) && (f.state === 'pending' || f.state === 'accepted'))
      if (!fr) return { friendState: 'none' as const }
      if (fr.state === 'accepted') return { friendState: 'friends' as const, friendRequestId: fr.id }
      return { friendState: fr.from === me ? 'outgoing' as const : 'incoming' as const, friendRequestId: fr.id }
    }

    const items: Recommendation[] = []
    for (const row of list(nk, people)) {
      const otherId = row.key
      if (otherId === me || mine.muted.includes(otherId)) continue
      const candidate = row.value as { profile: Profile; blocked?: string[]; muted?: string[]; suspended?: boolean; designs?: { avatar?: Person['avatar'] } }
      if (!candidate?.profile?.discover || candidate.suspended || mine.blocked.includes(otherId) || (candidate.blocked || []).includes(me)) continue
      const scored = scoreMatch(
        { id: me, adult: true, suspended: mine.suspended, blocked: false, profile: mine.profile },
        { id: otherId, adult: true, suspended: false, blocked: false, profile: candidate.profile }
      )
      if (!scored || !member(nk, otherId)) continue
      const fState = activeFriends(otherId)
      const inv = invites.find(i => (i.from === otherId || i.to === otherId) && (i.state === 'pending' || i.state === 'active'))
      items.push({
        ...visible(otherId, candidate.profile, candidate.profile.online && isOnline(nk, otherId)),
        avatar: candidate.designs?.avatar,
        muted: false,
        score: scored.score,
        reasons: scored.reasons,
        meetingMode: scored.meetingMode,
        realWorldAllowed: scored.realWorldAllowed,
        suggestedActivity: scored.suggestedActivity,
        interested: interests.has(otherId),
        mutual: interests.has(otherId) && interestedInMe.has(otherId),
        ...fState,
        inviteId: inv?.state === 'pending' ? inv.id : undefined,
        activeDateId: inv?.state === 'active' ? inv.id : undefined
      })
    }
    items.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (a.id < b.id ? -1 : 1))
    const attach = <T extends { from: string; to: string }>(arr: T[]) => arr.map(item => {
      const other = item.from === me ? item.to : item.from
      return { ...item, person: safePerson(nk, mine.muted, other) }
    })
    notifications.sort((a, b) => b.at - a.at)
    return JSON.stringify({
      items,
      prefs: myPrefs,
      incomingFriends: attach(friends.filter(f => f.to === me && f.state === 'pending')),
      outgoingFriends: attach(friends.filter(f => f.from === me && f.state === 'pending')),
      incomingInvites: attach(invites.filter(i => i.to === me && i.state === 'pending').map(viewInvite)),
      outgoingInvites: attach(invites.filter(i => i.from === me && i.state === 'pending').map(viewInvite)),
      activeDates: attach(invites.filter(i => i.state === 'active').map(viewInvite)),
      completedDates: invites.filter(i => i.state === 'completed').map(inv => {
        const other = inv.from === me ? inv.to : inv.from
        return {
          ...viewInvite(inv),
          person: safePerson(nk, mine.muted, other),
          myChoice: inv.postChoices?.[me],
          outcome: resolvePostDate(inv.postChoices, me, other)
        }
      }),
      notifications: notifications.slice(0, 20),
      now
    })
  }

  // Date session actions (active or completed for post-date choices / scheduling)
  if (['enter', 'history', 'send', 'venue', 'activity', 'memoryPropose', 'memoryApprove', 'memoryWithdraw', 'confirmComplete', 'postChoice', 'schedule'].includes(action)) {
    if (!uid(req.dateId)) deny()
    const rec = get(nk, social, 'invite-' + req.dateId)
    const inv = rec?.value as DateInvite | undefined
    const allowCompleted = ['enter', 'history', 'memoryPropose', 'memoryApprove', 'memoryWithdraw', 'postChoice', 'schedule', 'confirmComplete'].includes(action)
    const allowedStates: DateInvite['state'][] = allowCompleted ? ['active', 'completed'] : ['active']
    if (!rec || !authorizeInvite(nk, inv, me, allowedStates)) deny()
    const date = inv!
    const other = date.from === me ? date.to : date.from
    const otherRow = getProfileRow(nk, other)
    if (!otherRow) deny()

    if (action === 'history') {
      return JSON.stringify({
        messages: date.messages || [],
        poses: date.poses || {},
        state: date.state,
        ...sessionPayload(nk, ctx, date, me, other)
      })
    }
    if (action === 'send') {
      if (otherRow!.muted.includes(me)) deny()
      const text = sanitizeMessageText(req.text)
      if (!text || !uid(req.clientMsgId)) deny()
      for (let attempt = 0; attempt < 5; attempt++) {
        const curRec = attempt === 0 ? rec : get(nk, social, 'invite-' + req.dateId)
        const curDate = curRec?.value as DateInvite | undefined
        if (!curRec || !authorizeInvite(nk, curDate, me, ['active'])) deny()
        const messages = curDate!.messages || []
        const dup = messages.find(m => m.clientMsgId === req.clientMsgId && m.from === me)
        if (dup) return JSON.stringify({ message: dup, duplicate: true })
        const seq = (curDate!.seq || messages.length) + 1
        const msg: ChatMessage = { id: nk.uuidv4(), clientMsgId: req.clientMsgId, seq, from: me, text, at: now }
        const capped = [...messages, msg].slice(-200)
        try {
          nk.storageWrite([put(social, curRec.key, { ...curDate!, messages: capped, seq, lastActivityAt: now, updatedAt: now }, curRec.version)])
          signalSafe(nk, curDate!.matchId, { type: 'chat', message: msg })
          pushNotice(nk, other, 'message', mine.profile.name, now)
          return JSON.stringify({ message: msg, duplicate: false })
        } catch { /* retry version conflict */ }
      }
      deny()
    }
    if (action === 'venue') {
      const venue: VenueKind = req.venue === 'beach' ? 'beach' : req.venue === 'cafe' ? 'cafe' : deny()
      const nextPoses = { ...date.poses }
      if (venue === 'beach') {
        nextPoses[date.from] = { x: -1.4, z: 2.2, yaw: 0, seat: null, gesture: 'None', reaction: 'None', gestureAt: 0, updatedAt: now }
        nextPoses[date.to] = { x: 1.4, z: 2.2, yaw: 0, seat: null, gesture: 'None', reaction: 'None', gestureAt: 0, updatedAt: now }
      } else {
        nextPoses[date.from] = defaultPose(date.sceneSeed, 0, now)
        nextPoses[date.to] = defaultPose(date.sceneSeed, 1, now)
      }
      // A simultaneous chat, pose or activity can advance the same row version.
      // Re-read and recheck active access on every retry, retaining the peer's edit.
      for (let attempt = 0; attempt < 5; attempt++) {
        const current = attempt === 0 ? rec : get(nk, social, rec.key)
        const latest = current?.value as DateInvite | undefined
        if (!current || !latest || !authorizeInvite(nk, latest, me, ['active'])) deny()
        const next: DateInvite = { ...latest, venue, poses: nextPoses, lastActivityAt: now, updatedAt: now }
        try {
          nk.storageWrite([put(social, current.key, next, current.version)])
        } catch (error) {
          if (attempt === 4) throw error
          continue
        }
        signalSafe(nk, next.matchId, { type: 'state', venue, poses: nextPoses, lastActivityAt: now })
        return JSON.stringify({ venue, poses: nextPoses })
      }
      deny()
    }
    if (action === 'activity') {
      if (!uid(req.clientActionId) || !req.cmd || typeof req.cmd !== 'object') deny()
      for (let attempt = 0; attempt < 5; attempt++) {
        const curRec = attempt === 0 ? rec : get(nk, social, 'invite-' + req.dateId)
        const curDate = curRec?.value as DateInvite | undefined
        if (!curRec || !authorizeInvite(nk, curDate, me, ['active', 'completed'])) deny()
        const current = readActivities(curDate!)
        const seq = (curDate!.seq || 0) + 1
        const applied = applyActivityCommand(current, me, req.clientActionId, req.cmd as ActivityCommand, seq)
        if (!applied) deny()
        if (applied.duplicate) return JSON.stringify({ activities: applied.state, duplicate: true })
        try {
          nk.storageWrite([put(social, curRec.key, { ...curDate!, activities: applied.state, seq, lastActivityAt: now, updatedAt: now }, curRec.version)])
          signalSafe(nk, curDate!.matchId, { type: 'activity', activities: applied.state, lastActivityAt: now })
          return JSON.stringify({ activities: applied.state, duplicate: false })
        } catch { /* retry version conflict */ }
      }
      deny()
    }
    if (action === 'memoryPropose' || action === 'memoryApprove') {
      const mKey = memoryKey(date.from, date.to)
      const existingRec = get(nk, social, mKey)
      const acts = readActivities(date)
      const hasInk = acts.napkin.cells.some(c => c > 0)
      if (action === 'memoryPropose') {
        if (!hasInk) deny()
        const mem: SharedMemory = {
          id: nk.uuidv4(),
          pairKey: pairKey(date.from, date.to),
          sourceDateId: date.id,
          sceneVersion: 1,
          drawing: acts.napkin.cells,
          approvals: [me],
          status: 'pending',
          updatedAt: now
        }
        nk.storageWrite([put(social, mKey, mem, existingRec?.version)])
        signalSafe(nk, date.matchId, { type: 'state', memoryChanged: true })
        return JSON.stringify({ memory: mem })
      }
      if (!existingRec) deny()
      const mem = existingRec.value as SharedMemory
      if (mem.status === 'withdrawn') deny()
      const approvals = mem.approvals.includes(me) ? mem.approvals : [...mem.approvals, me]
      const status = approvals.includes(date.from) && approvals.includes(date.to) ? 'approved' : 'pending'
      const updated: SharedMemory = { ...mem, approvals, status, updatedAt: now }
      nk.storageWrite([put(social, mKey, updated, existingRec.version)])
      signalSafe(nk, date.matchId, { type: 'state', memoryChanged: true })
      return JSON.stringify({ memory: updated })
    }
    if (action === 'memoryWithdraw') {
      const mKey = memoryKey(date.from, date.to)
      const existingRec = get(nk, social, mKey)
      if (existingRec) {
        const mem = existingRec.value as SharedMemory
        const updated: SharedMemory = { ...mem, status: 'withdrawn', approvals: [], updatedAt: now }
        nk.storageWrite([put(social, mKey, updated, existingRec.version)])
      }
      signalSafe(nk, date.matchId, { type: 'state', memoryChanged: true })
      return JSON.stringify({ withdrawn: true })
    }
    if (action === 'confirmComplete') {
      for (let attempt = 0; attempt < 5; attempt++) {
        const curRec = attempt === 0 ? rec : get(nk, social, 'invite-' + req.dateId)
        const curDate = curRec?.value as DateInvite | undefined
        if (!curRec || !authorizeInvite(nk, curDate, me, ['active', 'completed'])) deny()
        const completedBy = { ...(curDate!.completedBy || {}), [me]: curDate!.completedBy?.[me] || now }
        const bothDone = !!completedBy[curDate!.from] && !!completedBy[curDate!.to]
        const wasCompleted = curDate!.state === 'completed'
        const completedAt = bothDone ? (curDate!.completedAt || now) : undefined
        const nextState: DateInvite['state'] = bothDone ? 'completed' : curDate!.state
        try {
          nk.storageWrite([put(social, curRec.key, { ...curDate!, completedBy, completedAt, state: nextState, updatedAt: now }, curRec.version)])
          if (bothDone && !wasCompleted) {
            recordPilotEvent(nk, 'date_completed', completedAt!, {
              pairId: pairKey(curDate!.from, curDate!.to),
              dateId: curDate!.id,
              origin: curDate!.origin || 'stranger',
              userIds: [curDate!.from, curDate!.to]
            })
          }
          signalSafe(nk, curDate!.matchId, { type: 'state', completedBy, state: nextState })
          return JSON.stringify({ completedBy, state: nextState })
        } catch { /* retry version conflict */ }
      }
      deny()
    }
    if (action === 'postChoice') {
      const choice = req.choice as PostChoice
      if (!['again', 'friends', 'move_on'].includes(choice)) deny()
      for (let attempt = 0; attempt < 5; attempt++) {
        const curRec = attempt === 0 ? rec : get(nk, social, 'invite-' + req.dateId)
        const curDate = curRec?.value as DateInvite | undefined
        if (!curRec || !authorizeInvite(nk, curDate, me, ['active', 'completed'])) deny()
        const postChoices = { ...(curDate!.postChoices || {}), [me]: choice }
        try {
          nk.storageWrite([put(social, curRec.key, { ...curDate!, postChoices, updatedAt: now }, curRec.version)])
          const outcome = resolvePostDate(postChoices, me, other)
          if (outcome !== 'pending') signalSafe(nk, curDate!.matchId, { type: 'state', postChanged: true })
          return JSON.stringify({ myChoice: choice, outcome })
        } catch { /* retry version conflict */ }
      }
      deny()
    }
    if (action === 'schedule') {
      const outcome = resolvePostDate(date.postChoices, me, other)
      if (outcome !== 'meet_again' && outcome !== 'stay_friends') deny()
      if (otherRow!.muted.includes(me)) deny()
      const venue: VenueKind = req.venue === 'beach' ? 'beach' : 'cafe'
      const whenMs = Number(req.scheduledFor)
      if (!Number.isFinite(whenMs) || whenMs < now - 60000) deny()
      const id = nk.uuidv4()
      const poses: Record<string, Pose> = venue === 'beach'
        ? {
            [date.from]: { x: -1.4, z: 2.2, yaw: 0, seat: null, gesture: 'None', reaction: 'None', gestureAt: 0, updatedAt: now },
            [date.to]: { x: 1.4, z: 2.2, yaw: 0, seat: null, gesture: 'None', reaction: 'None', gestureAt: 0, updatedAt: now }
          }
        : {
            [date.from]: defaultPose(date.sceneSeed, 0, now),
            [date.to]: defaultPose(date.sceneSeed, 1, now)
          }
      // Persist the session record before creating the match so matchInit loads participants cleanly.
      const nextDate: DateInvite = {
        id, from: date.from, to: date.to,
        fromEntrance: date.fromEntrance, toEntrance: date.toEntrance,
        cafeId: date.cafeId, sceneSeed: date.sceneSeed, venue,
        meetingMode: outcome === 'stay_friends' ? 'Friendship' : (date.meetingMode || 'Virtual date'),
        realWorldAllowed: date.realWorldAllowed === true,
        origin: date.origin || 'stranger',
        scheduledFor: whenMs,
        previousDateId: date.id,
        state: 'active',
        createdAt: now, expiresAt: Math.max(now + dayMs, whenMs + dayMs), updatedAt: now,
        epoch: pairEpoch(nk, date.from, date.to),
        poses, messages: [], seq: 0, lastActivityAt: now, activities: emptyActivities()
      }
      nk.storageWrite([put(social, 'invite-' + id, nextDate)])
      pushNotice(nk, other, 'accepted', mine.profile.name, now)
      return JSON.stringify({ date: viewInvite(nextDate) })
    }

    const matchId = ensureMatch(nk, rec, date)
    const cafeInfo = getCafe(date.cafeId) || getCafe('bloom')!
    const scene = plaza(date.sceneSeed)
    const partner = visible(other, otherRow!.profile, otherRow!.profile.online && isOnline(nk, other))
    return JSON.stringify({
      date: { ...viewInvite(date), matchId },
      cafe: cafeInfo,
      scene,
      matchId,
      partner: { ...partner, avatar: otherRow!.designs?.avatar },
      messages: date.messages || [],
      poses: date.poses || {},
      myAvatar: mine.designs?.avatar,
      prefs: myPrefs,
      now,
      ...sessionPayload(nk, ctx, date, me, other)
    })
  }

  if (action === 'friendAccept' || action === 'friendDecline' || action === 'friendCancel') {
    if (!uid(req.id)) deny()
    const rec = get(nk, social, 'friend-' + req.id)
    if (!rec) deny()
    const fr = expireRow(rec) as FriendRequest
    if (fr.state !== 'pending' || !permitted(nk, fr.from, fr.to) || fr.epoch !== pairEpoch(nk, fr.from, fr.to)) deny()
    if ((action === 'friendAccept' || action === 'friendDecline') && fr.to !== me) deny()
    if (action === 'friendCancel' && fr.from !== me) deny()
    const nextState = action === 'friendAccept' ? 'accepted' : action === 'friendDecline' ? 'declined' : 'cancelled'
    nk.storageWrite([put(social, rec.key, { ...fr, state: nextState, updatedAt: now }, rec.version)])
    return JSON.stringify({ state: nextState })
  }

  if (action === 'accept' || action === 'decline' || action === 'cancel') {
    if (!uid(req.id)) deny()
    const rec = get(nk, social, 'invite-' + req.id)
    if (!rec) deny()
    const inv = expireRow(rec) as DateInvite
    if (inv.state !== 'pending' || !permitted(nk, inv.from, inv.to) || inv.epoch !== pairEpoch(nk, inv.from, inv.to)) deny()
    if ((action === 'accept' || action === 'decline') && inv.to !== me) deny()
    if (action === 'cancel' && inv.from !== me) deny()
    if (action === 'decline' || action === 'cancel') {
      const nextState = action === 'decline' ? 'declined' : 'cancelled'
      nk.storageWrite([put(social, rec.key, { ...inv, state: nextState, updatedAt: now }, rec.version)])
      return JSON.stringify({ state: nextState })
    }
    const chosenTo = typeof req.entrance === 'string' && getEntrance(req.entrance) ? req.entrance : myPrefs.entrance
    const chosen = pickNearestCafe(inv.fromEntrance, chosenTo)
    const poses: Record<string, Pose> = {
      [inv.from]: defaultPose(chosen.cafe.seed, 0, now),
      [inv.to]: defaultPose(chosen.cafe.seed, 1, now)
    }
    const matchId = nk.matchCreate('cafe_v3', { dateId: inv.id })
    const active: DateInvite = {
      ...inv,
      toEntrance: chosenTo,
      cafeId: chosen.cafe.id,
      sceneSeed: chosen.cafe.seed,
      matchId,
      venue: inv.venue || 'cafe',
      state: 'active',
      updatedAt: now,
      lastActivityAt: now,
      poses,
      messages: inv.messages || [],
      activities: inv.activities || emptyActivities()
    }
    try {
      nk.storageWrite([put(social, rec.key, active, rec.version)])
    } catch {
      signalSafe(nk, matchId, { type: 'revoke' })
      deny()
    }
    pushNotice(nk, inv.from, 'accepted', mine.profile.name, now)
    return JSON.stringify({ date: viewInvite(active), matchId })
  }

  const target = req.target
  if (!uid(target) || target === me) deny()
  const other = getProfileRow(nk, target)
  if (!other || !permitted(nk, me, target) || other.muted.includes(me)) deny()
  const epoch = pairEpoch(nk, me, target)

  if (action === 'like' || action === 'unlike') {
    const id = 'interest-' + me + '-' + target
    if (action === 'unlike') {
      nk.storageDelete([key(social, id)])
      return JSON.stringify({ mutual: false })
    }
    if (!other.profile.discover) deny()
    nk.storageWrite([put(social, id, { from: me, to: target, createdAt: now, epoch })])
    const reverse = get(nk, social, 'interest-' + target + '-' + me)?.value
    const mutual = !!reverse && (reverse.epoch || '') === epoch
    pushNotice(nk, target, mutual ? 'mutual' : 'interest', mine.profile.name, now)
    return JSON.stringify({ mutual })
  }

  if (action === 'friendRequest') {
    const existing = list(nk, social).find(x =>
      x.key.startsWith('friend-') &&
      ((x.value.from === me && x.value.to === target) || (x.value.from === target && x.value.to === me)) &&
      (x.value.state === 'pending' && Number(x.value.expiresAt) > now || x.value.state === 'accepted') &&
      (x.value.epoch || '') === epoch
    )
    if (existing) return JSON.stringify({ id: existing.value.id, duplicate: true })
    const id = nk.uuidv4()
    const request: FriendRequest = {
      id, from: me, to: target, state: 'pending',
      createdAt: now, expiresAt: now + dayMs, updatedAt: now, epoch
    }
    nk.storageWrite([put(social, 'friend-' + id, request)])
    pushNotice(nk, target, 'friend', mine.profile.name, now)
    return JSON.stringify({ id, duplicate: false })
  }

  if (action === 'invite') {
    const result = createPairInvite(nk, me, target, now, req.entrance, req.origin === 'invite' ? 'invite' : 'stranger')
    return JSON.stringify(result)
  }

  deny()
}

function broadcastPresence(dispatcher: nkruntime.MatchDispatcher, state: MatchState) {
  const online: string[] = []
  for (const sid of Object.keys(state.presences)) {
    const uidVal = state.presences[sid].userId
    if (online.indexOf(uidVal) === -1) online.push(uidVal)
  }
  dispatcher.broadcastMessage(cafeOpcodes.presence, JSON.stringify({ online, poses: state.poses }))
}
function closeMatch(dispatcher: nkruntime.MatchDispatcher, state: MatchState) {
  const targets = Object.keys(state.presences).map(sid => state.presences[sid].presence)
  dispatcher.broadcastMessage(cafeOpcodes.closed, JSON.stringify({ closed: true }))
  if (targets.length) dispatcher.matchKick(targets)
  return null
}

export const cafeMatch: nkruntime.MatchHandler<MatchState> = {
  matchInit(_ctx, _logger, nk, params) {
    const dateId = String(params.dateId || '')
    const rec = uid(dateId) ? get(nk, social, 'invite-' + dateId) : undefined
    const inv = rec?.value as DateInvite | undefined
    const state: MatchState = {
      dateId,
      from: inv?.from || '',
      to: inv?.to || '',
      epoch: inv?.epoch || '',
      seed: inv?.sceneSeed || 418,
      venue: inv?.venue || 'cafe',
      poses: inv?.poses || {},
      presences: {},
      dirty: false,
      ticks: 0,
      emptyTicks: 0
    }
    return { state, tickRate: 5, label: 'cafe_v3' }
  },
  matchJoinAttempt(ctx, _logger, nk, _dispatcher, _tick, state, presence) {
    const userId = presence.userId
    if (!uid(state.dateId) || (userId !== state.from && userId !== state.to)) {
      return { state, accept: false, rejectMessage: 'Access denied' }
    }
    const required = get(nk, auth, 'security-' + userId)?.value.epoch
    if (required && ctx.vars?.epoch !== required) {
      return { state, accept: false, rejectMessage: 'Session ended' }
    }
    const inv = get(nk, social, 'invite-' + state.dateId)?.value as DateInvite | undefined
    if (!authorizeInvite(nk, inv, userId, ['active', 'completed'])) {
      return { state, accept: false, rejectMessage: 'Access denied' }
    }
    state.venue = inv!.venue || 'cafe'
    return { state, accept: true }
  },
  matchJoin(_ctx, _logger, _nk, dispatcher, _tick, state, presences) {
    for (const p of presences) state.presences[p.sessionId] = { presence: p, userId: p.userId }
    state.emptyTicks = 0
    broadcastPresence(dispatcher, state)
    return { state }
  },
  matchLeave(ctx, _logger, nk, dispatcher, _tick, state, presences) {
    for (const p of presences) delete state.presences[p.sessionId]
    if (state.dirty) { persistPoses(nk, state, clock(ctx)); state.dirty = false }
    broadcastPresence(dispatcher, state)
    return { state }
  },
  matchLoop(ctx, _logger, nk, dispatcher, _tick, state, messages) {
    const now = clock(ctx)
    state.ticks++
    if (state.ticks % 5 === 1) {
      const inv = get(nk, social, 'invite-' + state.dateId)?.value as DateInvite | undefined
      if (!authorizeInvite(nk, inv, state.from, ['active', 'completed'])) return closeMatch(dispatcher, state)
      state.venue = inv!.venue || 'cafe'
      if (state.dirty) { persistPoses(nk, state, now); state.dirty = false }
    }
    for (const m of messages) {
      if (m.opCode !== cafeOpcodes.pose) continue
      const sender = m.sender.userId
      if (sender !== state.from && sender !== state.to) continue
      let parsed: unknown
      try { parsed = JSON.parse(nk.binaryToString(m.data)) } catch { continue }
      const other = sender === state.from ? state.to : state.from
      const otherSeat = state.poses[other]?.seat ?? null
      const pose = validatePose(state.seed, parsed, otherSeat, now, state.venue)
      if (!pose) continue
      const seatChanged = (state.poses[sender]?.seat ?? null) !== pose.seat
      const gestureChanged = state.poses[sender]?.gesture !== pose.gesture || state.poses[sender]?.reaction !== pose.reaction
      state.poses[sender] = pose
      state.dirty = true
      dispatcher.broadcastMessage(cafeOpcodes.pose, JSON.stringify({ userId: sender, pose }))
      if (seatChanged || gestureChanged) { persistPoses(nk, state, now); state.dirty = false }
    }
    if (!Object.keys(state.presences).length) {
      state.emptyTicks++
      if (state.emptyTicks > 30) {
        if (state.dirty) persistPoses(nk, state, now)
        return null
      }
    } else state.emptyTicks = 0
    return { state }
  },
  matchTerminate(ctx, _logger, nk, _dispatcher, _tick, state) {
    if (state.dirty) persistPoses(nk, state, clock(ctx))
    return { state }
  },
  matchSignal(_ctx, _logger, _nk, dispatcher, _tick, state, data) {
    let payload: { type?: string; message?: ChatMessage; activities?: ActivitiesState; venue?: VenueKind; poses?: Record<string, Pose>; lastActivityAt?: number; memoryChanged?: boolean; postChanged?: boolean; completedBy?: Record<string, number>; state?: string } | null = null
    try { payload = JSON.parse(data) } catch { return { state } }
    if (payload?.type === 'revoke') {
      closeMatch(dispatcher, state)
      return null
    }
    if (payload?.type === 'chat' && payload.message) {
      dispatcher.broadcastMessage(cafeOpcodes.chat, JSON.stringify({ message: payload.message }))
    } else if (payload?.type === 'activity' && payload.activities) {
      dispatcher.broadcastMessage(cafeOpcodes.activity, JSON.stringify({ activities: payload.activities, lastActivityAt: payload.lastActivityAt }))
    } else if (payload?.type === 'state') {
      if (payload.venue) state.venue = payload.venue
      if (payload.poses) state.poses = payload.poses
      dispatcher.broadcastMessage(cafeOpcodes.state, JSON.stringify(payload))
    }
    return { state }
  }
}
