import manifest from './bloomCafeManifest.json' with { type: 'json' }

/** Canonical Bloom Café two-story interior layout data (glTF / Three.js coordinates).
 * Pure manifest exports consumed by Bloom.tsx, worldManifest.ts, Blender generators, and tests.
 * All collision, elevation, and camera math runs through the global solvers in shared/worldCollision.ts.
 */
export const CAFE_MANIFEST = manifest
export const CAFE_ORIGIN_X = manifest.origin.x
export const CAFE_ORIGIN_Z = manifest.origin.z
export const CAFE_WIDTH = manifest.dimensions.width
export const CAFE_DEPTH = manifest.dimensions.depth
export const CAFE_GROUND_Y = manifest.dimensions.groundY
export const CAFE_UPPER_Y = manifest.dimensions.upperY
export const CAFE_CEILING_H = manifest.dimensions.ceilingH
export const CAFE_UPPER_CEIL_Y = manifest.dimensions.upperCeilY

export const CAFE_MIN_X = CAFE_ORIGIN_X - CAFE_WIDTH / 2 // -3.3 (exterior)
export const CAFE_MAX_X = CAFE_ORIGIN_X + CAFE_WIDTH / 2 // +7.3 (exterior)
export const CAFE_FRONT_Z = CAFE_ORIGIN_Z // -4.0
export const CAFE_BACK_Z = CAFE_ORIGIN_Z - CAFE_DEPTH // -18.0

export const CAFE_INNER = manifest.innerWalls
export const CAFE_DOOR = manifest.doorway
export const CAFE_STAIR = manifest.stair
export const CAFE_BAR = manifest.bar

export type SeatColor = 'teal' | 'coral' | 'mustard'
export type ChairSetup = {
  id: string
  x: number
  z: number
  floor: 0 | 1
  seats: 2 | 4
  drop: number
  colors: readonly [SeatColor, SeatColor]
  underStair?: boolean
  label: string
}
export type CafeFixture = {
  id: string
  kind: 'sofa' | 'coffee_table' | 'console' | 'bookcase' | 'plant'
  x: number
  z: number
  w: number
  d: number
  color?: SeatColor
}
export type CafeBox = readonly [cx: number, cz: number, w: number, d: number]

export const CAFE_GROUND_SETUPS: readonly ChairSetup[] = manifest.groundSetups.map(s => ({
  id: s.id, x: s.x, z: s.z, floor: 0, seats: s.seats as 2 | 4, drop: s.drop,
  colors: s.colors as [SeatColor, SeatColor],
  underStair: 'underStair' in s ? Boolean(s.underStair) : false,
  label: s.label,
}))

export const CAFE_UPPER_SETUPS: readonly ChairSetup[] = manifest.upperSetups.map(s => ({
  id: s.id, x: s.x, z: s.z, floor: 1, seats: s.seats as 2 | 4, drop: s.drop,
  colors: s.colors as [SeatColor, SeatColor],
  label: s.label,
}))

export const CAFE_GROUND_FIXTURES: readonly CafeFixture[] = manifest.groundFixtures as CafeFixture[]
export const CAFE_UPPER_FIXTURES: readonly CafeFixture[] = manifest.upperFixtures as CafeFixture[]

const setupBox = (s: ChairSetup): CafeBox => [s.x, s.z, 1.48, s.seats === 4 ? 1.48 : 1.10]
const fixtureBox = (f: CafeFixture): CafeBox => [f.x, f.z, f.w, f.d]

export const CAFE_EXTERIOR_PROPS: readonly CafeBox[] = manifest.exteriorProps.map(p => [p.x, p.z, p.w, p.d])

export const CAFE_GROUND_PROPS: readonly CafeBox[] = [
  ...CAFE_GROUND_SETUPS.map(setupBox),
  [CAFE_BAR.x, CAFE_BAR.z, CAFE_BAR.w, CAFE_BAR.d],
  ...CAFE_GROUND_FIXTURES.map(fixtureBox),
]

export const CAFE_UPPER_PROPS: readonly CafeBox[] = [
  ...CAFE_UPPER_SETUPS.map(setupBox),
  ...CAFE_UPPER_FIXTURES.map(fixtureBox),
]

export function cafeStairHeight(z: number): number {
  const span = CAFE_STAIR.startZ - CAFE_STAIR.endZ
  const t = Math.max(0, Math.min(1, (CAFE_STAIR.startZ - z) / span))
  if (t <= 0) return CAFE_GROUND_Y
  if (t >= 1) return CAFE_UPPER_Y
  const step = Math.min(CAFE_STAIR.steps, Math.floor(t * CAFE_STAIR.steps) + 1)
  return CAFE_GROUND_Y + (step / CAFE_STAIR.steps) * (CAFE_UPPER_Y - CAFE_GROUND_Y)
}
