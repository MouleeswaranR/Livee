import { useEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, Matrix4, PlaneGeometry } from 'three'
import { LOD_COLORS, type PlannedChunk } from '../shared/cityStreaming'
import { ORGANIC_QUARTERS, SUNBEAM_RIVER_SPLINE } from '../shared/organicCity'
import type { Point } from '../shared/scene'

export type StreamDebugSnapshot = {
  pos: Point
  vel: Point
  yaw: number
  aspect: number
  fovDeg: number
  chunkSize: number
  chunks: PlannedChunk[]
  counts: [number, number, number]
  queueLen: number
}

/** Single-draw-call translucent 3D ground tiles coloring every 40 m chunk by its distance LOD. */
export function ChunkLodTiles({ snapshot }: { snapshot: StreamDebugSnapshot | null }) {
  const meshRef = useRef<InstancedMesh>(null)
  const geo = useMemo(() => {
    const g = new PlaneGeometry(1, 1)
    g.rotateX(-Math.PI / 2)
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  const palette = useMemo(() => LOD_COLORS.map(c => new Color(c)), [])
  const maxCount = 260
  useEffect(() => {
    const inst = meshRef.current
    if (!inst || !snapshot) return
    const m = new Matrix4()
    const scale = Math.max(4, snapshot.chunkSize - 1.2)
    const count = Math.min(maxCount, snapshot.chunks.length)
    inst.count = count
    for (let i = 0; i < count; i++) {
      const ch = snapshot.chunks[i]
      m.makeScale(scale, 1, scale).setPosition(ch.mx, 0.09, ch.mz)
      inst.setMatrixAt(i, m)
      inst.setColorAt(i, palette[ch.lod])
    }
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.computeBoundingSphere()
  }, [snapshot, palette])

  if (!snapshot) return null
  return (
    <instancedMesh ref={meshRef} args={[geo, undefined, maxCount]} renderOrder={3} frustumCulled={false}>
      <meshBasicMaterial transparent opacity={0.28} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  )
}

/** Compact top-right LOD chunk radar matching the reference streaming demo. */
export function ChunkRadarHud({ snapshot }: { snapshot: StreamDebugSnapshot | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = canvasRef.current
    if (!cv || !snapshot) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2
    const scale = 0.22 // 150px covers ~680 m diameter
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(34, 24, 30, 0.14)'
    ctx.fillRect(0, 0, W, H)
    for (const ch of snapshot.chunks) {
      ctx.fillStyle = LOD_COLORS[ch.lod]
      const x = cx + (ch.cx * snapshot.chunkSize - snapshot.pos.x) * scale
      const y = cy + (ch.cz * snapshot.chunkSize - snapshot.pos.z) * scale
      const sz = Math.max(2, snapshot.chunkSize * scale - 1)
      ctx.fillRect(x, y, sz, sz)
    }
    // Overlay organic quarter borders & S-curving river over the 40 m streaming index
    ctx.strokeStyle = 'rgba(36, 31, 28, 0.42)'
    ctx.lineWidth = 0.9
    for (const q of ORGANIC_QUARTERS) {
      ctx.beginPath()
      q.polygon.forEach(([px, pz], i) => {
        const sx = cx + (px - snapshot.pos.x) * scale
        const sy = cy + (pz - snapshot.pos.z) * scale
        if (i === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      })
      ctx.closePath()
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(42, 126, 152, 0.85)'
    ctx.lineWidth = 2
    ctx.beginPath()
    SUNBEAM_RIVER_SPLINE.forEach(([px, pz], i) => {
      const sx = cx + (px - snapshot.pos.x) * scale
      const sy = cy + (pz - snapshot.pos.z) * scale
      if (i === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    })
    ctx.stroke()
    const half = Math.atan(Math.tan((snapshot.fovDeg * Math.PI) / 360) * Math.max(0.5, snapshot.aspect))
    const a = -Math.PI / 2 - snapshot.yaw
    ctx.strokeStyle = '#3b1830'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, 56, a - half, a + half)
    ctx.closePath()
    ctx.stroke()
    const sp = Math.hypot(snapshot.vel.x, snapshot.vel.z)
    if (sp > 0.1) {
      ctx.strokeStyle = '#1565c0'
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + (snapshot.vel.x / sp) * 34, cy + (snapshot.vel.z / sp) * 34)
      ctx.stroke()
    }
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#3b1830'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }, [snapshot])

  if (!snapshot) return null
  const [n0, n1, n2] = snapshot.counts
  return (
    <aside
      aria-label="Detail streaming map"
      style={{
        position: 'fixed', right: 12, top: 68, zIndex: 25,
        background: 'rgba(255,246,236,0.93)', color: '#3b1830',
        border: '1px solid rgba(59,24,48,0.22)', borderRadius: 12,
        padding: 8, boxShadow: '0 6px 24px rgba(0,0,0,0.16)', fontSize: 11.5, lineHeight: 1.35,
      }}
    >
      <canvas ref={canvasRef} width={144} height={144} style={{ display: 'block', borderRadius: 8 }} />
      <div style={{ marginTop: 6, fontWeight: 700, display: 'grid', gap: 1 }}>
        <span><span style={{ color: '#2e7d32' }}>●</span> Near (LOD 0): {n0}</span>
        <span><span style={{ color: '#b28704' }}>●</span> Mid (LOD 1): {n1}</span>
        <span><span style={{ color: '#c62828' }}>●</span> Far (LOD 2): {n2}</span>
        <span style={{ fontWeight: 500, opacity: 0.78 }}>Queue: {snapshot.queueLen} · 360° preloaded</span>
      </div>
    </aside>
  )
}
