import { avatarOptions, clean, type Avatar } from './city.ts'

export const cityOpcodes = {
  state: 1,
  presence: 2,
  leave: 3,
  hidden: 4
} as const

export const CITY_SHARD_CAPACITY = 20
export const CITY_SEND_INTERVAL_MS = 120
export const CITY_HEARTBEAT_MS = 2000
export const CITY_NEARBY_RADIUS = 5.5
export const CITY_NEARBY_TOLERANCE = 3.0
export const CITY_BOUNDS = { minX: -166, maxX: 278, minZ: -166, maxZ: 166, minY: 0, maxY: 6 } as const

export type NearbyInviteState = 'none' | 'pending_out' | 'pending_in' | 'active'

export type NearbyPlayerDetails = {
  slot: string
  unavailable?: boolean
  discoverable?: boolean
  canInvite?: boolean
  name?: string
  online?: boolean
  avatar?: Avatar
  interests?: string
  gender?: string
  pronouns?: string
  occupation?: string
  attraction?: string
  modes?: string[]
  compatibility?: number | null
  inviteState?: NearbyInviteState
  inviteId?: string
  dateId?: string
  reason?: string
}

export function isNearbyPlayer(a: { x: number; z: number }, b: { x: number; z: number }, radius = CITY_NEARBY_RADIUS): boolean {
  return Math.hypot(a.x - b.x, a.z - b.z) <= radius
}

export type CityPose = {
  x: number
  y: number
  z: number
  yaw: number
  walking: boolean
  avatar: Avatar
}

export type CityPlayer = CityPose & { slot: string }

export function wrapYaw(yaw: number): number {
  let a = yaw % (Math.PI * 2)
  if (a > Math.PI) a -= Math.PI * 2
  if (a < -Math.PI) a += Math.PI * 2
  return a
}

export function sanitizeCityPose(input: unknown): CityPose | null {
  if (!input || typeof input !== 'object') return null
  const r = input as Record<string, unknown>
  const { x, y = 0, z, yaw, walking = false } = r
  if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number' || typeof yaw !== 'number') return null
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(yaw)) return null
  const cx = Math.max(CITY_BOUNDS.minX, Math.min(CITY_BOUNDS.maxX, x))
  const cy = Math.max(CITY_BOUNDS.minY, Math.min(CITY_BOUNDS.maxY, y))
  const cz = Math.max(CITY_BOUNDS.minZ, Math.min(CITY_BOUNDS.maxZ, z))
  return {
    x: Math.round(cx * 100) / 100,
    y: Math.round(cy * 100) / 100,
    z: Math.round(cz * 100) / 100,
    yaw: Math.max(-Math.PI, Math.min(Math.PI, Math.round(wrapYaw(yaw) * 1000) / 1000)),
    walking: Boolean(walking),
    avatar: clean(avatarOptions, r.avatar)
  }
}

export function canSeeCityPlayer(viewer: { userId: string; blocked: readonly string[] }, target: { userId: string; hidden: boolean; suspended: boolean; blocked: readonly string[] }): boolean {
  if (viewer.userId === target.userId) return false
  if (target.hidden || target.suspended) return false
  if (viewer.blocked.includes(target.userId) || target.blocked.includes(viewer.userId)) return false
  return true
}

export function avatarKey(a: Avatar): string {
  return Object.keys(avatarOptions).map(k => a[k as keyof Avatar]).join(',')
}

export type CityMultiplayerMode = 'join' | 'verify' | 'guest'

export function cityMultiplayerMode(signedIn: boolean, hasAuthHint: boolean): CityMultiplayerMode {
  if (signedIn) return 'join'
  if (hasAuthHint) return 'verify'
  return 'guest'
}
