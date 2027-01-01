import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Group, Material, Mesh, type Object3D } from 'three'
import { cityAsset } from './cityAssets'
import { planCityChunks, STREAM_PROFILES, type ChunkLod, type StreamTier } from '../shared/cityStreaming'
import type { District } from '../shared/streets'
import type { Point } from '../shared/scene'

type ChunkManifestEntry = {
  key: string
  cx: number
  cz: number
  mx: number
  mz: number
  quarters: string[]
  hasRiver: boolean
  lod1?: string
  lod2?: string
}

type ChunkManifest = {
  version: number
  chunkSize: number
  count: number
  chunks: ChunkManifestEntry[]
}

type LiveChunk = {
  key: string
  lod: ChunkLod
  cx: number
  cz: number
  mx: number
  mz: number
  obj: Object3D
}

let manifestPromise: Promise<Map<string, ChunkManifestEntry>> | null = null
function loadChunkManifest(): Promise<Map<string, ChunkManifestEntry>> {
  if (!manifestPromise) {
    manifestPromise = fetch(cityAsset('/models/chunks/city_chunks.json'))
      .then(r => (r.ok ? (r.json() as Promise<ChunkManifest>) : Promise.reject(new Error('manifest unavailable'))))
      .then(m => new Map(m.chunks.map(c => [c.key, c])))
      .catch(() => new Map<string, ChunkManifestEntry>())
  }
  return manifestPromise
}

function disposeChunk(obj: Object3D) {
  obj.traverse(node => {
    if (!(node instanceof Mesh)) return
    node.geometry?.dispose()
    const mat = node.material
    if (Array.isArray(mat)) mat.forEach(m => m.dispose())
    else if (mat instanceof Material) mat.dispose()
  })
}

function overlapsLiveDistrict(mx: number, mz: number, loadedDistricts: readonly District[]): boolean {
  for (const d of loadedDistricts) {
    if (Math.abs(mx - d[1]) < 62 && Math.abs(mz - d[2]) < 62) return true
  }
  return false
}

/**
 * Swap-before-destroy runtime streamer for Blender-exported 40 m organic city
 * LOD 1 (mid) & LOD 2 (far skyline) chunks. Only populates chunks outside the
 * already-mounted live hero district GLBs so interiors and collisions never overlap.
 */
export function CityChunkStreamer({
  tier,
  getPlayerPos,
  getYaw,
  loadedDistricts,
}: {
  tier: StreamTier
  getPlayerPos: () => Point
  getYaw: () => number
  loadedDistricts: readonly District[]
}) {
  const { gl } = useThree()
  const rootRef = useRef<Group>(null)
  const loader = useMemo(() => new GLTFLoader(), [])
  const manifestRef = useRef<Map<string, ChunkManifestEntry> | null>(null)
  const liveRef = useRef<Map<string, LiveChunk>>(new Map())
  const inFlightRef = useRef<Set<string>>(new Set())
  const disposedRef = useRef(false)
  const lastPlanRef = useRef({ at: -1, x: Infinity, z: Infinity, tier })
  const lastPosRef = useRef<Point>({ x: 0, z: 0 })
  const districtsRef = useRef(loadedDistricts)
  districtsRef.current = loadedDistricts

  useEffect(() => {
    disposedRef.current = false
    void loadChunkManifest().then(map => {
      if (!disposedRef.current) {
        manifestRef.current = map
        lastPlanRef.current.at = -1
      }
    })
    return () => {
      disposedRef.current = true
      const root = rootRef.current
      for (const ch of liveRef.current.values()) {
        root?.remove(ch.obj)
        disposeChunk(ch.obj)
      }
      liveRef.current.clear()
      inFlightRef.current.clear()
      delete gl.domElement.dataset.streamedChunks
      delete gl.domElement.dataset.streamedLods
    }
  }, [gl])

  useFrame((_, dt) => {
    const map = manifestRef.current
    const root = rootRef.current
    if (!map || !root || !map.size) return

    const pos = getPlayerPos()
    const profile = STREAM_PROFILES[tier]
    const now = performance.now() * 0.001
    const last = lastPlanRef.current
    if (last.tier === tier && now - last.at < 0.25 && Math.hypot(pos.x - last.x, pos.z - last.z) < 3) return

    const safeDt = Math.max(0.016, Math.min(0.25, dt))
    const vel = { x: (pos.x - lastPosRef.current.x) / safeDt, z: (pos.z - lastPosRef.current.z) / safeDt }
    lastPosRef.current = { x: pos.x, z: pos.z }
    lastPlanRef.current = { at: now, x: pos.x, z: pos.z, tier }

    const loadedLods = new Map<string, ChunkLod>()
    for (const [k, ch] of liveRef.current) loadedLods.set(k, ch.lod)

    const vh = gl.domElement.clientHeight || 720
    const aspect = (gl.domElement.clientWidth || 1280) / Math.max(1, vh)
    const plan = planCityChunks({ pos, vel, yaw: getYaw(), viewportHeight: vh, fovDeg: 50, aspect }, loadedLods, profile)

    // Remove chunks covered by a newly mounted live district OR past drop radius
    for (const [k, ch] of liveRef.current) {
      if (plan.dropKeys.includes(k) || overlapsLiveDistrict(ch.mx, ch.mz, districtsRef.current)) {
        root.remove(ch.obj)
        disposeChunk(ch.obj)
        liveRef.current.delete(k)
      }
    }

    // Queue up to 3 concurrent chunk fetches prioritized by frustum & velocity lead
    const maxInFlight = tier === 'low' ? 2 : 4
    for (const job of plan.queue) {
      if (inFlightRef.current.size >= maxInFlight) break
      const entry = map.get(job.key)
      if (!entry) continue
      if (overlapsLiveDistrict(entry.mx, entry.mz, districtsRef.current)) continue
      const targetLod: 1 | 2 = job.lod === 0 ? 1 : job.lod
      const cur = liveRef.current.get(job.key)
      if (cur && cur.lod === targetLod) continue
      const url = targetLod === 1 ? entry.lod1 : entry.lod2
      if (!url) continue
      const flightKey = `${job.key}:${targetLod}`
      if (inFlightRef.current.has(flightKey)) continue

      inFlightRef.current.add(flightKey)
      loader.load(
        cityAsset(url),
        gltf => {
          inFlightRef.current.delete(flightKey)
          if (disposedRef.current || !rootRef.current) {
            disposeChunk(gltf.scene)
            return
          }
          if (overlapsLiveDistrict(entry.mx, entry.mz, districtsRef.current)) {
            disposeChunk(gltf.scene)
            return
          }
          const obj = gltf.scene
          obj.position.set(entry.mx, -0.04, entry.mz)
          obj.traverse(n => {
            if (n instanceof Mesh) {
              n.castShadow = false
              n.receiveShadow = targetLod === 1
            }
          })
          // Swap-before-destroy: mount new chunk FIRST so zero gaps appear!
          rootRef.current.add(obj)
          const old = liveRef.current.get(job.key)
          liveRef.current.set(job.key, { key: job.key, lod: targetLod, cx: entry.cx, cz: entry.cz, mx: entry.mx, mz: entry.mz, obj })
          if (old) {
            requestAnimationFrame(() => {
              rootRef.current?.remove(old.obj)
              disposeChunk(old.obj)
            })
          }
          let l1 = 0, l2 = 0
          for (const c of liveRef.current.values()) { if (c.lod === 1) l1++; else l2++ }
          gl.domElement.dataset.streamedChunks = String(liveRef.current.size)
          gl.domElement.dataset.streamedLods = `${l1},${l2}`
        },
        undefined,
        () => { inFlightRef.current.delete(flightKey) }
      )
    }

    let l1 = 0, l2 = 0
    for (const c of liveRef.current.values()) { if (c.lod === 1) l1++; else l2++ }
    gl.domElement.dataset.streamedChunks = String(liveRef.current.size)
    gl.domElement.dataset.streamedLods = `${l1},${l2}`
  })

  return <group ref={rootRef} name="OrganicCityChunks" />
}
