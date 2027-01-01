import { Quaternion, Vector3, type Object3D } from 'three'
import { getWorldDoors, type WorldDoorSpec } from '../shared/worldManifest.ts'
import { doorLeafToBlock, type BlockTuple } from '../shared/worldCollision.ts'
import type { Point } from '../shared/scene.ts'

export type DoorHandle = {
  spec: WorldDoorSpec
  obj: Object3D
  baseQuat: Quaternion
  angle: number
  vel: number
}

const UP = new Vector3(0, 1, 0)
const tmpQ = new Quaternion()

/** Global door-animation, live angle state, and manual-override state shared across the world. */
const manualOverrides = new Map<string, boolean>()
const liveAngles = new Map<string, number>()

export function toggleDoorsForBuilding(buildingId: string, playerPos?: Point): boolean {
  const doors = getWorldDoors().filter(d => d.buildingId === buildingId)
  if (!doors.length) return false
  const currentlyOpen = doors.every(d => manualOverrides.get(d.id) ?? ((liveAngles.get(d.id) ?? 0) > 0.6))
  const next = !currentlyOpen
  // Never slam a door leaf onto a player standing directly inside the doorway plane.
  if (!next && playerPos) {
    const blocked = doors.some(d => Math.hypot(playerPos.x - d.worldCenterX, playerPos.z - d.worldCenterZ) < 0.85)
    if (blocked) return true
  }
  for (const d of doors) manualOverrides.set(d.id, next)
  return next
}

export function clearDoorOverrides() {
  manualOverrides.clear()
  liveAngles.clear()
}

export function isDoorForcedClosed(doorId: string): boolean {
  return manualOverrides.get(doorId) === false
}

export function findNearbyDoorBuilding(pos: Point, maxDist = 3.6): { id: string; name: string; distance: number; isOpen: boolean } | null {
  let best: { id: string; name: string; distance: number; isOpen: boolean } | null = null
  for (const d of getWorldDoors()) {
    const dist = Math.hypot(pos.x - d.worldCenterX, pos.z - d.worldCenterZ)
    if (dist > maxDist) continue
    if (!best || dist < best.distance) {
      best = {
        id: d.buildingId,
        name: d.buildingName,
        distance: dist,
        isOpen: (liveAngles.get(d.id) ?? 0) > 0.45,
      }
    }
  }
  return best
}

/** Live rotated solid OBB colliders for EVERY shop door leaf (closed, swinging, or open). */
export function getDynamicDoorBlocks(curY = 0): BlockTuple[] {
  if (curY >= 2.65) return []
  const out: BlockTuple[] = []
  for (const d of getWorldDoors()) {
    out.push(doorLeafToBlock({
      worldHingeX: d.worldHingeX,
      worldHingeZ: d.worldHingeZ,
      yaw: d.yaw,
      swingDir: d.swingDir,
      leafWidth: d.leafWidth,
      leafThick: 0.16,
      angle: liveAngles.get(d.id) ?? 0,
    }))
  }
  return out
}

/** Collect every hinged NB_Door_<id> node exported from Blender under a GLTF root. */
export function bindWorldDoors(root: Object3D): DoorHandle[] {
  const specs = getWorldDoors()
  const byId = new Map(specs.map(s => [s.id, s]))
  const handles: DoorHandle[] = []
  root.traverse(obj => {
    if (!obj.name.startsWith('NB_Door_')) return
    const id = obj.name.slice('NB_Door_'.length)
    const spec = byId.get(id)
    if (!spec) return
    const angle = liveAngles.get(id) ?? 0
    const baseQuat = obj.quaternion.clone()
    tmpQ.setFromAxisAngle(UP, spec.swingDir * angle)
    obj.quaternion.copy(baseQuat).multiply(tmpQ)
    handles.push({ spec, obj, baseQuat, angle, vel: 0 })
  })
  return handles
}

/** Smoothly swing every bound door leaf with a critically-damped spring & sync solid live colliders. */
export function stepWorldDoors(handles: DoorHandle[], playerPos: Point | null, dt: number, reduced: boolean): string[] {
  const openBuildings: string[] = []
  const stepDt = Math.min(0.05, Math.max(0.001, dt))
  const stiffness = 62
  const damping = 13.5
  for (const h of handles) {
    const radius = h.spec.triggerRadius ?? 3.6
    const dist = playerPos ? Math.hypot(playerPos.x - h.spec.worldCenterX, playerPos.z - h.spec.worldCenterZ) : Infinity
    const near = dist < radius
    const forced = manualOverrides.get(h.spec.id)
    // Release manual override only once the player leaves the shop apron.
    if (forced !== undefined && dist > 8.5) manualOverrides.delete(h.spec.id)
    const wantOpen = manualOverrides.get(h.spec.id) ?? near
    const target = wantOpen ? (h.spec.openAngle ?? 1.68) : 0
    if (reduced) {
      h.angle = target
      h.vel = 0
    } else {
      const accel = (target - h.angle) * stiffness - h.vel * damping
      h.vel += accel * stepDt
      h.angle = Math.max(0, Math.min((h.spec.openAngle ?? 1.68) + 0.08, h.angle + h.vel * stepDt))
    }
    liveAngles.set(h.spec.id, h.angle)
    tmpQ.setFromAxisAngle(UP, h.spec.swingDir * h.angle)
    h.obj.quaternion.copy(h.baseQuat).multiply(tmpQ)
    if (h.angle > 0.35 && !openBuildings.includes(h.spec.buildingId)) openBuildings.push(h.spec.buildingId)
  }
  return openBuildings
}
