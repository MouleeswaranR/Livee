import type { WorldVolume } from './worldCollision.ts'

export const premiumPlaceIds = ['santorini_terrace', 'aurora_igloos', 'kyoto_pavilion'] as const
export type PremiumPlaceId = (typeof premiumPlaceIds)[number]

export type PremiumPlaceSkuId = 'place_santorini' | 'place_aurora' | 'place_kyoto' | 'places_bundle'
export type PlacePartySize = 2 | 4

export type PlaceRoomDoc = {
  id: string
  placeId: PremiumPlaceId
  hostId: string
  matchId: string
  partySize: PlacePartySize
  inviteCode: string
  invitedIds: string[]
  memberIds: string[]
  closed: boolean
  createdAt: number
}

export type PlacePassDoc = {
  id: string
  userId: string
  skuId: PremiumPlaceSkuId
  placeIds: PremiumPlaceId[]
  orderId: string
  status: 'active' | 'expired' | 'refunded'
  startedAt: number
  expiresAt: number
}

export type PlacePalette = {
  skyTop: string
  skyMid: string
  skyHorizon: string
  fogColor: string
  fogNear: number
  fogFar: number
  sunColor: string
  sunIntensity: number
  sunPos: readonly [number, number, number]
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  ambient: number
  accentGlow: string
  theme: 'sunset_aegean' | 'arctic_aurora' | 'kyoto_dusk'
}

export type PremiumPlaceSpec = {
  id: PremiumPlaceId
  name: string
  shortName: string
  region: string
  inspiration: string
  skuId: Exclude<PremiumPlaceSkuId, 'places_bundle'>
  priceInr: number
  summary: string
  highlights: readonly string[]
  modelFull: string
  modelLow: string
  mapPoint: { x: number; z: number }
  spawn: { x: number; z: number; yaw: number }
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  volumes: readonly WorldVolume[]
  palette: PlacePalette
  capacity: number
}

const wall = (id: string, x: number, z: number, w: number, d: number, maxY = 4, minY = 0, blockCamera = true): WorldVolume => ({
  id, x, z, w, d, minY, maxY, kind: 'wall', blockPlayer: true, blockCamera
})
const water = (id: string, x: number, z: number, w: number, d: number): WorldVolume => ({
  id, x, z, w, d, minY: -1, maxY: 0.9, kind: 'water', blockPlayer: true, blockCamera: false
})
const prop = (id: string, x: number, z: number, w: number, d: number, maxY = 2.4): WorldVolume => ({
  id, x, z, w, d, minY: 0, maxY, kind: 'prop', blockPlayer: true, blockCamera: false
})

export const PREMIUM_PLACES: readonly PremiumPlaceSpec[] = [
  {
    id: 'santorini_terrace',
    name: 'Santorini Cliffside Terrace',
    shortName: 'Santorini',
    region: 'Oia, Cyclades, Greece',
    inspiration: 'Tiered whitewashed cliff dwellings, cobalt-blue domed church & Aegean caldera sunset',
    skuId: 'place_santorini',
    priceInr: 99,
    summary: 'Private golden-hour clifftop promenade for 2 or a double date of 4 overlooking a shimmering caldera infinity pool.',
    highlights: ['Walk-in chapel & sunset café arch', 'Caldera infinity reflecting pool', 'Scalloped awning pergola lounge', 'Private for 2 or 4 (double date)'],
    modelFull: '/models/destinations/santorini_terrace_full.glb',
    modelLow: '/models/destinations/santorini_terrace_low.glb',
    mapPoint: { x: -206, z: -84 },
    spawn: { x: 0, z: 11.4, yaw: 0 },
    bounds: { minX: -14.2, maxX: 14.2, minZ: -11.4, maxZ: 14.2 },
    volumes: [
      // Perimeter cliff parapets
      wall('san_north', 0, -11.2, 28, 0.7, 1.3, 0, false),
      wall('san_south', 0, 14.0, 28, 0.7, 1.3, 0, false),
      wall('san_west', -13.9, 1.4, 0.7, 26, 1.3, 0, false),
      wall('san_east', 13.9, 1.4, 0.7, 26, 1.3, 0, false),
      // West cobalt-blue domed chapel — walk-in open east doorway (center z=-3.8 open 1.9m!)
      wall('san_ch_n', -9.5, -6.75, 6.2, 0.5, 4.4),
      wall('san_ch_s', -9.5, -0.85, 6.2, 0.5, 4.4),
      wall('san_ch_w', -12.35, -3.8, 0.5, 6.2, 4.4),
      wall('san_ch_en', -6.65, -5.75, 0.5, 2.2, 4.4),
      wall('san_ch_es', -6.65, -1.85, 0.5, 2.2, 4.4),
      prop('san_ch_altar', -11.4, -3.8, 0.9, 1.8, 1.2),
      // West lower Cycladic villa
      wall('san_villa_w', -10.5, 6.8, 5.8, 6.0, 5.2),
      // East tiered cave villa — walk-in sunset café bar arch (center z=4.2 open 2.1m!)
      wall('san_ve_n', 10.2, 0.85, 6.2, 0.5, 4.8),
      wall('san_ve_s', 10.2, 7.55, 6.2, 0.5, 4.8),
      wall('san_ve_e', 13.05, 4.2, 0.5, 7.2, 4.8),
      wall('san_ve_wn', 7.35, 1.95, 0.5, 2.3, 4.8),
      wall('san_ve_ws', 7.35, 6.45, 0.5, 2.3, 4.8),
      prop('san_ve_bar', 11.6, 4.2, 0.95, 3.8, 1.08),
      // East pergola stone corner posts
      prop('san_perg_p1', 6.5, -2.2, 0.65, 0.65, 3.2),
      prop('san_perg_p2', 11.5, -2.2, 0.65, 0.65, 3.2),
      prop('san_perg_p3', 6.5, -6.8, 0.65, 0.65, 3.2),
      prop('san_perg_p4', 11.5, -6.8, 0.65, 0.65, 3.2),
      // Cafe marble tables inside pergola
      prop('san_tbl_1', 9.0, -3.5, 1.15, 1.15, 0.85),
      prop('san_tbl_2', 9.0, -5.7, 1.15, 1.15, 0.85),
      // Caldera infinity reflecting pool (walk around on 3 sides)
      water('san_pool', 0, -8.2, 8.8, 4.0)
    ],
    palette: {
      skyTop: '#2f5ca8',
      skyMid: '#e88b70',
      skyHorizon: '#ffd69a',
      fogColor: '#f7c59c',
      fogNear: 38,
      fogFar: 135,
      sunColor: '#ffe0a8',
      sunIntensity: 2.35,
      sunPos: [-28, 17, -42],
      hemiSky: '#a8cdf7',
      hemiGround: '#d89b72',
      hemiIntensity: 1.05,
      ambient: 0.42,
      accentGlow: '#ffb35c',
      theme: 'sunset_aegean'
    },
    capacity: 4
  },
  {
    id: 'aurora_igloos',
    name: 'Lapland Aurora Glass Igloos',
    shortName: 'Lapland',
    region: 'Kakslauttanen, Finnish Lapland',
    inspiration: 'Geodesic thermal glass igloos, silver-grey Kelo pine lodge & dancing Arctic Aurora Borealis',
    skuId: 'place_aurora',
    priceInr: 149,
    summary: 'Private polar-night snow village for 2 or a double date of 4 with walk-in hearth lodge, glowing glass domes, and live northern lights.',
    highlights: ['Walk-in Kelo hearth & cocoa lodge', '4 clear geodesic glass igloos', 'Animated Aurora Borealis sky', 'Private for 2 or 4 (double date)'],
    modelFull: '/models/destinations/aurora_igloos_full.glb',
    modelLow: '/models/destinations/aurora_igloos_low.glb',
    mapPoint: { x: 56, z: -214 },
    spawn: { x: 0, z: 11.4, yaw: 0 },
    bounds: { minX: -16.5, maxX: 16.5, minZ: -14.5, maxZ: 14.2 },
    volumes: [
      // Perimeter soft snow boundary
      wall('aur_north', 0, -14.6, 34, 0.8, 2.0, 0, false),
      wall('aur_south', 0, 14.3, 34, 0.8, 2.0, 0, false),
      wall('aur_west', -16.6, 0, 0.8, 30, 2.0, 0, false),
      wall('aur_east', 16.6, 0, 0.8, 30, 2.0, 0, false),
      // Kelo-pine reception lodge — walk-in open front doorway (x in [-1.1, 1.1] open!)
      wall('aur_lg_n', 0, -13.75, 10.6, 0.5, 4.2),
      wall('aur_lg_w', -5.05, -11.6, 0.5, 4.6, 4.2),
      wall('aur_lg_e', 5.05, -11.6, 0.5, 4.6, 4.2),
      wall('aur_lg_fl', -3.05, -9.45, 4.1, 0.5, 3.8),
      wall('aur_lg_fr', 3.05, -9.45, 4.1, 0.5, 3.8),
      prop('aur_lg_hearth', 0, -13.1, 1.9, 0.9, 2.2),
      prop('aur_lg_bar', -3.4, -11.5, 1.8, 0.8, 1.05),
      // 4 Geodesic glass igloos (warm glow inside)
      prop('aur_igloo_nw', -7.8, -5.8, 5.4, 5.4, 3.3),
      prop('aur_igloo_ne', 7.8, -5.8, 5.4, 5.4, 3.3),
      prop('aur_igloo_w', -11.0, 4.2, 5.0, 5.0, 3.1),
      prop('aur_igloo_e', 11.0, 4.2, 5.0, 5.0, 3.1),
      // Central stone firepit ring (players walk all around it)
      prop('aur_firepit', 0, -1.5, 2.1, 2.1, 0.75)
    ],
    palette: {
      skyTop: '#050b1f',
      skyMid: '#0d2240',
      skyHorizon: '#16354d',
      fogColor: '#0e2438',
      fogNear: 26,
      fogFar: 92,
      sunColor: '#86ffd2',
      sunIntensity: 0.95,
      sunPos: [14, 26, -34],
      hemiSky: '#5de8c5',
      hemiGround: '#243a5e',
      hemiIntensity: 0.85,
      ambient: 0.42,
      accentGlow: '#ffb454',
      theme: 'arctic_aurora'
    },
    capacity: 4
  },
  {
    id: 'kyoto_pavilion',
    name: 'Kyoto Sakura Tea Pavilion',
    shortName: 'Kyoto',
    region: 'Arashiyama, Kyoto, Japan',
    inspiration: 'Vermilion arched drum bridge, Hinoki cypress tea pavilion, koi pond & bamboo sakura garden',
    skuId: 'place_kyoto',
    priceInr: 99,
    summary: 'Private spring-dusk Japanese tea garden for 2 or a double date of 4 with an arched vermilion bridge, koi pond, and furnished tea pavilion.',
    highlights: ['Vermilion arched taiko-bashi bridge', 'Furnished walk-in chashitsu pavilion', 'Animated koi pond & tsukubai basin', 'Private for 2 or 4 (double date)'],
    modelFull: '/models/destinations/kyoto_pavilion_full.glb',
    modelLow: '/models/destinations/kyoto_pavilion_low.glb',
    mapPoint: { x: 318, z: -12 },
    spawn: { x: 0, z: 12.2, yaw: 0 },
    bounds: { minX: -16.5, maxX: 16.5, minZ: -13.6, maxZ: 14.4 },
    volumes: [
      // Garden walls & borders
      wall('kyo_north', 0, -13.8, 34, 0.8, 2.8, 0, false),
      wall('kyo_south', 0, 14.5, 34, 0.8, 2.0, 0, false),
      wall('kyo_west', -16.6, 0, 0.8, 30, 2.0, 0, false),
      wall('kyo_east', 16.6, 0, 0.8, 30, 2.0, 0, false),
      // South Torii gate pillars (center 5.0 m wide open)
      prop('kyo_torii_l', -2.85, 9.8, 0.72, 0.72, 5.2),
      prop('kyo_torii_r', 2.85, 9.8, 0.72, 0.72, 5.2),
      // Tranquil koi pond split around the arched bridge (bridge x in [-1.9, 1.9] stays completely walkable!)
      water('kyo_pond_w', -7.8, 1.8, 11.4, 7.8),
      water('kyo_pond_e', 7.8, 1.8, 11.4, 7.8),
      // Arched bridge side railings
      { id: 'kyo_rail_w', x: -1.9, z: 1.9, w: 0.28, d: 7.8, minY: 0, maxY: 2.6, kind: 'rail', blockPlayer: true, blockCamera: false },
      { id: 'kyo_rail_e', x: 1.9, z: 1.9, w: 0.28, d: 7.8, minY: 0, maxY: 2.6, kind: 'rail', blockPlayer: true, blockCamera: false },
      // Hinoki tea pavilion back wall & outer posts (open front facade lets players walk right inside!)
      wall('kyo_pav_back', 0, -11.4, 11.2, 0.55, 4.4),
      prop('kyo_pav_pl', -5.4, -5.8, 0.55, 0.55, 4.2),
      prop('kyo_pav_pr', 5.4, -5.8, 0.55, 0.55, 4.2),
      prop('kyo_pav_wl', -5.4, -8.6, 0.45, 5.2, 4.2),
      prop('kyo_pav_wr', 5.4, -8.6, 0.45, 5.2, 4.2),
      // Low central tea table inside pavilion
      prop('kyo_tea_table', 0, -8.6, 1.9, 1.2, 0.6)
    ],
    palette: {
      skyTop: '#242750',
      skyMid: '#764878',
      skyHorizon: '#f2a29d',
      fogColor: '#b97e8e',
      fogNear: 32,
      fogFar: 108,
      sunColor: '#ffcca8',
      sunIntensity: 1.6,
      sunPos: [-22, 16, -28],
      hemiSky: '#f5b8d0',
      hemiGround: '#3e533e',
      hemiIntensity: 0.95,
      ambient: 0.45,
      accentGlow: '#ffbc6b',
      theme: 'kyoto_dusk'
    },
    capacity: 4
  }
]

export function getPremiumPlace(id: unknown): PremiumPlaceSpec | undefined {
  if (typeof id !== 'string') return undefined
  return PREMIUM_PLACES.find(p => p.id === id)
}

export function isPremiumPlaceId(id: unknown): id is PremiumPlaceId {
  return typeof id === 'string' && (premiumPlaceIds as readonly string[]).includes(id)
}

/** Check whether a user may enter a private 2- or 4-player destination room. */
export function canJoinPrivateRoom(
  room: PlaceRoomDoc,
  userId: string,
  hasValidInviteCode: boolean,
  hostHasPass: boolean,
  blockedBetween: (a: string, b: string) => boolean
): { ok: true } | { ok: false; reason: string } {
  if (!room || room.closed) return { ok: false, reason: 'This private room is closed.' }
  if (!hostHasPass) return { ok: false, reason: 'Host destination pass is no longer active.' }
  if (userId === room.hostId) return { ok: true }
  const alreadyMember = room.memberIds.includes(userId)
  const invited = room.invitedIds.includes(userId) || hasValidInviteCode
  if (!alreadyMember && !invited) return { ok: false, reason: 'Private invitation required for this room.' }
  if (blockedBetween(room.hostId, userId)) return { ok: false, reason: 'Access unavailable.' }
  for (const existing of room.memberIds) {
    if (existing !== userId && blockedBetween(existing, userId)) {
      return { ok: false, reason: 'Access unavailable.' }
    }
  }
  if (!alreadyMember && room.memberIds.length >= room.partySize) {
    return { ok: false, reason: `This private room is full (${room.partySize}/${room.partySize}).` }
  }
  return { ok: true }
}

/** Exact floor elevation matching the Blender geometry for stairs, boardwalk, and arched bridge. */
export function placeElevationAt(placeId: PremiumPlaceId, x: number, z: number): number {
  if (placeId === 'santorini_terrace') {
    if (z <= 0.5) return 0.6
    if (z >= 3.0) return 0
    return ((3.0 - z) / 2.5) * 0.6
  }
  if (placeId === 'aurora_igloos') {
    if ((Math.abs(x) <= 2.0 && z >= -10.0 && z <= 13.5) || (Math.abs(z) <= 1.6 && Math.abs(x) <= 12.0)) {
      return 0.16
    }
    return 0
  }
  // kyoto_pavilion: arched taiko-bashi bridge + elevated Hinoki veranda + front steps
  if (Math.abs(x) <= 1.9 && z >= -2.0 && z <= 5.8) {
    const t = (z - (-2.0)) / 7.8 // 0 at north (-2.0), 1 at south (5.8)
    return 1.45 * Math.sin(Math.PI * t)
  }
  if (Math.abs(x) <= 6.2 && z >= -11.8 && z <= -4.4) return 0.55
  if (Math.abs(x) <= 2.2 && z > -4.4 && z <= -2.8) {
    return ((-2.8 - z) / 1.6) * 0.55
  }
  return 0
}

/** Resolve walking movement inside a destination using exact AABB volumes & bounds. */
export function moveInPremiumPlace(
  place: PremiumPlaceSpec,
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius = 0.34
): { x: number; z: number } {
  const blocked = (nx: number, nz: number) => {
    if (nx < place.bounds.minX + radius || nx > place.bounds.maxX - radius) return true
    if (nz < place.bounds.minZ + radius || nz > place.bounds.maxZ - radius) return true
    for (const v of place.volumes) {
      if (!v.blockPlayer) continue
      const hx = v.w / 2 + radius
      const hz = v.d / 2 + radius
      if (Math.abs(nx - v.x) < hx && Math.abs(nz - v.z) < hz) return true
    }
    return false
  }
  let rx = x
  let rz = z
  const tx = x + dx
  const tz = z + dz
  if (!blocked(tx, tz)) return { x: tx, z: tz }
  if (!blocked(tx, z)) rx = tx
  if (!blocked(rx, tz)) rz = tz
  return { x: rx, z: rz }
}

/** Check whether any pass/subscription grants shared access to the given destination. */
export function hasPremiumPlaceAccess(
  placeId: PremiumPlaceId,
  passes: readonly PlacePassDoc[],
  subs: readonly { skuId: string; status: string; expiresAt: number }[],
  now: number
): boolean {
  if (subs.some(s => s.skuId === 'city_pass' && s.status === 'active' && s.expiresAt > now)) {
    return true
  }
  return passes.some(p => p.status === 'active' && p.expiresAt > now && p.placeIds.includes(placeId))
}

export function hydratePlacePasses(passes: PlacePassDoc[], now: number): { passes: PlacePassDoc[]; changed: boolean } {
  let changed = false
  const next = passes.map(p => {
    if (p.status === 'active' && p.expiresAt <= now) {
      changed = true
      return { ...p, status: 'expired' as const }
    }
    return p
  })
  return { passes: next, changed }
}

export function unlockedPlaceIds(
  passes: readonly PlacePassDoc[],
  subs: readonly { skuId: string; status: string; expiresAt: number }[],
  now: number
): PremiumPlaceId[] {
  return premiumPlaceIds.filter(id => hasPremiumPlaceAccess(id, passes, subs, now))
}

export function skuGrantsPlaces(skuId: string): PremiumPlaceId[] {
  if (skuId === 'place_santorini') return ['santorini_terrace']
  if (skuId === 'place_aurora') return ['aurora_igloos']
  if (skuId === 'place_kyoto') return ['kyoto_pavilion']
  if (skuId === 'places_bundle') return [...premiumPlaceIds]
  return []
}

/** Strictly allow Razorpay Test keys only — refuse any live key (`rzp_live_`). */
export function isValidRazorpayTestKey(keyId: unknown): boolean {
  if (typeof keyId !== 'string') return false
  const trimmed = keyId.trim()
  if (!trimmed || trimmed.startsWith('rzp_live_')) return false
  return /^rzp_test_[A-Za-z0-9]{6,}$/.test(trimmed)
}

export function razorpayOrderPayload(priceInr: number, receipt: string): {
  amount: number
  currency: 'INR'
  receipt: string
} {
  const safeInr = Math.max(1, Math.round(priceInr))
  return {
    amount: safeInr * 100,
    currency: 'INR',
    receipt: receipt.slice(0, 40)
  }
}

export function razorpaySignatureMessage(orderId: string, paymentId: string): string {
  return `${orderId.trim()}|${paymentId.trim()}`
}
