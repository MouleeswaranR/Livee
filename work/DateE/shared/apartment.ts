import { radius, type Obstacle, type Point } from './scene.ts'

export type RoomId = 'hall' | 'bedroom' | 'kitchen' | 'restroom'

export type RoomZone = {
  id: RoomId
  label: string
  left: number
  right: number
  back: number
  front: number
  center: Point
}

export type Doorway = {
  id: string
  from: RoomId
  to: RoomId | 'city'
  left: number
  right: number
  back: number
  front: number
}

// Preserves the original hall footprint (x: -4.45..4.45, z: -4..4) and adds
// bedroom (west), kitchen (east), and restroom (south-east) behind walkable doorways.
export const apartmentZones: readonly RoomZone[] = [
  { id: 'hall', label: 'Hall', left: -4.45, right: 4.45, back: -4, front: 4, center: { x: 0, z: 2.2 } },
  { id: 'bedroom', label: 'Bedroom', left: -10.8, right: -4.45, back: -3.2, front: 4, center: { x: -7.6, z: 1.5 } },
  { id: 'kitchen', label: 'Kitchen', left: 4.45, right: 10.8, back: -3.2, front: 4, center: { x: 7.4, z: 2.3 } },
  { id: 'restroom', label: 'Restroom', left: 0.95, right: 4.45, back: 4, front: 7.6, center: { x: 2.6, z: 5.5 } }
]

export const apartmentDoorways: readonly Doorway[] = [
  { id: 'door.bedroom', from: 'hall', to: 'bedroom', left: -4.85, right: -4.05, back: 1.9, front: 3.6 },
  { id: 'door.kitchen', from: 'hall', to: 'kitchen', left: 4.05, right: 4.85, back: 1.9, front: 3.6 },
  { id: 'door.restroom', from: 'hall', to: 'restroom', left: 1.75, right: 3.45, back: 3.6, front: 4.4 },
  { id: 'door.city', from: 'hall', to: 'city', left: -0.85, right: 0.85, back: 3.45, front: 4.2 }
]

export const apartmentSpawn: Point = { x: 0, z: 2.2 }

export function apartmentObstacles(): Obstacle[] {
  return [
    // Hall — exact original furniture coordinates preserved!
    { id: 'sofa', x: -3, z: 0, width: 1.6, depth: 3.4 },
    { id: 'studio', x: 2.58, z: -2.72, width: 2.9, depth: 1.14 },
    { id: 'shelf', x: -3, z: -3.32, width: 2, depth: 0.8 },
    { id: 'side', x: 3.21, z: 1.1, width: 1, depth: 1 },
    // Bedroom furniture
    { id: 'bed', x: -8.65, z: -1.35, width: 2.4, depth: 2.8 },
    { id: 'nightstand', x: -6.55, z: -2.2, width: 0.9, depth: 0.8 },
    { id: 'wardrobe', x: -9.9, z: 2.25, width: 1.1, depth: 2.2 },
    // Kitchen furniture
    { id: 'kitchen.counter', x: 7.45, z: -2.55, width: 4.8, depth: 1.0 },
    { id: 'kitchen.fridge', x: 10.1, z: -0.45, width: 1.0, depth: 1.1 },
    { id: 'kitchen.table', x: 7.35, z: 0.85, width: 1.7, depth: 1.1 },
    // Restroom furniture
    { id: 'restroom.vanity', x: 3.85, z: 5.4, width: 0.85, depth: 1.3 },
    { id: 'restroom.shower', x: 1.65, z: 6.75, width: 1.25, depth: 1.3 },
    { id: 'restroom.toilet', x: 3.85, z: 6.85, width: 0.75, depth: 0.85 }
  ]
}

export function roomAt(p: Point): RoomId {
  for (const z of apartmentZones) {
    if (p.x >= z.left && p.x <= z.right && p.z >= z.back && p.z <= z.front) return z.id
  }
  return 'hall'
}

export function atCityExit(p: Point): boolean {
  const exit = apartmentDoorways[3]
  return p.x >= exit.left && p.x <= exit.right && p.z >= exit.back
}

function insideRoomInterior(p: Point, r: number): boolean {
  for (const z of apartmentZones) {
    if (p.x >= z.left + r && p.x <= z.right - r && p.z >= z.back + r && p.z <= z.front - r) {
      return true
    }
  }
  // Allow passing straight through doorway strips between rooms.
  for (let i = 0; i < 3; i++) {
    const d = apartmentDoorways[i]
    if (p.x >= d.left && p.x <= d.right && p.z >= d.back + r && p.z <= d.front - r) {
      return true
    }
    if (d.from === 'hall' && d.to === 'restroom') {
      if (p.x >= d.left + r && p.x <= d.right - r && p.z >= d.back && p.z <= d.front) {
        return true
      }
    }
  }
  return false
}

export function walkableApartment(obstacles: readonly Obstacle[], p: Point): boolean {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false
  if (!insideRoomInterior(p, radius)) return false
  return !obstacles.some(
    o => Math.abs(p.x - o.x) < o.width / 2 + radius && Math.abs(p.z - o.z) < o.depth / 2 + radius
  )
}

export function moveApartment(obstacles: readonly Obstacle[], p: Point, dx: number, dz: number): Point {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / (radius * 0.5)))
  let { x, z } = p
  for (let i = 0; i < steps; i++) {
    if (walkableApartment(obstacles, { x: x + dx / steps, z })) x += dx / steps
    if (walkableApartment(obstacles, { x, z: z + dz / steps })) z += dz / steps
  }
  return { x, z }
}
