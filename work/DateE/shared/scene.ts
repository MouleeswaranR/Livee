export type Point = { x: number; z: number }
type Anchor = Point & { id: string }
export type Seat = Anchor & { yaw: number }
export type Interaction = Anchor & { kind: 'enter' | 'sit'; target: string; radius: number }
export type Obstacle = Anchor & { width: number; depth: number }
export type Scene = {
  version: 1; seed: number; id: string; spawn: Anchor; entrance: Anchor
  seats: Seat[]; actions: Interaction[]; obstacles: Obstacle[]
}
export type Checkpoint = { version: 1; scene: string; position: Point; savedAt: number }
export type Snapshot = { scene: Scene; checkpoint: Checkpoint | null; now: number }
export const radius = 0.32
export const bounds = { left: -12, right: 12, front: 11, back: -11 }

export function plaza(seed = 418): Scene {
  const x = 2 + (seed % 3) * 0.5
  const entrance = { id: 'bloom.door', x, z: -4 }
  const seats = [-1, 1].map((side, i) => ({
    id: 'bloom.window.' + i, x: x - 2.7 + side * 0.85, z: -6, yaw: -side * Math.PI / 2
  }))
  const obstacles: Obstacle[] = []
  function solid(id: string, x: number, z: number, width: number, depth: number) {
    obstacles.push({ id, x, z, width, depth })
  }
  solid('wall.west', x - 5, -7.5, .25, 7)
  solid('wall.east', x + 5, -7.5, .25, 7)
  solid('wall.left', x - 3, -4, 4, .28)
  solid('wall.right', x + 3, -4, 4, .28)
  solid('table', x - 2.7, -6, 2.45, 1.05)
  solid('counter', x + 3, -8.6, 3, 1.2)
  solid('fountain', -5.8, -1, 3.7, 3.7)
  solid('bench', 7.6, 2.9, 3.1, 1.1)
  solid('flowers.l', x - 3, -3.48, 3.7, .78)
  solid('flowers.r', x + 3, -3.48, 3.7, .78)
  solid('board', x + 1.55, -2.45, .85, .6)
  solid('lamp.l', -3.2, -3.6, .46, .46)
  solid('lamp.r', 6, 2.8, .46, .46)
  solid('tree.l', -8.8, 4, 2.6, 2.6)
  solid('tree.r', 10, -.7, 2.8, 2.8)
  solid('tree.back', -9, -8, 2.4, 2.4)
  return {
    version: 1, id: 'sunbeam.v1.' + seed, seed,
    spawn: { id: 'south.walk', x: 0, z: 5.4 }, entrance, seats, obstacles,
    actions: [
      { ...entrance, id: 'bloom.enter', kind: 'enter', target: entrance.id, radius: 1.6 },
      ...seats.map(s => ({ ...s, id: s.id + '.sit', kind: 'sit' as const, target: s.id, radius: 1.5 }))
    ]
  }
}
export function walkable(scene: Scene, p: Point) {
  return !!p && typeof p.x === 'number' && typeof p.z === 'number' &&
    p.x >= bounds.left + radius && p.x <= bounds.right - radius &&
    p.z >= bounds.back + radius && p.z <= bounds.front - radius &&
    !scene.obstacles.some(o => Math.abs(p.x-o.x) < o.width/2 + radius &&
      Math.abs(p.z-o.z) < o.depth/2 + radius)
}
// Slide along walls, including when a frame spans more than one thin wall.
export function move(scene: Scene, p: Point, dx: number, dz: number): Point {
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / radius)
  let { x, z } = p
  for (let i = 0; i < steps; i++) {
    if (walkable(scene, { x: x + dx / steps, z })) x += dx / steps
    if (walkable(scene, { x, z: z + dz / steps })) z += dz / steps
  }
  return { x, z }
}
