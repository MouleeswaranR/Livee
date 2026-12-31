/** Canonical Bloom Café two-story interior layout (glTF / Three.js coordinates).
 * Local café origin is (2, 0, -4) -> Blender (2, 4, 0).
 * Local +Y in Blender maps to -Z in glTF (deeper north inside the café).
 */
export const CAFE_ORIGIN_X = 2.0
export const CAFE_ORIGIN_Z = -4.0
export const CAFE_WIDTH = 10.6
export const CAFE_DEPTH = 14.0
export const CAFE_GROUND_Y = 0.14
export const CAFE_UPPER_Y = 4.38
export const CAFE_CEILING_H = 4.24 // slab bottom above ground floor (y=4.24, top=4.38)
export const CAFE_UPPER_CEIL_Y = 7.78

export const CAFE_MIN_X = CAFE_ORIGIN_X - CAFE_WIDTH / 2 // -3.3
export const CAFE_MAX_X = CAFE_ORIGIN_X + CAFE_WIDTH / 2 // +7.3
export const CAFE_FRONT_Z = CAFE_ORIGIN_Z // -4.0
export const CAFE_BACK_Z = CAFE_ORIGIN_Z - CAFE_DEPTH // -18.0

// Open-rise staircase along the east wall climbing north (-Z) from ground to 2nd floor.
export const CAFE_STAIR = {
  minX: CAFE_ORIGIN_X + 3.55, // 5.55
  maxX: CAFE_ORIGIN_X + 5.05, // 7.05
  startZ: CAFE_ORIGIN_Z - 4.2, // -8.2 (bottom step, ground floor)
  endZ: CAFE_ORIGIN_Z - 10.6, // -14.6 (top step, 2nd-floor landing)
  railX: CAFE_ORIGIN_X + 3.45, // 5.45 (mezzanine balustrade west edge)
  // Below this Z on the ground floor, the tread/stringer bottom is >= 2.2 m (safe headroom for ~2.0 m avatar).
  lowUnderMinZ: -11.8,
} as const

// Espresso bar sits snugly along the back-east side (same tight proportions as original Bloom Café).
export const CAFE_BAR = {
  x: CAFE_ORIGIN_X + 2.85, // 4.85 (matches original HEAD Bloom.tsx!)
  z: CAFE_ORIGIN_Z - 12.0, // -16.0 (snug 1.65 m barista aisle to back wall z=-17.65)
} as const

export type ChairSetup = {
  id: string
  x: number
  z: number
  floor: 0 | 1
  seats: 2 | 4
  underStair?: boolean
  label: string
}

export type CafeBox = readonly [cx: number, cz: number, w: number, d: number]

// Mix of 2-seaters and 4-seaters on Ground Floor + 4-seater tucked under the high end of the East stairs.
export const CAFE_GROUND_SETUPS: readonly ChairSetup[] = [
  { id: 'G1', x: CAFE_ORIGIN_X - 2.7, z: CAFE_ORIGIN_Z - 2.0, floor: 0, seats: 2, label: 'Front-west window (2 seats)' },
  { id: 'G2', x: CAFE_ORIGIN_X + 2.6, z: CAFE_ORIGIN_Z - 2.0, floor: 0, seats: 2, label: 'Front-east window (2 seats)' },
  { id: 'G3', x: CAFE_ORIGIN_X - 2.7, z: CAFE_ORIGIN_Z - 5.4, floor: 0, seats: 4, label: 'Mid-west dining (4 seats)' },
  { id: 'G4', x: CAFE_ORIGIN_X + 1.1, z: CAFE_ORIGIN_Z - 5.6, floor: 0, seats: 2, label: 'Mid-center dining (2 seats)' },
  { id: 'G5', x: CAFE_ORIGIN_X - 2.7, z: CAFE_ORIGIN_Z - 8.8, floor: 0, seats: 4, label: 'Rear-west dining (4 seats)' },
  { id: 'G6', x: CAFE_ORIGIN_X + 3.9, z: CAFE_ORIGIN_Z - 9.8, floor: 0, seats: 4, underStair: true, label: 'Under-stair dining (4 seats)' },
]

// Dense, gap-free Top-Floor Mezzanine Loft: mix of 2-seaters and 4-seaters filling front, center, balustrade, and rear.
export const CAFE_UPPER_SETUPS: readonly ChairSetup[] = [
  { id: 'U1', x: CAFE_ORIGIN_X - 3.0, z: CAFE_ORIGIN_Z - 2.2, floor: 1, seats: 4, label: 'Loft front-west window (4 seats)' },
  { id: 'U2', x: CAFE_ORIGIN_X + 0.0, z: CAFE_ORIGIN_Z - 2.2, floor: 1, seats: 2, label: 'Loft front-center window (2 seats)' },
  { id: 'U3', x: CAFE_ORIGIN_X + 3.0, z: CAFE_ORIGIN_Z - 2.2, floor: 1, seats: 4, label: 'Loft front-east balcony (4 seats)' },
  { id: 'U4', x: CAFE_ORIGIN_X - 3.2, z: CAFE_ORIGIN_Z - 5.8, floor: 1, seats: 4, label: 'Loft mid-west gallery (4 seats)' },
  { id: 'U5', x: CAFE_ORIGIN_X + 1.4, z: CAFE_ORIGIN_Z - 5.8, floor: 1, seats: 2, label: 'Loft rail-side pair (2 seats)' },
  { id: 'U6', x: CAFE_ORIGIN_X - 3.2, z: CAFE_ORIGIN_Z - 9.0, floor: 1, seats: 2, label: 'Loft rear-west pair (2 seats)' },
  { id: 'U7', x: CAFE_ORIGIN_X + 1.2, z: CAFE_ORIGIN_Z - 9.2, floor: 1, seats: 4, label: 'Loft rear-center terrace (4 seats)' },
]

const setupBox = (s: ChairSetup): CafeBox => [s.x, s.z, s.seats === 4 ? 1.52 : 1.52, s.seats === 4 ? 1.52 : 1.14]

// Authoritative solid furniture footprints for BOTH floors (shared across Low, Full, Ultra, and Node tests).
export const CAFE_GROUND_PROPS: readonly CafeBox[] = [
  ...CAFE_GROUND_SETUPS.map(setupBox),
  [CAFE_BAR.x, CAFE_BAR.z, 3.64, 1.32], // espresso & pastry counter
  [-1.2, -16.6, 2.12, 0.90], // rear-west teal sofa
  [-1.2, -15.4, 1.38, 0.76], // rear-west coffee table
  [1.4, -17.1, 1.72, 0.62], // rear side console
  [-2.4, -4.85, 0.68, 0.68], // front-west potted ficus
  [6.4, -4.85, 0.68, 0.68], // front-east potted ficus
]

export const CAFE_UPPER_PROPS: readonly CafeBox[] = [
  ...CAFE_UPPER_SETUPS.map(setupBox),
  [-1.0, -16.6, 2.12, 0.90], // loft rear-west sofa
  [-1.0, -15.4, 1.38, 0.76], // loft rear-west coffee table
  [2.8, -16.6, 2.12, 0.90], // loft rear-center sofa
  [2.8, -15.4, 1.38, 0.76], // loft rear-center coffee table
  [0.9, -17.55, 1.50, 0.48], // loft rear bookcase
  [-2.4, -16.8, 0.68, 0.68], // loft rear-west potted ficus
  [4.6, -16.8, 0.68, 0.68], // loft rear-east potted ficus
  [6.5, -4.9, 0.68, 0.68], // loft front-east potted ficus
]

const PLAYER_RADIUS = 0.26

function hitsBox(x: number, z: number, [cx, cz, w, d]: CafeBox, margin = PLAYER_RADIUS): boolean {
  return Math.abs(x - cx) < w / 2 + margin && Math.abs(z - cz) < d / 2 + margin
}

export function isInsideCafeFootprint(x: number, z: number): boolean {
  return x > CAFE_MIN_X && x < CAFE_MAX_X && z < CAFE_FRONT_Z && z > CAFE_BACK_Z
}

export function cafeStairHeight(z: number): number {
  const span = CAFE_STAIR.startZ - CAFE_STAIR.endZ // 6.4 m
  const t = Math.max(0, Math.min(1, (CAFE_STAIR.startZ - z) / span))
  if (t <= 0) return CAFE_GROUND_Y
  if (t >= 1) return CAFE_UPPER_Y
  // Match exact top surface of each of the 18 stair treads so feet never clip through wood.
  const step = Math.min(18, Math.floor(t * 18) + 1)
  return CAFE_GROUND_Y + (step / 18) * (CAFE_UPPER_Y - CAFE_GROUND_Y)
}

export function isOnCafeStair(x: number, z: number): boolean {
  return (
    x >= CAFE_STAIR.minX - 0.08 &&
    x <= CAFE_STAIR.maxX + 0.08 &&
    z <= CAFE_STAIR.startZ + 0.08 &&
    z >= CAFE_STAIR.endZ - 0.08
  )
}

/** Return authoritative floor elevation inside Bloom Café given current player Y (supports 2 floors + stairs). */
export function cafeFloorAt(x: number, z: number, currentY = 0): number | null {
  if (!isInsideCafeFootprint(x, z)) return null
  if (isOnCafeStair(x, z)) {
    const rampY = cafeStairHeight(z)
    if (currentY >= 2.0) return rampY
    // Only engage stairs from the south foot or while already on the lower treads; never teleport up from underneath!
    if (currentY >= 0.32 && Math.abs(rampY - currentY) <= 1.0) return rampY
    if (Math.abs(rampY - currentY) <= 0.72 && z >= CAFE_STAIR.startZ - 0.85) return rampY
  }
  return currentY >= 2.4 ? CAFE_UPPER_Y : CAFE_GROUND_Y
}

function isBlockedInCafe(prevX: number, prevZ: number, x: number, z: number, currentY: number): boolean {
  const onStairNow = currentY >= 0.32 && isOnCafeStair(prevX, prevZ)

  // Keep player inside solid outer café walls (front wall opens at doorway x in [0.9, 3.1] on ground floor only).
  if (isInsideCafeFootprint(prevX, prevZ) || isInsideCafeFootprint(x, z)) {
    if (x < CAFE_MIN_X + 0.48 || x > CAFE_MAX_X - 0.48 || z < CAFE_BACK_Z + 0.50) return true
    if (currentY >= 2.0 && z > CAFE_FRONT_Z - 0.48) return true
    if (currentY < 2.0 && z > CAFE_FRONT_Z - 0.32 && z < CAFE_FRONT_Z + 0.32 && (x < 0.9 || x > 3.1)) return true
  }

  // While climbing or descending the open-rise stair flight, keep left/right handrails solid.
  if (onStairNow && z < CAFE_STAIR.startZ - 0.05 && z > CAFE_STAIR.endZ + 0.05) {
    if (x < CAFE_STAIR.minX + 0.18 || x > CAFE_STAIR.maxX - 0.18) return true
    return false
  }

  // Solid underside of the staircase (ground floor): blocks entering from the sides OR walking south under low treads/stringer!
  if (currentY < 0.32 && isInsideCafeFootprint(x, z)) {
    const inStairLowX = x > CAFE_STAIR.minX - PLAYER_RADIUS - 0.04 && x < CAFE_STAIR.maxX + PLAYER_RADIUS + 0.04
    const inStairLowZ = z < CAFE_STAIR.startZ - 0.22 && z > CAFE_STAIR.lowUnderMinZ
    if (inStairLowX && inStairLowZ) {
      // Allow stepping cleanly onto the south bottom tread when approaching squarely from the front foot!
      const enteringFromFoot = prevZ >= CAFE_STAIR.startZ - 0.22 && prevX >= CAFE_STAIR.minX - 0.05 && prevX <= CAFE_STAIR.maxX + 0.05
      if (!enteringFromFoot) return true
    }
    // Solid ground-floor furniture (tables, chairs, espresso bar, sofa, coffee table, console, plants)
    if (CAFE_GROUND_PROPS.some(box => hitsBox(x, z, box))) return true
  }

  // Upstairs mezzanine balustrade & all loft furniture (tables, chairs, dual sofas, bookcase, plants)
  if (currentY >= 2.0 && isInsideCafeFootprint(x, z)) {
    const inVoidX = x > CAFE_STAIR.railX - 0.28 && x < CAFE_STAIR.maxX + 0.2
    const inVoidZ = z < CAFE_STAIR.startZ + 0.25 && z > CAFE_STAIR.endZ - 0.1
    if (inVoidX && inVoidZ && !isOnCafeStair(prevX, prevZ)) {
      // Allow stepping onto the top stair tread ONLY from the north landing (endZ).
      if (!(prevZ <= CAFE_STAIR.endZ && x >= CAFE_STAIR.minX + 0.18 && x <= CAFE_STAIR.maxX - 0.18)) return true
    }
    if (CAFE_UPPER_PROPS.some(box => hitsBox(x, z, box))) return true
  }

  return false
}

/** Enforce Bloom Café walls, solid staircase underside & handrails, mezzanine balustrade, and ALL furniture on both floors.
 * Slides cleanly along X or Z when hitting an obstacle so movement never snags.
 */
export function clampCafeUpperStep(
  prevX: number, prevZ: number, nextX: number, nextZ: number, currentY: number
): { x: number; z: number } {
  if (!isInsideCafeFootprint(prevX, prevZ) && !isInsideCafeFootprint(nextX, nextZ)) {
    return { x: nextX, z: nextZ }
  }
  if (!isBlockedInCafe(prevX, prevZ, nextX, nextZ, currentY)) {
    return { x: nextX, z: nextZ }
  }
  // Try axis-aligned sliding so players glide smoothly along the staircase, walls, counters, and tables.
  if (nextX !== prevX && !isBlockedInCafe(prevX, prevZ, nextX, prevZ, currentY)) {
    return { x: nextX, z: prevZ }
  }
  if (nextZ !== prevZ && !isBlockedInCafe(prevX, prevZ, prevX, nextZ, currentY)) {
    return { x: prevX, z: nextZ }
  }
  return { x: prevX, z: prevZ }
}
