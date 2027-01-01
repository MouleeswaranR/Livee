import bloomManifest from './bloomCafeManifest.json' with { type: 'json' }
import roseBakeryManifest from './roseBakeryManifest.json' with { type: 'json' }
import folioTeaManifest from './folioTeaManifest.json' with { type: 'json' }
import { ramps } from './fixtures.ts'

export type BuildingSetup = {
  id: string
  x: number
  z: number
  seats: number
  drop: number
  underStair?: boolean
}

export type BuildingFixture = {
  id: string
  kind: string
  x: number
  z: number
  w: number
  d: number
}

export type BuildingDoor = {
  id: string
  hingeX: number
  hingeZ: number
  leafWidth: number
  swingDir: 1 | -1
  openAngle?: number
  triggerRadius?: number
}

export type BuildingManifest = {
  id: string
  name?: string
  origin: { x: number; z: number }
  yaw?: number
  localBounds?: { minX: number; maxX: number; frontZ: number; backZ: number }
  dimensions: { width: number; depth: number; groundY: number; upperY: number; ceilingH: number; upperCeilY: number }
  innerWalls: { westX: number; eastX: number; northZ: number; southZ: number }
  doorway: { minX: number; maxX: number }
  doors?: readonly BuildingDoor[]
  facade?: {
    awning?: { z: number; w: number; d: number; minY: number; maxY: number }
    windowBoxes?: readonly { x: number; z: number; w: number; d: number; maxY: number }[]
  }
  player: { radius: number; wallClear: number }
  stair?: { minX: number; maxX: number; startZ: number; endZ: number; railX: number; lowUnderMinZ: number; steps: number }
  bar?: { x: number; z: number; w: number; d: number }
  extraSolids?: readonly { id: string; x: number; z: number; w: number; d: number; maxY: number }[]
  exteriorProps?: readonly { id: string; x: number; z: number; w: number; d: number }[]
  groundSetups?: readonly BuildingSetup[]
  upperSetups?: readonly BuildingSetup[]
  groundFixtures?: readonly BuildingFixture[]
  upperFixtures?: readonly BuildingFixture[]
}

export type DistrictTuple = readonly [string, number, number, number, number]

export type SurfaceRegion =
  | { kind: 'rect'; cx: number; cz: number; halfW: number; halfD: number; y: number }
  | { kind: 'circle'; cx: number; cz: number; radius: number; y: number }
  | { kind: 'steppedCircle'; cx: number; cz: number; radius: number; baseY: number; stepH: number; stepWidth: number; maxSteps: number }
  | { kind: 'cone'; cx: number; cz: number; radius: number; maxY: number; slope: number }
  | { kind: 'bridgeX'; cx: number; cz: number; halfLen: number; halfW: number; rampSpan: number }
  | { kind: 'ramp'; cx: number; zStart: number; zEnd: number; halfW: number; startY: number; endY: number }

export type WaterHazard = (
  | { kind: 'circle'; cx: number; cz: number; radius: number }
  | { kind: 'rect'; minX: number; maxX: number; minZ: number; maxZ: number }
) & {
  exemptRect?: { minX: number; maxX: number; minZ: number; maxZ: number }
}

/** Pure data registry of all multi-floor / walkable building manifests in the world. */
export const BUILDING_MANIFESTS: readonly BuildingManifest[] = [
  bloomManifest as BuildingManifest,
  roseBakeryManifest as BuildingManifest,
  folioTeaManifest as BuildingManifest,
]

export type WorldDoorSpec = BuildingDoor & {
  buildingId: string
  buildingName: string
  originX: number
  originZ: number
  yaw: number
  worldHingeX: number
  worldHingeZ: number
  worldCenterX: number
  worldCenterZ: number
}

/** Transform building-local (lx, lz) into world (x, z) matching Three.js Group.rotation.y = yaw. */
export function localToWorldXZ(lx: number, lz: number, originX: number, originZ: number, yaw = 0): { x: number; z: number } {
  if (!yaw) return { x: originX + lx, z: originZ + lz }
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return { x: originX + lx * c + lz * s, z: originZ - lx * s + lz * c }
}

/** Transform world (x, z) into building-local (lx, lz) matching hitsOBB(). */
export function worldToLocalXZ(wx: number, wz: number, originX: number, originZ: number, yaw = 0): { x: number; z: number } {
  const dx = wx - originX, dz = wz - originZ
  if (!yaw) return { x: dx, z: dz }
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
}

/** True when a world-space point (e.g. a tree branch or leaf sprig) falls inside or within margin of any registered building volume. */
export function isInsideBuildingVolume(wx: number, wy: number, wz: number, margin = 0.5): boolean {
  for (const b of BUILDING_MANIFESTS) {
    const minY = b.dimensions.groundY - 0.5
    const maxY = b.dimensions.upperCeilY + 1.2
    if (wy < minY || wy > maxY) continue
    const l = worldToLocalXZ(wx, wz, b.origin.x, b.origin.z, b.yaw ?? 0)
    const lb = b.localBounds
    const minX = lb ? lb.minX : b.innerWalls.westX - 0.45
    const maxX = lb ? lb.maxX : b.innerWalls.eastX + 0.45
    const backZ = lb ? lb.backZ : b.innerWalls.northZ - 0.45
    const frontZ = lb ? lb.frontZ : b.innerWalls.southZ + 0.45
    if (l.x >= minX - margin && l.x <= maxX + margin && l.z >= backZ - margin && l.z <= frontZ + margin) return true
  }
  return false
}

/** All animated swinging doors registered across walkable buildings. */
export function getWorldDoors(): WorldDoorSpec[] {
  const out: WorldDoorSpec[] = []
  for (const b of BUILDING_MANIFESTS) {
    if (!b.doors?.length) continue
    const yaw = b.yaw ?? 0
    for (const d of b.doors) {
      const h = localToWorldXZ(d.hingeX, d.hingeZ, b.origin.x, b.origin.z, yaw)
      const cx = d.hingeX + d.swingDir * d.leafWidth * 0.5
      const center = localToWorldXZ(cx, d.hingeZ, b.origin.x, b.origin.z, yaw)
      out.push({
        ...d,
        buildingId: b.id,
        buildingName: b.name ?? b.id,
        originX: b.origin.x,
        originZ: b.origin.z,
        yaw,
        worldHingeX: h.x,
        worldHingeZ: h.z,
        worldCenterX: center.x,
        worldCenterZ: center.z,
      })
    }
  }
  return out
}

/** Build pure world-coordinate elevation surfaces from district origins + shared ramps manifest. */
export function buildDistrictSurfaces(districts: readonly DistrictTuple[]): SurfaceRegion[] {
  const surfaces: SurfaceRegion[] = []
  for (const r of ramps) {
    const [, dx, dz] = districts[r.i]
    surfaces.push({
      kind: 'ramp', cx: dx + r.x, zStart: dz + r.z, zEnd: dz + r.end,
      halfW: r.width / 2, startY: r.startY, endY: r.endY,
    })
  }
  const [, d2x, d2z] = districts[1] // Residential promenade curb
  surfaces.push({ kind: 'rect', cx: d2x, cz: d2z + 8, halfW: 75, halfD: 9, y: 0.14 })

  const [, d4x, d4z] = districts[3] // Nature arch bridge
  surfaces.push({ kind: 'bridgeX', cx: d4x, cz: d4z + 18, halfLen: 16, halfW: 1.6, rampSpan: 3 })

  const [, d5x, d5z] = districts[4] // Coastal pier + boardwalk
  surfaces.push(
    { kind: 'rect', cx: d5x - 12, cz: d5z + 26, halfW: 3.5, halfD: 24, y: 1.65 },
    { kind: 'rect', cx: d5x, cz: d5z - 15, halfW: 50, halfD: 32.5, y: 0.5 },
  )

  const [, d8x, d8z] = districts[7] // Creative gallery deck
  surfaces.push({ kind: 'rect', cx: d8x, cz: d8z + 14, halfW: 9, halfD: 5, y: 1.2 })

  const [, d9x, d9z] = districts[8] // Romantic island terraces + causeway
  surfaces.push(
    { kind: 'circle', cx: d9x, cz: d9z - 14, radius: 8.5, y: 1.5 },
    { kind: 'circle', cx: d9x, cz: d9z - 12, radius: 24, y: 1.0 },
    { kind: 'rect', cx: d9x, cz: d9z + 26, halfW: 4, halfD: 23.01, y: 0.9 },
  )

  const [, d11x, d11z] = districts[10] // Community stepped amphitheater
  surfaces.push({
    kind: 'steppedCircle', cx: d11x, cz: d11z + 18, radius: 19.5,
    baseY: 0.45, stepH: 0.42, stepWidth: 2.5, maxSteps: 3,
  })

  const [, d12x, d12z] = districts[11] // Fantasy floating mound
  surfaces.push({ kind: 'cone', cx: d12x, cz: d12z, radius: 33, maxY: 3.8, slope: 0.3 })

  return surfaces
}

/** Build pure world-coordinate water/drop-off hazards (walkable bridges/docks exempt automatically via surfaces). */
export function buildDistrictWaterHazards(districts: readonly DistrictTuple[]): WaterHazard[] {
  const [, d4x, d4z] = districts[3]
  const [, d5x, d5z] = districts[4]
  const [, d9x, d9z] = districts[8]
  return [
    { kind: 'circle', cx: d4x, cz: d4z + 4, radius: 18 },
    { kind: 'rect', minX: d5x - 50, maxX: d5x + 50, minZ: d5z + 17.4, maxZ: d5z + 50 },
    {
      kind: 'rect', minX: d9x - 49, maxX: d9x + 49, minZ: d9z - 49, maxZ: d9z + 49,
      exemptRect: { minX: d9x - 4, maxX: d9x + 4, minZ: d9z + 45, maxZ: Infinity },
    },
  ]
}
