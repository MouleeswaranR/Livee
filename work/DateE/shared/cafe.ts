import { cityId } from './city.ts'
import { plaza, walkable, type Point } from './scene.ts'
import type { Profile, Person } from './resident.ts'

export const dayMs = 86400000
export const cafeOpcodes = { pose: 1, chat: 2, presence: 3, closed: 4, activity: 5, state: 6 } as const

export type VirtualCafe = { id: string; city: string; name: string; x: number; z: number; seed: number }
export type VirtualEntrance = { id: string; city: string; name: string; x: number; z: number }
export type MeetingMode = 'Real-life dating' | 'Virtual date' | 'Friendship'
export type VenueKind = 'cafe' | 'beach'

export const cafes: readonly VirtualCafe[] = [
  { id: 'bloom', city: cityId, name: 'Bloom Café', x: 0, z: 0, seed: 418 },
  { id: 'harbor', city: cityId, name: 'Harbor Terrace Café', x: 120, z: 40, seed: 419 },
  { id: 'lantern', city: cityId, name: 'Lantern Courtyard Café', x: 60, z: -80, seed: 420 }
]

export const entrances: readonly VirtualEntrance[] = [
  { id: 'south.walk', city: cityId, name: 'South Promenade', x: 0, z: 10 },
  { id: 'east.quay', city: cityId, name: 'East Quay', x: 130, z: 30 },
  { id: 'north.gate', city: cityId, name: 'North Garden Gate', x: 60, z: -90 },
  { id: 'west.park', city: cityId, name: 'West Park Steps', x: -10, z: -10 },
  { id: 'central.hub', city: cityId, name: 'Central Hub (midway)', x: 60, z: 20 }
]

export const gestures = ['None', 'Wave', 'Heart', 'Cheers', 'Nod', 'Think'] as const
export const reactions = ['None', 'Smile', 'Coffee', 'Spark', 'Warm'] as const
export const reactionGlyphs: Record<string, string> = {
  Smile: '😊', Coffee: '☕', Spark: '✨', Warm: '💛'
}
export const starters: readonly string[] = [
  'What small moment made you smile this week?',
  'Tea, coffee, or something fizzy right now?',
  'If we hopped to another district at sunset, where first?',
  'What song, book, or film feels cozy to you?',
  'What are you curious about learning lately?',
  'Morning energy or late-evening calm?'
]

export function getCafe(id: string) {
  return cafes.find(c => c.id === id)
}
export function getEntrance(id: string) {
  return entrances.find(e => e.id === id)
}
function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}
// Select café by smallest combined route distance; break equal sums by shorter longest trip, then stable café ID.
export function chooseCafeByDistances(options: { cafe: VirtualCafe; distanceA: number; distanceB: number }[]) {
  const eps = 1e-9
  let best = {
    ...options[0],
    totalDistance: options[0].distanceA + options[0].distanceB,
    maxDistance: Math.max(options[0].distanceA, options[0].distanceB)
  }
  for (const opt of options.slice(1)) {
    const totalDistance = opt.distanceA + opt.distanceB
    const maxDistance = Math.max(opt.distanceA, opt.distanceB)
    const lowerSum = totalDistance < best.totalDistance - eps
    const equalSum = Math.abs(totalDistance - best.totalDistance) <= eps
    const lowerMax = maxDistance < best.maxDistance - eps
    const equalMax = Math.abs(maxDistance - best.maxDistance) <= eps
    if (lowerSum || (equalSum && lowerMax) || (equalSum && equalMax && opt.cafe.id < best.cafe.id)) {
      best = { ...opt, totalDistance, maxDistance }
    }
  }
  return best
}
export function pickNearestCafe(entranceAId: string, entranceBId: string) {
  const a = getEntrance(entranceAId) || entrances[0]
  const b = getEntrance(entranceBId) || entrances[0]
  return chooseCafeByDistances(cafes.map(cafe => ({
    cafe, distanceA: dist(a, cafe), distanceB: dist(b, cafe)
  })))
}

const stopWords = new Set(['and', 'the', 'for', 'with', 'into', 'like', 'love', 'very', 'some', 'from', 'that', 'this'])
export function tokens(value: string | undefined) {
  if (!value) return []
  const seen = new Set<string>()
  for (const raw of value.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length >= 2 && !stopWords.has(raw)) seen.add(raw)
  }
  return [...seen]
}
function jaccard(a: string[], b: string[]) {
  if (!a.length || !b.length) return null
  const setB = new Set(b)
  const shared = a.filter(t => setB.has(t))
  const union = new Set([...a, ...b])
  return { ratio: shared.length / union.size, shared }
}
function overlapSmaller(a: string[], b: string[]) {
  if (!a.length || !b.length) return null
  const setB = new Set(b)
  const shared = a.filter(t => setB.has(t))
  return { ratio: shared.length / Math.min(a.length, b.length), shared }
}
const inclusiveAny = new Set(['any', 'anyone', 'all', 'everyone', 'open', 'everybody'])
function attractionCompatible(viewer: Profile, candidate: Profile, sharedModes: string[]) {
  const romance = sharedModes.some(m => m !== 'Social living')
  if (!romance) return true
  const check = (pref: string, gender: string) => {
    const want = tokens(pref)
    if (!want.length || want.some(t => inclusiveAny.has(t))) return true
    const has = tokens(gender)
    if (!has.length) return true
    return want.some(t => has.includes(t))
  }
  return check(viewer.attraction, candidate.gender) && check(candidate.attraction, viewer.gender)
}

export function resolveMeetingMode(aModes: string[], bModes: string[]): { mode: MeetingMode; realWorldAllowed: boolean } | null {
  const shared = aModes.filter(m => bModes.includes(m))
  if (!shared.length) return null
  const bothReal = shared.includes('Real-life dating')
  const bothVirtual = shared.includes('Virtual relationships')
  // Mira & Jules rule: if either is virtual-only (or both opted into virtual), label the meeting "Virtual date".
  if (bothVirtual && !(bothReal && aModes.length === 1 && bModes.length === 1)) {
    return { mode: 'Virtual date', realWorldAllowed: bothReal }
  }
  if (bothReal) return { mode: 'Real-life dating', realWorldAllowed: true }
  return { mode: 'Friendship', realWorldAllowed: false }
}

export type CandidateInput = {
  id: string; adult: boolean; suspended: boolean; blocked: boolean; profile: Profile
}
export type MatchScore = {
  score: number | null; reasons: string[]; meetingMode: MeetingMode; realWorldAllowed: boolean
  suggestedActivity?: string
}

// Experimental PLAN.md weights: Interests 30, Intentions 20, Personality 15, Lifestyle 15, Language 10, Availability 10.
// Missing answers are omitted; returns score=null when zero comparable answers exist.
export function scoreMatch(viewer: CandidateInput, candidate: CandidateInput): MatchScore | null {
  if (viewer.id === candidate.id) return null
  if (!viewer.adult || !candidate.adult) return null
  if (viewer.suspended || candidate.suspended || viewer.blocked || candidate.blocked) return null
  if (!candidate.profile.discover) return null
  const sharedModes = viewer.profile.modes.filter(m => candidate.profile.modes.includes(m))
  const meeting = resolveMeetingMode(viewer.profile.modes, candidate.profile.modes)
  if (!sharedModes.length || !meeting) return null
  const romance = sharedModes.some(m => m !== 'Social living')
  if (romance && Math.max(viewer.profile.min, candidate.profile.min) > Math.min(viewer.profile.max, candidate.profile.max)) return null
  if (!attractionCompatible(viewer.profile, candidate.profile, sharedModes)) return null

  const vp = viewer.profile, cp = candidate.profile
  let weighted = 0
  let totalWeight = 0
  const addFactor = (weight: number, ratio: number | null) => {
    if (ratio === null) return
    weighted += weight * ratio
    totalWeight += weight
  }

  const vInterests = [...new Set([...tokens(vp.interests), ...tokens(vp.hobbies)])]
  const cInterests = [...new Set([...tokens(cp.interests), ...tokens(cp.hobbies)])]
  const intJac = jaccard(vInterests, cInterests)
  addFactor(30, intJac ? intJac.ratio : null)

  // Intentions factor (weight 20): 1 if both rank an agreed mode first, 0.5 if one does, 0 if neither.
  const vTop = vp.topMode && vp.modes.includes(vp.topMode) ? vp.topMode : vp.modes[0]
  const cTop = cp.topMode && cp.modes.includes(cp.topMode) ? cp.topMode : cp.modes[0]
  if (vTop || cTop) {
    const vMatch = sharedModes.includes(vTop)
    const cMatch = sharedModes.includes(cTop)
    addFactor(20, vMatch && cMatch ? 1 : vMatch || cMatch ? 0.5 : 0)
  }

  const persJac = jaccard(tokens(vp.personality), tokens(cp.personality))
  addFactor(15, persJac ? persJac.ratio : null)

  const lifeJac = jaccard(tokens(vp.lifestyle), tokens(cp.lifestyle))
  addFactor(15, lifeJac ? lifeJac.ratio : null)

  const vLang = tokens(vp.language), cLang = tokens(cp.language)
  addFactor(10, vLang.length && cLang.length ? (overlapSmaller(vLang, cLang)!.shared.length ? 1 : 0) : null)

  const avail = overlapSmaller(tokens(vp.availability), tokens(cp.availability))
  addFactor(10, avail ? avail.ratio : null)

  const score = totalWeight > 0 ? Math.round((weighted / totalWeight) * 1000) / 1000 : null

  // Dual-consent explanations: never name a shared interest unless BOTH allow showing interests.
  const reasons: string[] = []
  if (vp.showInterests && cp.showInterests && intJac?.shared.length) {
    reasons.push(`You both like ${intJac.shared.slice(0, 3).join(', ')}`)
  }
  if (vp.showModes && cp.showModes) {
    reasons.push(`Mutual mode: ${meeting.mode}`)
  }
  if (!reasons.length) {
    reasons.push(score === null ? 'Discover by shared activity' : 'Mutual connection compatibility')
  }

  const sharedActivities = overlapSmaller(tokens(vp.activities), tokens(cp.activities))?.shared || []
  const suggestedActivity = sharedActivities.length
    ? `Try ${sharedActivities[0]} together`
    : vp.showOccupation && cp.showOccupation && overlapSmaller(tokens(vp.occupation), tokens(cp.occupation))?.shared.length
      ? 'Compare favorite projects'
      : 'Sketch a constellation on the napkin'

  return { score, reasons, meetingMode: meeting.mode, realWorldAllowed: meeting.realWorldAllowed, suggestedActivity }
}

export type Pose = {
  x: number; z: number; yaw: number; seat: number | null
  gesture: string; reaction: string; gestureAt: number; updatedAt: number
}
export type ChatMessage = {
  id: string; clientMsgId: string; seq?: number; from: string; text: string; at: number
}
export type FriendRequest = {
  id: string; from: string; to: string
  state: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'
  createdAt: number; expiresAt: number; updatedAt: number; epoch: string
}
export type DateInvite = {
  id: string; from: string; to: string
  fromEntrance: string; toEntrance: string
  cafeId: string; sceneSeed: number; matchId?: string
  venue?: VenueKind
  meetingMode?: MeetingMode
  realWorldAllowed?: boolean
  origin?: 'invite' | 'stranger'
  scheduledFor?: number
  state: 'pending' | 'active' | 'declined' | 'cancelled' | 'expired' | 'ended' | 'completed'
  createdAt: number; expiresAt: number; updatedAt: number; epoch: string
  poses: Record<string, Pose>; messages: ChatMessage[]
  seq?: number
  lastActivityAt?: number
  completedBy?: Record<string, number>
  completedAt?: number
  endedEarly?: boolean
  postChoices?: Record<string, 'again' | 'friends' | 'move_on'>
  previousDateId?: string
  activities?: Record<string, unknown>
}
export type CafePrefs = { entrance: string; quiet: boolean; discreet: boolean }
export type NotificationItem = {
  id: string; kind: 'interest' | 'mutual' | 'friend' | 'invite' | 'accepted' | 'message'
  at: number; text: string; quiet: boolean
}
export type Recommendation = Person & {
  score: number | null; reasons: string[]; meetingMode: MeetingMode; realWorldAllowed: boolean
  suggestedActivity?: string
  interested: boolean; mutual: boolean
  friendState: 'none' | 'incoming' | 'outgoing' | 'friends'
  friendRequestId?: string; inviteId?: string; activeDateId?: string
}
export type DateInviteView = {
  id: string; from: string; to: string
  cafeId: string; cafeName: string; sceneSeed: number; matchId?: string
  venue: VenueKind; meetingMode: MeetingMode; realWorldAllowed: boolean
  scheduledFor?: number; state: DateInvite['state']
  createdAt: number; expiresAt: number; updatedAt: number; completedAt?: number
}
export type SocialSummary = {
  items: Recommendation[]
  prefs: CafePrefs
  incomingFriends: (FriendRequest & { person?: Person })[]
  outgoingFriends: (FriendRequest & { person?: Person })[]
  incomingInvites: (DateInviteView & { person?: Person })[]
  outgoingInvites: (DateInviteView & { person?: Person })[]
  activeDates: (DateInviteView & { person?: Person })[]
  completedDates: (DateInviteView & { person?: Person; myChoice?: string; outcome?: string })[]
  notifications: NotificationItem[]
  now: number
}

export function defaultPose(seed: number, slot: 0 | 1, now: number): Pose {
  const scene = plaza(seed)
  const x = scene.entrance.x + (slot === 0 ? -0.9 : 0.9)
  const z = -5.0
  return { x, z, yaw: 0, seat: null, gesture: 'None', reaction: 'None', gestureAt: 0, updatedAt: now }
}

export function validatePose(
  seed: number,
  input: unknown,
  otherSeat: number | null,
  now: number,
  venue: VenueKind = 'cafe'
): Pose | null {
  if (!input || typeof input !== 'object') return null
  const src = input as Partial<Pose>
  if (venue === 'beach') {
    const x = src.x, z = src.z
    const yaw = typeof src.yaw === 'number' && Number.isFinite(src.yaw) ? src.yaw : 0
    if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return null
    if (x < -10 || x > 10 || z < -7 || z > 7) return null
    const gesture = typeof src.gesture === 'string' && (gestures as readonly string[]).includes(src.gesture) ? src.gesture : 'None'
    const reaction = typeof src.reaction === 'string' && (reactions as readonly string[]).includes(src.reaction) ? src.reaction : 'None'
    const gestureAt = typeof src.gestureAt === 'number' && Number.isFinite(src.gestureAt) ? src.gestureAt : now
    return { x, z, yaw, seat: null, gesture, reaction, gestureAt, updatedAt: now }
  }
  const scene = plaza(seed)
  const seat = src.seat === null || src.seat === undefined ? null : src.seat
  if (seat !== null && seat !== 0 && seat !== 1) return null
  if (seat !== null && otherSeat === seat) return null
  let x = src.x, z = src.z, yaw = typeof src.yaw === 'number' && Number.isFinite(src.yaw) ? src.yaw : 0
  if (seat !== null) {
    const anchor = scene.seats[seat]
    x = anchor.x
    z = anchor.z
    yaw = anchor.yaw
  } else {
    if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return null
    if (!walkable(scene, { x, z })) return null
  }
  const gesture = typeof src.gesture === 'string' && (gestures as readonly string[]).includes(src.gesture)
    ? src.gesture : 'None'
  const reaction = typeof src.reaction === 'string' && (reactions as readonly string[]).includes(src.reaction)
    ? src.reaction : 'None'
  const gestureAt = typeof src.gestureAt === 'number' && Number.isFinite(src.gestureAt) ? src.gestureAt : now
  return { x, z, yaw, seat, gesture, reaction, gestureAt, updatedAt: now }
}

export function sanitizeMessageText(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const trimmed = input.trim()
  if (!trimmed || trimmed.length > 500) return null
  return trimmed
}

export function notificationText(kind: NotificationItem['kind'], name: string, discreet: boolean) {
  if (discreet) {
    switch (kind) {
      case 'message': return 'New DateE activity'
      case 'invite': return 'New DateE invitation'
      case 'accepted': return 'DateE update ready'
      case 'friend': return 'New DateE request'
      case 'mutual': return 'New DateE match'
      default: return 'New DateE activity'
    }
  }
  switch (kind) {
    case 'message': return `New private note from ${name}`
    case 'invite': return `${name} invited you to meet at a café`
    case 'accepted': return `${name} accepted your café invitation`
    case 'friend': return `${name} sent you a friend request`
    case 'mutual': return `You and ${name} share mutual interest`
    default: return `${name} expressed interest`
  }
}
