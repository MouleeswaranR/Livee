import { Box3, Mesh, MeshStandardMaterial, Object3D, Vector3, type Material } from 'three'

export type FadeKind = 'lamp' | 'stairs' | 'overhead'

type TrackedMat = {
  mat: Material & { opacity: number; transparent: boolean; depthWrite: boolean }
  origOpacity: number
  origTransparent: boolean
  origDepthWrite: boolean
}

type FadeEntry = {
  obj: Object3D
  kind: FadeKind
  box: Box3
  center: Vector3
  mats: TrackedMat[]
  opacity: number
  applied: number
}

const cache = new WeakMap<Object3D, { scannedAt: number; seen: WeakSet<Object3D>; entries: FadeEntry[] }>()
const _tmpBox = new Box3()
const _tmpAB = new Vector3()
const _tmpAP = new Vector3()
const _tmpClosest = new Vector3()
const _tmpHit = new Vector3()

function detectKind(obj: Object3D): FadeKind | null {
  const tag = obj.userData?.camFade
  if (tag === 'lamp' || tag === 'stairs' || tag === 'overhead') return tag
  const n = obj.name || ''
  if (/^(Static_)?camFade_stairs/i.test(n)) return 'stairs'
  if (/^(Static_)?camFade_pend/i.test(n)) return 'lamp'
  if (/^(Static_)?camFade_overhead/i.test(n)) return 'overhead'
  return null
}

function collectFadeEntries(root: Object3D, seen: WeakSet<Object3D>, entries: FadeEntry[]) {
  root.updateMatrixWorld(true)

  root.traverse(obj => {
    if (seen.has(obj)) return
    const kind = detectKind(obj)
    if (!kind) return

    const mats: TrackedMat[] = []
    const box = new Box3()
    const seenMat = new Set<Material>()

    // Group everything under a tagged node (or a single named mesh) into ONE fade entry so
    // an entire staircase or hanging lamp fades uniformly together.
    const markSubtree = (node: Object3D) => {
      seen.add(node)
      if (node instanceof Mesh && node.geometry) {
        _tmpBox.setFromObject(node)
        if (!_tmpBox.isEmpty()) box.union(_tmpBox)
        const list = Array.isArray(node.material) ? node.material : [node.material]
        const clonedList = list.map(m => {
          if (!m || !('opacity' in m)) return m
          if (seenMat.has(m)) return m
          const clone = m.clone() as Material & { opacity: number; transparent: boolean; depthWrite: boolean }
          if (clone instanceof MeshStandardMaterial) clone.needsUpdate = true
          seenMat.add(clone)
          mats.push({
            mat: clone,
            origOpacity: clone.opacity,
            origTransparent: clone.transparent,
            origDepthWrite: clone.depthWrite,
          })
          return clone
        })
        node.material = Array.isArray(node.material) ? clonedList : clonedList[0]
      }
      for (const c of node.children) markSubtree(c)
    }

    markSubtree(obj)
    if (!mats.length || box.isEmpty()) return
    const center = box.getCenter(new Vector3())
    entries.push({ obj, kind, box, center, mats, opacity: 1, applied: 1 })
  })
}

function segmentDistanceToPoint(a: Vector3, b: Vector3, p: Vector3): { dist: number; t: number } {
  _tmpAB.subVectors(b, a)
  const lenSq = _tmpAB.lengthSq()
  if (lenSq < 1e-6) return { dist: a.distanceTo(p), t: 0 }
  _tmpAP.subVectors(p, a)
  const t = Math.max(0, Math.min(1, _tmpAP.dot(_tmpAB) / lenSq))
  _tmpClosest.copy(a).addScaledVector(_tmpAB, t)
  return { dist: _tmpClosest.distanceTo(p), t }
}

function segmentHitsBox(a: Vector3, b: Vector3, box: Box3, pad = 0.25): boolean {
  _tmpBox.copy(box).expandByScalar(pad)
  if (_tmpBox.containsPoint(a)) return true
  const len = a.distanceTo(b)
  if (len < 1e-4) return false
  // Fast slab-free check at 6 samples along the sightline segment (exact enough for 1m+ stair/lamp volumes)
  for (let i = 1; i <= 6; i++) {
    _tmpHit.lerpVectors(a, b, i / 7)
    if (_tmpBox.containsPoint(_tmpHit)) return true
  }
  return false
}

/** Universal camera-proximity & sightline occluder fade (works identically across Low, Full, and Ultra).
 * - Hanging lamps & overhead fixtures fade smoothly near the camera or along [camera -> playerHead].
 * - Stairs fade smoothly translucent whenever the camera is behind/near them or looking across them
 *   toward the player, counter, or menu — keeping silhouettes legible at every quality level.
 */
export function updateCameraOccluders(
  roots: readonly Object3D[],
  cameraPos: Vector3,
  playerHead: Vector3,
  lookTarget: Vector3,
  dt: number,
  extraFocus?: Vector3,
) {
  const alpha = 1 - Math.exp(-Math.min(dt, 0.1) * 14)

  const now = performance.now()
  for (const root of roots) {
    let rec = cache.get(root)
    if (!rec) {
      rec = { scannedAt: -Infinity, seen: new WeakSet<Object3D>(), entries: [] }
      cache.set(root, rec)
    }
    if (now - rec.scannedAt > 650) {
      rec.scannedAt = now
      collectFadeEntries(root, rec.seen, rec.entries)
      // Prune entries whose objects were unmounted (e.g. switching graphics tier)
      rec.entries = rec.entries.filter(e => {
        let cur: Object3D | null = e.obj
        while (cur) { if (cur === root) return true; cur = cur.parent }
        return false
      })
    }

    for (const entry of rec.entries) {
      let target = 1.0
      if (entry.kind === 'lamp' || entry.kind === 'overhead') {
        const camDist = entry.box.distanceToPoint(cameraPos)
        const seg = segmentDistanceToPoint(cameraPos, playerHead, entry.center)
        const segLook = segmentDistanceToPoint(cameraPos, lookTarget, entry.center)
        // Also catch hanging lamps suspended in the upper-center frustum between lens & player/wall.
        const dx = lookTarget.x - cameraPos.x, dz = lookTarget.z - cameraPos.z
        const len2 = dx * dx + dz * dz
        const tXZ = len2 > 1e-4 ? Math.max(0, Math.min(1, ((entry.center.x - cameraPos.x) * dx + (entry.center.z - cameraPos.z) * dz) / len2)) : 0
        const dXZ = Math.hypot(entry.center.x - (cameraPos.x + dx * tXZ), entry.center.z - (cameraPos.z + dz * tXZ))
        const frustumLamp = tXZ > 0.02 && tXZ < 0.98 && dXZ < 1.15 && entry.center.y >= cameraPos.y - 1.35 && entry.center.y <= cameraPos.y + 1.35
        if (camDist < 2.8 || frustumLamp || (seg.t > 0.02 && seg.t < 0.96 && seg.dist < 1.2) || (segLook.t > 0.02 && segLook.t < 0.92 && segLook.dist < 1.1)) {
          target = 0.06
        }
      } else if (entry.kind === 'stairs') {
        const camDist = entry.box.distanceToPoint(cameraPos)
        const blocksPlayer = segmentHitsBox(cameraPos, playerHead, entry.box, 0.28)
        const blocksLook = segmentHitsBox(cameraPos, lookTarget, entry.box, 0.32)
        const blocksFocus = extraFocus ? segmentHitsBox(cameraPos, extraFocus, entry.box, 0.35) : false
        // Also fade when camera sits near/under/behind the diagonal stringer looking across toward the room.
        const behindStair = camDist < 3.4 && cameraPos.y < 3.8 && playerHead.y < 2.4
        if (blocksPlayer || blocksLook || blocksFocus || behindStair) {
          target = 0.16
        }
      }

      entry.opacity += (target - entry.opacity) * alpha
      if (Math.abs(entry.opacity - target) < 0.01) entry.opacity = target
      if (Math.abs(entry.opacity - entry.applied) < 0.005) continue
      entry.applied = entry.opacity

      const faded = entry.opacity < 0.985
      for (const tm of entry.mats) {
        const nextTrans = faded ? true : tm.origTransparent
        const changed = tm.mat.transparent !== nextTrans
        tm.mat.opacity = faded ? tm.origOpacity * entry.opacity : tm.origOpacity
        tm.mat.transparent = nextTrans
        tm.mat.depthWrite = faded ? false : tm.origDepthWrite
        if (changed) tm.mat.needsUpdate = true
      }
      if (entry.kind === 'lamp') {
        entry.obj.visible = entry.opacity > 0.09
      }
    }
  }
}
