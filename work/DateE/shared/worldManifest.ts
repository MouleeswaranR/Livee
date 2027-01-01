import bloomManifest from './bloomCafeManifest.json' with { type: 'json' }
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

export type BuildingManifest = {
  id: string
  origin: { x: number; z: number }
  dimensions: { width: number; depth: number; groundY: number; upperY: number; ceilingH: number; upperCeilY: number }
  innerWalls: { westX: number; eastX: number; northZ: number; southZ: number }
  doorway: { minX: number; maxX: number }
  facade?: {
    awning?: { z: number; w: number; d: number; minY: number; maxY: number }
    windowBoxes?: readonly { x: number; z: number; w: number; d: number; maxY: number }[]
  }
  player: { radius: number; wallClear: number }
  stair?: { minX: number; maxX: number; startZ: number; endZ: number; railX: number; lowUnderMinZ: number; steps: number }
  bar?: { x: number; z: number; w: number; d: number }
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
export const BUILDING_MANIFESTS: readonly BuildingManifest[] = [bloomManifest as BuildingManifest]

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
