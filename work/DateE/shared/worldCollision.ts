import { props, streetTrees } from './scenery.ts'
import type { Point } from './scene.ts'
import {
  BUILDING_MANIFESTS, buildDistrictSurfaces, buildDistrictWaterHazards,
  type BuildingManifest, type DistrictTuple, type SurfaceRegion, type WaterHazard,
} from './worldManifest.ts'

export type VolumeKind = 'wall' | 'prop' | 'rail' | 'awning' | 'glass' | 'water' | 'tree'

export type WorldVolume = {
  id: string
  x: number
  z: number
  w: number
  d: number
  yaw?: number
  minY: number
  maxY: number
  kind: VolumeKind
  blockPlayer: boolean
  blockCamera: boolean
  /** Extra player elbow/backpack inset on walls; findWorldOverlaps checks the real physical wall face. */
  geomInset?: number
  /** When true, only blocks players whose feet are at or above minY (e.g., elevated stair handrails). */
  feetAboveMinY?: boolean
  enterFromSouth?: { minX: number; maxX: number; zThreshold: number }
}

export type WorldVoid = {
  id: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  minY: number
  maxY: number
  enterFromNorth?: { zThreshold: number; minX: number; maxX: number }
}

export type WorldInterior = {
  id: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  minY: number
  maxY: number
  ceilingY: number
}

export type BuildingElevation = {
  id: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  groundY: number
  upperY: number
  upperSwitchY: number
  stair?: NonNullable<BuildingManifest['stair']>
}

export type BlockTuple = readonly [number, number, number, number, number?]

export const WORLD_BOUNDS = { minX: -166, maxX: 278, minZ: -166, maxZ: 166 } as const
export const DEFAULT_PLAYER_RADIUS = 0.28
export const DEFAULT_WALL_CLEAR = 0.38
const AVATAR_HEIGHT = 1.85

export type StaticWorld = {
  volumes: WorldVolume[]
  voids: WorldVoid[]
  interiors: WorldInterior[]
  buildings: BuildingElevation[]
  surfaces: SurfaceRegion[]
  waterHazards: WaterHazard[]
  trees: { x: number; z: number; districtIndex: number }[]
  cells: Map<number, WorldVolume[]>
  districts: readonly DistrictTuple[]
  districtBlocks: Record<string, readonly BlockTuple[]>
}

const cellKey = (x: number, z: number) => Math.floor(x / 4) * 1024 + Math.floor(z / 4)

function insertCell(cells: Map<number, WorldVolume[]>, v: WorldVolume) {
  const r = Math.hypot(v.w, v.d) / 2 + 1.4
  for (let cx = Math.floor((v.x - r) / 4); cx <= Math.floor((v.x + r) / 4); cx++) {
    for (let cz = Math.floor((v.z - r) / 4); cz <= Math.floor((v.z + r) / 4); cz++) {
      const k = cx * 1024 + cz
      let bucket = cells.get(k)
      if (!bucket) { bucket = []; cells.set(k, bucket) }
      bucket.push(v)
    }
  }
}

function registerBuilding(
  b: BuildingManifest,
  push: (v: WorldVolume) => void,
  voids: WorldVoid[],
  interiors: WorldInterior[],
  buildings: BuildingElevation[],
) {
  const minX = b.origin.x - b.dimensions.width / 2
  const maxX = b.origin.x + b.dimensions.width / 2
  const frontZ = b.origin.z
  const backZ = b.origin.z - b.dimensions.depth
  const cx = (minX + maxX) / 2
  const cz = (frontZ + backZ) / 2
  const gY = b.dimensions.groundY
  const uY = b.dimensions.upperY
  const ceilY = b.dimensions.upperCeilY
  const wallT = 0.24
  const wallClearExtra = Math.max(0, b.player.wallClear - b.player.radius)

  // Exterior perimeter walls + doorway gap + upper front wall
  push({ id: `${b.id}.wall.west`, x: b.innerWalls.westX - wallT / 2 + wallClearExtra, z: cz, w: wallT, d: b.dimensions.depth + 0.4, minY: 0, maxY: ceilY + 0.5, kind: 'wall', blockPlayer: true, blockCamera: true, geomInset: wallClearExtra })
  push({ id: `${b.id}.wall.east`, x: b.innerWalls.eastX + wallT / 2 - wallClearExtra, z: cz, w: wallT, d: b.dimensions.depth + 0.4, minY: 0, maxY: ceilY + 0.5, kind: 'wall', blockPlayer: true, blockCamera: true, geomInset: wallClearExtra })
  push({ id: `${b.id}.wall.north`, x: cx, z: b.innerWalls.northZ - wallT / 2 + wallClearExtra, w: b.dimensions.width + 0.4, d: wallT, minY: 0, maxY: ceilY + 0.5, kind: 'wall', blockPlayer: true, blockCamera: true, geomInset: wallClearExtra })
  const frontWestW = b.doorway.minX - (minX - 0.35)
  const frontEastW = (maxX + 0.35) - b.doorway.maxX
  push({ id: `${b.id}.front.west`, x: (minX - 0.35) + frontWestW / 2, z: frontZ, w: frontWestW, d: 0.42, minY: 0, maxY: ceilY + 0.5, kind: 'wall', blockPlayer: true, blockCamera: true })
  push({ id: `${b.id}.front.east`, x: b.doorway.maxX + frontEastW / 2, z: frontZ, w: frontEastW, d: 0.42, minY: 0, maxY: ceilY + 0.5, kind: 'wall', blockPlayer: true, blockCamera: true })
  push({ id: `${b.id}.front.upper`, x: cx, z: b.innerWalls.southZ + wallT / 2 - wallClearExtra, w: b.dimensions.width + 0.4, d: wallT, minY: 2.8, maxY: ceilY + 0.5, kind: 'wall', blockPlayer: true, blockCamera: true, geomInset: wallClearExtra })

  // Facade overhangs & window boxes (purely from manifest!)
  if (b.facade?.awning) {
    const aw = b.facade.awning
    push({ id: `${b.id}.awning`, x: cx, z: aw.z, w: aw.w, d: aw.d, minY: aw.minY, maxY: aw.maxY, kind: 'awning', blockPlayer: false, blockCamera: true })
  }
  b.facade?.windowBoxes?.forEach((wb, i) => {
    push({ id: `${b.id}.winbox.${i}`, x: wb.x, z: wb.z, w: wb.w, d: wb.d, minY: 0, maxY: wb.maxY, kind: 'wall', blockPlayer: true, blockCamera: true })
  })
  b.exteriorProps?.forEach(ep => {
    push({ id: `${b.id}.ext.${ep.id}`, x: ep.x, z: ep.z, w: ep.w, d: ep.d, minY: 0, maxY: 1.5, kind: 'prop', blockPlayer: true, blockCamera: false })
  })

  // Interior setups, counters, and fixtures on both floors
  const setupSize = (seats: number) => ({ w: 1.48, d: seats === 4 ? 1.48 : 1.10 })
  for (const s of b.groundSetups ?? []) {
    const sz = setupSize(s.seats)
    push({ id: `${b.id}.g.${s.id}`, x: s.x, z: s.z, w: sz.w, d: sz.d, minY: 0, maxY: gY + 1.2, kind: 'prop', blockPlayer: true, blockCamera: false })
  }
  if (b.bar) {
    push({ id: `${b.id}.bar`, x: b.bar.x, z: b.bar.z, w: b.bar.w, d: b.bar.d, minY: 0, maxY: gY + 1.8, kind: 'prop', blockPlayer: true, blockCamera: true })
  }
  for (const fx of b.groundFixtures ?? []) {
    push({ id: `${b.id}.gfx.${fx.id}`, x: fx.x, z: fx.z, w: fx.w, d: fx.d, minY: 0, maxY: gY + 1.2, kind: 'prop', blockPlayer: true, blockCamera: false })
  }

  // Staircase solid underside, west handrail, and upper stairwell void gate
  if (b.stair) {
    const st = b.stair
    const stairW = st.maxX - st.minX
    const stairLowD = (st.startZ - 0.22) - st.lowUnderMinZ
    push({
      id: `${b.id}.stair.underside`,
      x: (st.minX + st.maxX) / 2,
      z: (st.startZ - 0.22 + st.lowUnderMinZ) / 2,
      w: stairW, d: stairLowD,
      minY: 0, maxY: gY + 0.18, kind: 'rail',
      blockPlayer: true, blockCamera: false,
      enterFromSouth: { minX: st.minX + 0.12, maxX: b.innerWalls.eastX - b.player.wallClear, zThreshold: st.startZ - 0.22 },
    })
    push({
      id: `${b.id}.stair.railW`,
      x: st.minX - 0.10, z: (st.startZ + st.endZ) / 2,
      w: 0.24, d: st.startZ - st.endZ,
      minY: gY + 0.18, maxY: uY + 0.9, kind: 'rail',
      blockPlayer: true, blockCamera: false, feetAboveMinY: true,
    })
    voids.push({
      id: `${b.id}.upper.stairwell`,
      minX: st.railX - b.player.wallClear,
      maxX: maxX + 0.2,
      minZ: st.endZ - 0.08,
      maxZ: st.startZ + b.player.wallClear,
      minY: 2.0, maxY: ceilY,
      enterFromNorth: { zThreshold: st.endZ, minX: st.minX + 0.30, maxX: b.innerWalls.eastX - b.player.wallClear },
    })
  }

  for (const s of b.upperSetups ?? []) {
    const sz = setupSize(s.seats)
    push({ id: `${b.id}.u.${s.id}`, x: s.x, z: s.z, w: sz.w, d: sz.d, minY: 2.0, maxY: uY + 1.2, kind: 'prop', blockPlayer: true, blockCamera: false })
  }
  for (const fx of b.upperFixtures ?? []) {
    push({ id: `${b.id}.ufx.${fx.id}`, x: fx.x, z: fx.z, w: fx.w, d: fx.d, minY: 2.0, maxY: uY + 2.3, kind: 'prop', blockPlayer: true, blockCamera: false })
  }

  interiors.push(
    { id: `${b.id}.ground`, minX, maxX, minZ: backZ, maxZ: frontZ, minY: -0.5, maxY: 2.4, ceilingY: gY + b.dimensions.ceilingH - 0.05 },
    { id: `${b.id}.upper`, minX, maxX, minZ: backZ, maxZ: frontZ, minY: 2.4, maxY: ceilY + 0.5, ceilingY: ceilY },
  )
  buildings.push({
    id: b.id, minX, maxX, minZ: backZ, maxZ: frontZ,
    groundY: gY, upperY: uY, upperSwitchY: 2.4, stair: b.stair,
  })
}

export type OverlapReport = { a: string; b: string; overlapX: number; overlapZ: number }

/** Global geometry overlap & wall-clearance validator for ALL registered buildings, stairs, walls, and props.
 * Checks stairs stay strictly clear of inner walls, props stay clear of walls (accounting for player wall-clear offset),
 * and no two solid volumes overlap on overlapping Y bands (respecting feetAboveMinY for elevated stair handrails).
 */
export function findWorldOverlaps(world: StaticWorld, opts: { buildingsOnly?: boolean; minOverlap?: number } = {}): OverlapReport[] {
  const minOverlap = opts.minOverlap ?? 0.02
  const hits: OverlapReport[] = []

  // 1. Every building's manifest staircase must stay strictly clear of its inner walls (>= 0.04 m gap).
  for (const m of BUILDING_MANIFESTS) {
    if (!m.stair) continue
    if (m.stair.maxX > m.innerWalls.eastX - 0.04) {
      hits.push({ a: `${m.id}.stair`, b: `${m.id}.innerWalls.east`, overlapX: m.stair.maxX - (m.innerWalls.eastX - 0.04), overlapZ: m.stair.startZ - m.stair.endZ })
    }
    if (m.stair.minX < m.innerWalls.westX + 0.04) {
      hits.push({ a: `${m.id}.stair`, b: `${m.id}.innerWalls.west`, overlapX: (m.innerWalls.westX + 0.04) - m.stair.minX, overlapZ: m.stair.startZ - m.stair.endZ })
    }
  }

  // 2. Pairwise AABB overlap check (excluding awnings, wall-to-wall joints, and elevated feetAboveMinY rails over lower props).
  const buildingIds = new Set(world.buildings.map(b => b.id + '.'))
  const isBuildingVol = (id: string) => [...buildingIds].some(p => id.startsWith(p))
  const vols = world.volumes.filter(v => v.kind !== 'awning' && (!opts.buildingsOnly || isBuildingVol(v.id)))

  for (let i = 0; i < vols.length; i++) {
    const a = vols[i]
    for (let j = i + 1; j < vols.length; j++) {
      const b = vols[j]
      if (a.kind === 'wall' && b.kind === 'wall') continue
      if (a.feetAboveMinY && b.maxY <= a.minY + 1.2) continue
      if (b.feetAboveMinY && a.maxY <= b.minY + 1.2) continue
      if ((a.yaw ?? 0) !== 0 || (b.yaw ?? 0) !== 0) continue
      if (a.maxY <= b.minY + 0.01 || b.maxY <= a.minY + 0.01) continue
      const inset = (a.geomInset ?? 0) + (b.geomInset ?? 0)
      const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) - (a.d > a.w || b.d > b.w ? inset : 0)
      const oz = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2) - (a.w > a.d || b.w > b.d ? inset : 0)
      if (ox > minOverlap && oz > minOverlap) {
        hits.push({ a: a.id, b: b.id, overlapX: Number(ox.toFixed(3)), overlapZ: Number(oz.toFixed(3)) })
      }
    }
  }
  return hits
}

/** Build the single world-wide collision, void, ceiling, elevation, water, and tree database from pure data. */
export function buildStaticWorld(
  districts: readonly DistrictTuple[],
  districtBlocks: Record<string, readonly BlockTuple[]>,
): StaticWorld {
  const volumes: WorldVolume[] = []
  const voids: WorldVoid[] = []
  const interiors: WorldInterior[] = []
  const buildings: BuildingElevation[] = []
  const cells = new Map<number, WorldVolume[]>()
  const push = (v: WorldVolume) => { volumes.push(v); insertCell(cells, v) }

  for (const [i, d] of districts.entries()) {
    const [id, cx, cz] = d
    for (const [j, b] of (props[i] ?? []).entries()) {
      const [lx, lz, w, dep, yaw = 0] = b
      push({
        id: `${id}.prop.${j}`,
        x: lx + cx, z: lz + cz, w, d: dep, yaw,
        minY: 0, maxY: 3.4, kind: 'prop',
        blockPlayer: true, blockCamera: false,
      })
    }
    for (const [j, b] of (districtBlocks[id] ?? []).entries()) {
      const [lx, lz, w, dep, yaw = 0] = b
      push({
        id: `${id}.block.${j}`,
        x: lx + cx, z: lz + cz, w, d: dep, yaw,
        minY: 0, maxY: 16, kind: 'wall',
        blockPlayer: true, blockCamera: true,
      })
    }
  }

  for (const manifest of BUILDING_MANIFESTS) {
    registerBuilding(manifest, push, voids, interiors, buildings)
  }

  const surfaces = buildDistrictSurfaces(districts)
  const waterHazards = buildDistrictWaterHazards(districts)
  const trees = streetTrees.map(t => {
    const d = districts[t.district]
    return { x: d[1] + t.x, z: d[2] + t.z, districtIndex: t.district }
  })

  return { volumes, voids, interiors, buildings, surfaces, waterHazards, trees, cells, districts, districtBlocks }
}

function evalSurfaceRegion(s: SurfaceRegion, x: number, z: number): number | null {
  switch (s.kind) {
    case 'ramp':
      return Math.abs(x - s.cx) <= s.halfW && z >= s.zStart && z <= s.zEnd
        ? s.startY + (s.endY - s.startY) * (z - s.zStart) / (s.zEnd - s.zStart)
        : null
    case 'rect':
      return Math.abs(x - s.cx) < s.halfW && Math.abs(z - s.cz) < s.halfD ? s.y : null
    case 'circle':
      return Math.hypot(x - s.cx, z - s.cz) < s.radius ? s.y : null
    case 'steppedCircle': {
      const r = Math.hypot(x - s.cx, z - s.cz)
      return r <= s.radius ? s.baseY + s.stepH * Math.min(s.maxSteps, Math.floor((s.radius - r) / s.stepWidth)) : null
    }
    case 'cone': {
      const r = Math.hypot(x - s.cx, z - s.cz)
      return r < s.radius ? Math.max(0, Math.min(s.maxY, (s.radius - r) * s.slope)) : null
    }
    case 'bridgeX':
      return Math.abs(x - s.cx) < s.halfLen && Math.abs(z - s.cz) < s.halfW
        ? Math.min(1, (s.halfLen - Math.abs(x - s.cx)) / s.rampSpan)
        : null
  }
}

/** Check whether world point (x, z) lies inside any registered building footprint. */
export function findBuildingAt(world: StaticWorld, x: number, z: number): BuildingElevation | null {
  for (const b of world.buildings) {
    if (x > b.minX && x < b.maxX && z < b.maxZ && z > b.minZ) return b
  }
  return null
}

/** Single universal floor elevation solver for the entire world (ramps, buildings, multi-floor stairs, bridges, terraces). */
export function resolveSurfaceY(world: StaticWorld, x: number, z: number, currentY = 0): number {
  for (const s of world.surfaces) {
    if (s.kind !== 'ramp') continue
    const y = evalSurfaceRegion(s, x, z)
    if (y !== null) return y
  }
  const b = findBuildingAt(world, x, z)
  if (b) {
    if (b.stair) {
      const st = b.stair
      const onStair = x >= st.minX - 0.08 && x <= st.maxX + 0.08 && z <= st.startZ + 0.08 && z >= st.endZ - 0.08
      if (onStair) {
        const span = st.startZ - st.endZ
        const t = Math.max(0, Math.min(1, (st.startZ - z) / span))
        const rampY = t <= 0 ? b.groundY : t >= 1 ? b.upperY
          : b.groundY + (Math.min(st.steps, Math.floor(t * st.steps) + 1) / st.steps) * (b.upperY - b.groundY)
        if (currentY >= 2.0) return rampY
        if (currentY >= b.groundY + 0.18 && Math.abs(rampY - currentY) <= 1.0) return rampY
        if (Math.abs(rampY - currentY) <= 0.72 && z >= st.startZ - 0.85) return rampY
      }
    }
    return currentY >= b.upperSwitchY ? b.upperY : b.groundY
  }
  let best = 0
  for (const s of world.surfaces) {
    if (s.kind === 'ramp') continue
    const y = evalSurfaceRegion(s, x, z)
    if (y !== null && y > best) best = y
  }
  return best
}

function hitsWaterHazard(world: StaticWorld, x: number, z: number, margin: number): boolean {
  for (const h of world.waterHazards) {
    if (h.exemptRect && x > h.exemptRect.minX && x < h.exemptRect.maxX && z >= h.exemptRect.minZ && z <= h.exemptRect.maxZ) {
      continue
    }
    const inHazard = h.kind === 'circle'
      ? Math.hypot(x - h.cx, z - h.cz) < h.radius + margin
      : x > h.minX - margin && x < h.maxX + margin && z > h.minZ - margin && z < h.maxZ + margin
    if (inHazard && resolveSurfaceY(world, x, z, 0) <= 0) return true
  }
  return false
}

function hitsOBB(x: number, z: number, vx: number, vz: number, w: number, d: number, yaw: number, margin: number): boolean {
  const dx = x - vx, dz = z - vz
  if (!yaw) return Math.abs(dx) < w / 2 + margin && Math.abs(dz) < d / 2 + margin
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return Math.abs(dx * c - dz * s) < w / 2 + margin && Math.abs(dx * s + dz * c) < d / 2 + margin
}

export type MoveOptions = {
  y?: number
  radius?: number
  margin?: number
  extraBlocks?: readonly BlockTuple[]
  cameraMode?: boolean
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number }
  /** When true (default for live movement), smoothly depenetrate from any overlapped wall/prop. Pass false for strict spot validation. */
  allowEscape?: boolean
}

function pointBlocked(
  world: StaticWorld,
  tx: number,
  tz: number,
  y: number,
  pad: number,
  margin: number,
  bnds: { minX: number; maxX: number; minZ: number; maxZ: number },
  cameraMode: boolean,
  extraBlocks?: readonly BlockTuple[],
  step?: { prevZ: number; fromX: number; fromZ: number; dz: number },
): boolean {
  const yTop = y + AVATAR_HEIGHT
  if (tx < bnds.minX - 1e-9 || tx > bnds.maxX + 1e-9 || tz < bnds.minZ - 1e-9 || tz > bnds.maxZ + 1e-9) return true
  const bucket = world.cells.get(cellKey(tx, tz))
  if (bucket) {
    for (const v of bucket) {
      if (cameraMode ? !v.blockCamera : !v.blockPlayer) continue
      if (v.feetAboveMinY ? y < v.minY || y >= v.maxY : y >= v.maxY || yTop <= v.minY) continue
      if (!hitsOBB(tx, tz, v.x, v.z, v.w, v.d, v.yaw ?? 0, pad)) continue
      if (step && v.enterFromSouth && step.dz < 0 && step.prevZ >= v.enterFromSouth.zThreshold && step.fromX >= v.enterFromSouth.minX && step.fromX <= v.enterFromSouth.maxX) {
        continue
      }
      return true
    }
  }
  if (!cameraMode) {
    for (const v of world.voids) {
      if (y < v.minY || y >= v.maxY) continue
      if (tx > v.minX && tx < v.maxX && tz > v.minZ && tz < v.maxZ) {
        // A supported tread is walkable even when the upper-floor void overlaps it.
        // Keep the directional entry gate for movement from outside the stairwell.
        if (!step && v.enterFromNorth) {
          const stair = findBuildingAt(world, tx, tz)?.stair
          if (stair && tx >= stair.minX && tx <= stair.maxX && tz >= stair.endZ && tz <= stair.startZ) continue
        }
        if (step) {
          const alreadyInside = step.fromX > v.minX && step.fromX < v.maxX && step.fromZ > v.minZ && step.fromZ < v.maxZ
          if (alreadyInside) continue
          if (v.enterFromNorth && step.fromZ <= v.enterFromNorth.zThreshold && tx >= v.enterFromNorth.minX && tx <= v.enterFromNorth.maxX) {
            continue
          }
        }
        return true
      }
    }
    if (hitsWaterHazard(world, tx, tz, margin)) return true
  }
  if (extraBlocks) {
    for (const b of extraBlocks) {
      if (hitsOBB(tx, tz, b[0], b[1], b[2], b[3], b[4] ?? 0, pad)) return true
    }
  }
  return false
}

const ESCAPE_RADII = [0.008, 0.02, 0.05, 0.09, 0.14, 0.20, 0.28, 0.38, 0.50, 0.65, 0.85, 1.1, 1.4, 1.8, 2.6, 3.6] as const

function depenetratePoint(
  world: StaticWorld,
  px: number,
  pz: number,
  y: number,
  pad: number,
  margin: number,
  bnds: { minX: number; maxX: number; minZ: number; maxZ: number },
  extraBlocks: readonly BlockTuple[] | undefined,
  preferDx: number,
  preferDz: number,
): Point {
  const baseAngle = preferDx !== 0 || preferDz !== 0 ? Math.atan2(preferDz, preferDx) : 0
  const cushion = 0.004
  const building = findBuildingAt(world, px, pz)
  for (const r of ESCAPE_RADII) {
    for (let i = 0; i < 16; i++) {
      const a = baseAngle + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8)
      const cx = px + Math.cos(a) * r
      const cz = pz + Math.sin(a) * r
      // A shorter escape through a perimeter wall must not win over a free interior spot.
      if (building && (cx < building.minX + pad || cx > building.maxX - pad ||
          cz < building.minZ + pad || cz > building.maxZ - pad)) continue
      if (!pointBlocked(world, cx, cz, y, pad + cushion, margin + cushion, bnds, false, extraBlocks)) {
        return { x: cx, z: cz }
      }
    }
  }
  return { x: px, z: pz }
}

/** Strict non-escaping clearance test (used for spawn/recovery spot validation). */
export function isWorldClear(world: StaticWorld, x: number, z: number, opts: MoveOptions = {}): boolean {
  const y = opts.y ?? 0
  const radius = opts.radius ?? DEFAULT_PLAYER_RADIUS
  const margin = opts.margin ?? 0
  return !pointBlocked(world, x, z, y, radius + margin, margin, opts.bounds ?? WORLD_BOUNDS, opts.cameraMode ?? false, opts.extraBlocks)
}

/** Single unified movement collision resolver for the ENTIRE world. */
export function resolveWorldMove(
  world: StaticWorld,
  prevX: number,
  prevZ: number,
  dx: number,
  dz: number,
  opts: MoveOptions = {},
): { x: number; z: number } {
  const rawY = opts.y ?? 0
  const cameraMode = opts.cameraMode ?? false
  const surfY = cameraMode ? rawY : resolveSurfaceY(world, prevX, prevZ, rawY)
  const y = !cameraMode && surfY > rawY ? surfY : rawY
  const radius = opts.radius ?? DEFAULT_PLAYER_RADIUS
  const margin = opts.margin ?? 0
  const pad = radius + margin
  const bnds = opts.bounds ?? WORLD_BOUNDS
  const allowEscape = opts.allowEscape ?? true

  const isBlocked = (fromX: number, fromZ: number, tx: number, tz: number): boolean =>
    pointBlocked(world, tx, tz, y, pad, margin, bnds, cameraMode, opts.extraBlocks, { prevZ, fromX, fromZ, dz })

  let x = prevX, z = prevZ
  let escaped = false
  if (allowEscape && !cameraMode && pointBlocked(world, x, z, y, pad, margin, bnds, false, opts.extraBlocks)) {
    const freed = depenetratePoint(world, x, z, y, pad, margin, bnds, opts.extraBlocks, dx, dz)
    x = freed.x
    z = freed.z
    escaped = x !== prevX || z !== prevZ
  }

  let hit = false
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.12))
  const sx = dx / steps, sz = dz / steps
  const slideAxis = (ax: number, az: number) => {
    let lo = 0, hi = 1
    for (let k = 0; k < 5; k++) {
      const mid = (lo + hi) * 0.5
      if (!isBlocked(x, z, x + ax * mid, z + az * mid)) lo = mid
      else hi = mid
    }
    if (lo > 0) { x += ax * lo; z += az * lo }
  }
  for (let i = 0; i < steps; i++) {
    const nx = x + sx, nz = z + sz
    if (!isBlocked(x, z, nx, nz)) {
      x = nx; z = nz
    } else {
      hit = true
      if (sx !== 0) {
        if (!isBlocked(x, z, nx, z)) x = nx
        else slideAxis(sx, 0)
      }
      if (sz !== 0) {
        if (!isBlocked(x, z, x, nz)) z = nz
        else slideAxis(0, sz)
      }
    }
  }
  return hit || escaped ? { x, z } : { x: prevX + dx, z: prevZ + dz }
}

export type CameraOptions = {
  extraBlocks?: readonly BlockTuple[]
  trees?: readonly Point[]
  ceilingMargin?: number
  wallMargin?: number
  lookAhead?: number
  lookHeight?: number
  minEyeHeight?: number
}

/** Single unified camera collision, wall pull-in, lateral wall-shift, and ceiling/overhang-clamp solver for the ENTIRE world. */
export function resolveWorldCamera(
  world: StaticWorld,
  pos: Point,
  y: number,
  yaw: number,
  desiredDist: number,
  desiredEyeH: number,
  opts: CameraOptions = {},
): { distance: number; eyeX: number; eyeY: number; eyeZ: number; lookX: number; lookY: number; lookZ: number; zoom: number; firstPerson: boolean } {
  const sx = Math.sin(yaw), sz = Math.cos(yaw)
  const fx = -sx, fz = -sz
  const wallMargin = opts.wallMargin ?? 0.26
  const ceilingMargin = opts.ceilingMargin ?? 0.35

  let ceilingY = Infinity
  for (const room of world.interiors) {
    if (pos.x >= room.minX && pos.x <= room.maxX && pos.z >= room.minZ && pos.z <= room.maxZ && y >= room.minY && y <= room.maxY) {
      ceilingY = Math.min(ceilingY, room.ceilingY)
    }
  }

  const overheadCapAt = (px: number, pz: number): number => {
    let cap = Infinity
    const bucket = world.cells.get(cellKey(px, pz))
    if (bucket) {
      for (const v of bucket) {
        if (!v.blockCamera) continue
        if (v.minY > y + 1.5 && v.minY <= y + desiredEyeH + 0.8 && hitsOBB(px, pz, v.x, v.z, v.w, v.d, v.yaw ?? 0, 0.08)) {
          cap = Math.min(cap, v.minY - 0.25)
        }
      }
    }
    return cap
  }

  // Only lower the camera beneath doorways/lintels/awnings when the player is already inside
  // a building or directly underneath an overhang — outside in open air, back-up pulls in cleanly.
  const underCover = ceilingY < Infinity || overheadCapAt(pos.x, pos.z) < Infinity
  let overheadCapY = underCover ? overheadCapAt(pos.x, pos.z) : Infinity

  const hitsCamSolid = (px: number, py: number, pz: number, margin: number, wallOnly = false): boolean => {
    const bucket = world.cells.get(cellKey(px, pz))
    if (bucket) {
      for (const v of bucket) {
        if (!v.blockCamera) continue
        if (wallOnly && v.kind !== 'wall') continue
        if (py < v.minY - 0.1 || py > v.maxY + 0.1) continue
        if (hitsOBB(px, pz, v.x, v.z, v.w, v.d, v.yaw ?? 0, margin)) return true
      }
    }
    if (!wallOnly && opts.extraBlocks) {
      for (const b of opts.extraBlocks) {
        if (hitsOBB(px, pz, b[0], b[1], b[2], b[3], b[4] ?? 0, margin)) return true
      }
    }
    return false
  }

  let limit = desiredDist
  const stepSize = 0.14
  const maxSteps = Math.ceil(desiredDist / stepSize)
  const allTrees = opts.trees ? [...world.trees, ...opts.trees] : world.trees
  for (let i = 1; i <= maxSteps; i++) {
    const dist = Math.min(i * stepSize, desiredDist)
    const cx = pos.x + sx * dist
    const cz = pos.z + sz * dist
    if (underCover) overheadCapY = Math.min(overheadCapY, overheadCapAt(cx, cz))
    const t = desiredDist > 0 ? dist / desiredDist : 0
    const capY = Math.min(ceilingY - ceilingMargin, overheadCapY)
    const rayY = Math.min(capY, Math.max(y + 1.55, y + 1.48 + (desiredEyeH - 1.48) * t))
    if (hitsCamSolid(cx, rayY, cz, wallMargin)) {
      limit = Math.max(0.18, dist - 0.22)
      break
    }
    const trunkR = 0.72 + Math.max(0, (rayY - y) - 2.0) * 1.08
    let hitTree = false
    for (const tr of allTrees) {
      const dx = tr.x - cx, dz = tr.z - cz
      if (Math.abs(dx) < trunkR && Math.abs(dz) < trunkR && dx * dx + dz * dz < trunkR * trunkR) {
        hitTree = true
        break
      }
    }
    if (hitTree) {
      limit = Math.max(0.18, dist - 0.22)
      break
    }
  }

  const fraction = Math.min(1, limit / 4.0)
  const heightT = Math.max(0, Math.min(1, (limit - 0.72) / 3.28))
  const minEyeH = opts.minEyeHeight ?? 0.5
  const baseEyeH = 1.64 + (desiredEyeH - 1.64) * Math.pow(heightT, 0.75)
  const eyeCapY = Math.min(ceilingY - ceilingMargin, overheadCapY)
  const eyeH = Math.min(eyeCapY - y, Math.max(minEyeH, baseEyeH))
  const targetLookH = opts.lookHeight ?? (1.16 + 0.35 * fraction)
  const lookH = 1.46 + (targetLookH - 1.46) * heightT
  const lookAhead = (opts.lookAhead ?? 3.8) * fraction * fraction + 0.24 * (1 - fraction)
  const firstPerson = limit < 0.72

  if (firstPerson) {
    return {
      distance: limit,
      eyeX: pos.x, eyeY: Math.min(ceilingY - ceilingMargin, y + 1.64), eyeZ: pos.z,
      lookX: pos.x + fx * 4, lookY: y + 1.46, lookZ: pos.z + fz * 4,
      zoom: 1, firstPerson: true,
    }
  }

  let eyeX = pos.x + sx * limit
  let eyeZ = pos.z + sz * limit
  let eyeY = Math.min(eyeCapY, y + eyeH)

  const rx = -sz, rz = sx
  const probe = 1.45
  let leftClear = probe, rightClear = probe
  for (let d = 0.15; d <= probe; d += 0.15) {
    if (leftClear === probe && hitsCamSolid(eyeX - rx * d, eyeY, eyeZ - rz * d, 0.18, true)) leftClear = d
    if (rightClear === probe && hitsCamSolid(eyeX + rx * d, eyeY, eyeZ + rz * d, 0.18, true)) rightClear = d
  }
  let lookShiftX = 0, lookShiftZ = 0
  const shiftDiff = rightClear - leftClear
  if (Math.abs(shiftDiff) > 0.18) {
    const wantShift = Math.sign(shiftDiff) * Math.min(1.15, Math.abs(shiftDiff) * 0.92)
    let applied = 0
    for (const frac of [1, 0.75, 0.5, 0.25]) {
      const test = wantShift * frac
      if (!hitsCamSolid(eyeX + rx * test, eyeY, eyeZ + rz * test, 0.26, true)) { applied = test; break }
    }
    if (applied !== 0) {
      eyeX += rx * applied
      eyeZ += rz * applied
      lookShiftX = rx * applied * 0.58
      lookShiftZ = rz * applied * 0.58
    }
  } else if (leftClear < 0.65 && rightClear < 0.65) {
    const pull = Math.max(0.85, limit * 0.72)
    eyeX = pos.x + sx * pull
    eyeZ = pos.z + sz * pull
    limit = pull
  }
  if (underCover) {
    eyeY = Math.min(eyeY, overheadCapAt(eyeX, eyeZ))
  }

  const close = Math.max(0, 1 - limit / 3.8)
  const zoom = 1 - 0.36 * close
  return {
    distance: limit,
    eyeX, eyeY, eyeZ,
    lookX: pos.x + fx * lookAhead + lookShiftX,
    lookY: y + lookH,
    lookZ: pos.z + fz * lookAhead + lookShiftZ,
    zoom,
    firstPerson: false,
  }
}
