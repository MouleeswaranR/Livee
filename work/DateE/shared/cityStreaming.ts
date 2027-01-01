import type { District } from './streets.ts'
import type { Point } from './scene.ts'

export type StreamTier = 'low' | 'full' | 'ultra'
export type ChunkLod = 0 | 1 | 2

export type StreamProfile = {
  chunkSize: number
  far: number
  drop: number
  budgetMs: number
  nearPx: number
  midPx: number
  hysteresis: number
  leadSeconds: number
  /** Offset subtracted from chunk center distance so chunk edges pull LOD 0 in slightly early. */
  edgeMargin: number
}

export const STREAM_PROFILES: Record<StreamTier, StreamProfile> = {
  low: {
    chunkSize: 40, far: 160, drop: 200, budgetMs: 3, nearPx: 20, midPx: 8,
    hysteresis: 0.85, leadSeconds: 2.5, edgeMargin: 28,
  },
  full: {
    chunkSize: 40, far: 260, drop: 300, budgetMs: 4, nearPx: 18, midPx: 7,
    hysteresis: 0.85, leadSeconds: 2.5, edgeMargin: 28,
  },
  ultra: {
    chunkSize: 40, far: 340, drop: 380, budgetMs: 5, nearPx: 16, midPx: 6,
    hysteresis: 0.85, leadSeconds: 2.5, edgeMargin: 28,
  },
}

export const LOD_COLORS = ['#4caf50', '#ffc107', '#e53935'] as const
export const LOD_LABELS = ['Near', 'Mid', 'Far'] as const

export type PlannedChunk = {
  key: string
  cx: number
  cz: number
  mx: number
  mz: number
  lod: ChunkLod
  distance: number
  seen: boolean
  coming: boolean
}

export type ChunkJob = PlannedChunk & {
  score: number
  isUpgrade: boolean
}

export type StreamState = {
  pos: Point
  vel: Point
  yaw: number
  viewportHeight: number
  fovDeg: number
  aspect: number
}

export type StreamPlan = {
  chunks: Map<string, PlannedChunk>
  queue: ChunkJob[]
  dropKeys: string[]
  counts: [number, number, number]
}

/** Screen pixels covered by a reference 1.2 m feature at the given distance. */
export function projectedPixels(
  distance: number,
  viewportHeight: number,
  fovDeg: number,
  featureMeters = 1.2,
): number {
  const halfFovRad = (fovDeg * Math.PI) / 360
  const denom = 2 * Math.tan(Math.max(0.05, halfFovRad))
  return (featureMeters * (Math.max(120, viewportHeight) / denom)) / Math.max(1, distance)
}

/**
 * Distance-only LOD selector with hysteresis to prevent popping at LOD borders.
 * Because facing yaw is NOT used here, chunks behind the player are already ready
 * for instant 180° turns.
 */
export function chooseLod(px: number, current: ChunkLod | undefined, profile: StreamProfile): ChunkLod {
  const keep0 = current === 0 ? profile.hysteresis : 1
  const keep1 = current !== undefined && current < 2 ? profile.hysteresis : 1
  if (px > profile.nearPx * keep0) return 0
  if (px > profile.midPx * keep1) return 1
  return 2
}

/** Normalize yaw into (-PI, PI] after an instant rear or back-diagonal snap. */
export function applyRearTurnYaw(currentYaw: number, deltaRad = Math.PI): number {
  let a = (currentYaw + deltaRad) % (Math.PI * 2)
  if (a > Math.PI) a -= Math.PI * 2
  if (a <= -Math.PI) a += Math.PI * 2
  return a
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`
}

/**
 * Omnidirectional 360° chunk planner modeled after view-prioritized streaming:
 * - Detail level (LOD 0/1/2) depends strictly on distance all around the player.
 * - View frustum and walking velocity determine ONLY build-queue priority.
 * - Chunks outside `profile.drop` are queued for disposal (hysteresis beyond `far`).
 */
export function planCityChunks(
  state: StreamState,
  loadedLods: ReadonlyMap<string, ChunkLod>,
  profile: StreamProfile,
): StreamPlan {
  const { pos, vel, yaw, viewportHeight, fovDeg, aspect } = state
  const size = profile.chunkSize
  const aheadX = pos.x + vel.x * profile.leadSeconds
  const aheadZ = pos.z + vel.z * profile.leadSeconds
  const fx = -Math.sin(yaw)
  const fz = -Math.cos(yaw)
  const halfView = Math.atan(Math.tan((fovDeg * Math.PI) / 360) * Math.max(0.5, aspect)) + 0.35
  const speed = Math.hypot(vel.x, vel.z)
  const radius = Math.ceil(profile.far / size)
  const px0 = Math.floor(pos.x / size)
  const pz0 = Math.floor(pos.z / size)

  const chunks = new Map<string, PlannedChunk>()
  const queue: ChunkJob[] = []
  const counts: [number, number, number] = [0, 0, 0]

  for (let cx = px0 - radius; cx <= px0 + radius; cx++) {
    for (let cz = pz0 - radius; cz <= pz0 + radius; cz++) {
      const key = chunkKey(cx, cz)
      const mx = (cx + 0.5) * size
      const mz = (cz + 0.5) * size
      const centre = Math.hypot(mx - pos.x, mz - pos.z)
      const leadDist = Math.hypot(mx - aheadX, mz - aheadZ)
      const d = Math.max(0, Math.min(centre, leadDist) - profile.edgeMargin)
      if (d > profile.far) continue

      const invC = centre > 1e-6 ? 1 / centre : 0
      const cosAng = Math.max(-1, Math.min(1, ((mx - pos.x) * fx + (mz - pos.z) * fz) * invC))
      const angle = Math.acos(cosAng)
      const seen = angle < halfView || d < 20
      const coming =
        speed > 0.05 &&
        ((mx - pos.x) * vel.x + (mz - pos.z) * vel.z) / (speed * (centre || 1)) > 0.7

      const oldLod = loadedLods.get(key)
      const lod = chooseLod(projectedPixels(d, viewportHeight, fovDeg), oldLod, profile)
      chunks.set(key, { key, cx, cz, mx, mz, lod, distance: d, seen, coming })
      counts[lod]++

      if (oldLod === lod) continue
      const isUpgrade = oldLod !== undefined
      const score = d + (seen ? 0 : coming ? 20 : 120) + (isUpgrade ? 30 : 0)
      queue.push({ key, cx, cz, mx, mz, lod, distance: d, seen, coming, score, isUpgrade })
    }
  }

  queue.sort((a, b) => a.score - b.score)

  const dropKeys: string[] = []
  for (const key of loadedLods.keys()) {
    const [sx, sz] = key.split(',')
    const cx = Number(sx)
    const cz = Number(sz)
    if (!Number.isFinite(cx) || !Number.isFinite(cz)) {
      dropKeys.push(key)
      continue
    }
    const dist = Math.hypot((cx + 0.5) * size - pos.x, (cz + 0.5) * size - pos.z)
    if (dist > profile.drop) dropKeys.push(key)
  }

  return { chunks, queue, dropKeys, counts }
}

/** Distance from a world point to the nearest point on a 112×112 m district square (±56 m). */
export function districtEdgeDistance(d: District, pos: Point, halfSpan = 56): number {
  const dx = Math.max(0, Math.abs(pos.x - d[1]) - halfSpan)
  const dz = Math.max(0, Math.abs(pos.z - d[2]) - halfSpan)
  return Math.hypot(dx, dz)
}

/**
 * Compute omnidirectional LODs for DateE's districts using true box-edge distance
 * so diagonal corners and street borders immediately promote adjacent districts
 * to LOD 0 (matching the 40 m chunk streaming radar) instead of leaving
 * windowless mini boxes or static blob trees a few meters across the road.
 */
export function planDistrictLods(
  all: readonly District[],
  current: District,
  pos: Point,
  viewportHeight: number,
  fovDeg: number,
  currentLods: ReadonlyMap<string, ChunkLod>,
  profile: StreamProfile,
): { lods: Map<string, ChunkLod>; staged: District[] } {
  const lods = new Map<string, ChunkLod>()
  const staged: District[] = []
  for (const d of all) {
    const edgeDist = districtEdgeDistance(d, pos)
    const lod: ChunkLod =
      d === current
        ? 0
        : chooseLod(projectedPixels(edgeDist + 10, viewportHeight, fovDeg), currentLods.get(d[0]), profile)
    lods.set(d[0], lod)
    if (d === current || lod < 2 || edgeDist < (profile.far <= 180 ? 22 : 34)) staged.push(d)
  }
  return { lods, staged }
}
