import {cityAsset} from './cityAssets.ts'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide,
  Euler, InstancedMesh, Matrix4, MeshStandardMaterial, RepeatWrapping,
  SRGBColorSpace, ShaderMaterial, TextureLoader, Vector3
} from 'three'
import { controls } from './controls.ts'
import { useVisit } from './session'
import { districts } from '../shared/streets'
import { isBlockedByOrganicInfra } from '../shared/organicCity'

function seeded(n: number) {
  let s = n >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const texLoader = new TextureLoader()
let grassAtlasCache: { diff: ReturnType<TextureLoader['load']>; alpha: ReturnType<TextureLoader['load']> } | null = null
let turfCache: { map: CanvasTexture; roughnessMap: CanvasTexture } | null = null

function getGrassAtlas() {
  if (grassAtlasCache) return grassAtlasCache
  const diff = texLoader.load(cityAsset('/textures/grass/grass_bermuda_01_diff_1k.jpg'), () => {
    diff.needsUpdate = true
    controls.redraw()
  })
  diff.colorSpace = SRGBColorSpace
  const alpha = texLoader.load('/textures/grass/grass_bermuda_01_alpha_1k.png', () => {
    alpha.needsUpdate = true
    controls.redraw()
  })
  grassAtlasCache = { diff, alpha }
  return grassAtlasCache
}

/** Seamless Bermuda-inspired lush green turf texture (warm olive roots, sunlit emerald blades). */
export function getBermudaTurfMaps() {
  if (turfCache) return turfCache
  const S = 256, r = seeded(4041)
  const cA = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, rg = cR.getContext('2d')!
  a.fillStyle = '#4e732b'
  a.fillRect(0, 0, S, S)
  rg.fillStyle = '#dadada'
  rg.fillRect(0, 0, S, S)
  // Soft dappled meadow patches mimicking dense creeping Bermuda mats
  for (let i = 0; i < 85; i++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 44
    a.fillStyle = i % 3 === 0 ? 'rgba(128,166,64,0.22)' : i % 3 === 1 ? 'rgba(56,88,30,0.22)' : 'rgba(104,142,50,0.18)'
    a.beginPath(); a.arc(x, y, rad, 0, Math.PI * 2); a.fill()
  }
  // Thousands of fine crisscrossing creeping grass blades matching grass_bermuda_01 hues
  const palette = ['#3d5c20', '#4f762b', '#628d34', '#7aa640', '#92ba50', '#989a4a']
  for (let i = 0; i < 900; i++) {
    const x = r() * S, y = r() * S
    const ang = r() * Math.PI * 2
    const len = 7 + r() * 14
    const col = palette[Math.floor(Math.pow(r(), 0.85) * palette.length)]
    a.strokeStyle = col
    a.lineWidth = 1.2 + r() * 1.4
    a.beginPath()
    a.moveTo(x, y)
    a.quadraticCurveTo(x + Math.cos(ang + 0.35) * len * 0.5, y + Math.sin(ang + 0.35) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len)
    a.stroke()
    const rv = 175 + Math.floor(r() * 65)
    rg.strokeStyle = `rgb(${rv},${rv},${rv})`
    rg.lineWidth = 1.4
    rg.beginPath(); rg.moveTo(x, y); rg.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); rg.stroke()
  }
  const map = new CanvasTexture(cA)
  map.colorSpace = SRGBColorSpace
  const roughnessMap = new CanvasTexture(cR)
  for (const t of [map, roughnessMap]) {
    t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = 4
  }
  turfCache = { map, roughnessMap }
  return turfCache
}

export function createBermudaTurfMaterial(widthMeters: number, depthMeters: number, tint = '#f4fae6') {
  const base = getBermudaTurfMaps()
  const tile = 6.5
  const map = base.map.clone()
  const roughnessMap = base.roughnessMap.clone()
  for (const t of [map, roughnessMap]) {
    t.wrapS = t.wrapT = RepeatWrapping
    t.repeat.set(Math.max(1, widthMeters / tile), Math.max(1, depthMeters / tile))
    t.anisotropy = 4
    t.needsUpdate = true
  }
  return new MeshStandardMaterial({ map, roughnessMap, roughness: 0.92, metalness: 0.0, color: new Color(tint) })
}

/** Upgrade GLTF grass materials (`DE_grass_lush`, `DE_grass_meadow`) with Bermuda-inspired turf. */
export function upgradeGrassMaterial(mat: MeshStandardMaterial) {
  const key = (mat.name || '').toLowerCase()
  if (!key.includes('grass_lush') && !key.includes('grass_meadow')) return false
  const base = getBermudaTurfMaps()
  mat.map = base.map
  mat.roughnessMap = base.roughnessMap
  mat.roughness = 0.92
  mat.color = new Color(key.includes('meadow') ? '#e8f4d0' : '#f2fae4')
  mat.needsUpdate = true
  return true
}

// Build a lush 3-card crossed Bermuda tuft geometry slicing the two green fan sprites from Poly Haven's atlas.
function buildBermudaTuftGeo() {
  const positions: number[] = []
  const uvs: number[] = []
  const heights: number[] = []
  const indices: number[] = []
  // Three-JS UV origin is bottom-left; image middle-row tufts live around y=[0.35..0.55] -> v=[0.45..0.65].
  const cards: { yaw: number; tilt: number; w: number; h: number; u0: number; u1: number; v0: number; v1: number }[] = [
    { yaw: 0, tilt: 0.1, w: 0.95, h: 0.56, u0: 0.515, u1: 0.725, v0: 0.44, v1: 0.65 },
    { yaw: Math.PI / 3, tilt: -0.1, w: 0.9, h: 0.48, u0: 0.265, u1: 0.465, v0: 0.45, v1: 0.62 },
    { yaw: (2 * Math.PI) / 3, tilt: 0.08, w: 0.85, h: 0.44, u0: 0.04, u1: 0.205, v0: 0.44, v1: 0.6 }
  ]
  const tmp = new Vector3()
  const e = new Euler()
  let vBase = 0
  for (const c of cards) {
    e.set(c.tilt, c.yaw, 0)
    const hw = c.w * 0.5
    const verts: [number, number, number, number, number, number][] = [
      [-hw, 0, 0, c.u0, c.v0, 0],
      [hw, 0, 0, c.u1, c.v0, 0],
      [hw, c.h, 0, c.u1, c.v1, 1],
      [-hw, c.h, 0, c.u0, c.v1, 1]
    ]
    for (const [vx, vy, vz, u, v, hWeight] of verts) {
      tmp.set(vx, vy, vz).applyEuler(e)
      positions.push(tmp.x, tmp.y, tmp.z)
      uvs.push(u, v)
      heights.push(hWeight)
    }
    indices.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3)
    vBase += 4
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geo.setAttribute('aHeight', new BufferAttribute(new Float32Array(heights), 1))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

type TuftSpot = { x: number; y: number; z: number; s: number; ry: number; tint: string }

function districtGrassSpots(id: string): TuftSpot[] {
  const r = seeded(id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 701))
  const out: TuftSpot[] = []
  const greens = ['#7fb548', '#6da13a', '#96c456', '#5e9234', '#86ba4e']
  const push = (x: number, y: number, z: number, s = 0.85 + r() * 0.65) => {
    out.push({ x, y, z, s, ry: r() * Math.PI * 2, tint: greens[Math.floor(r() * greens.length)] })
  }

  switch (id) {
    case 'd04_nature':
      // Lush meadow ring around the lake and bamboo hills, keeping the wooden bridge clear.
      for (let i = 0; i < 420; i++) {
        const a = r() * Math.PI * 2
        const rad = 19.2 + r() * 32
        const x = Math.sin(a) * rad
        const z = 4 + Math.cos(a) * rad
        if (Math.abs(x) < 10.5 && z > 15.5 && z < 20.5) continue
        if (Math.abs(x + 28) < 6 && Math.abs(z + 12) < 5) continue
        if (Math.abs(x) < 5 && z < -18 && z > -26) continue
        push(x, 0, z, 0.9 + r() * 0.9)
      }
      break
    case 'd12_fantasy':
      // Floating Island crown around the castle path & western Magic Forest grass.
      for (let i = 0; i < 190; i++) {
        const a = r() * Math.PI * 2
        const rad = 6 + r() * 14
        const x = Math.sin(a) * rad
        const z = Math.cos(a) * rad
        if (Math.abs(x) < 3.6 && z > 2) continue
        push(x, 3.78, z, 0.85 + r() * 0.75)
      }
      for (let i = 0; i < 85; i++) {
        push(-46 + r() * 22, 0.01, -36 + r() * 72, 0.95 + r() * 0.85)
      }
      break
    case 'd09_romantic':
      // Soft Bermuda tufts ringing Wedding Island's lawn around the stone pavilion.
      for (let i = 0; i < 190; i++) {
        const a = r() * Math.PI * 2
        const rad = 9.0 + r() * 13.0
        const x = Math.sin(a) * rad
        const z = -12 + Math.cos(a) * rad
        if (Math.abs(x) < 4.2 && z > -2) continue
        push(x, 0.98, z, 0.8 + r() * 0.7)
      }
      break
    case 'd11_community':
      // Pet Shelter Square planter beds + side avenue planter beds.
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const z = 1 + i * 5, x = -28 + s * (9 + i * 0.64)
          for (let k = 0; k < 10; k++) {
            const a = r() * Math.PI * 2, rad = 0.55 + r() * 1.05
            push(x + Math.sin(a) * rad, 0.48, z + Math.cos(a) * rad, 0.62 + r() * 0.42)
          }
        }
        for (let i = 0; i < 10; i++) {
          const z = i * 8 - 33
          if (isBlockedByOrganicInfra(0 + s * 47, -112 + z, 2.4, true)) continue
          for (let k = 0; k < 4; k++) push(s * 47 + (r() - 0.5) * 2.6, 0.95, z + (r() - 0.5) * 4.8, 0.62 + r() * 0.35)
        }
      }
      break
    case 'd03_entertainment':
    case 'd06_educational':
    case 'd07_business':
    case 'd08_creative': {
      const dd = districts.find(e => e[0] === id)
      const ox = dd ? dd[1] : 0, oz = dd ? dd[2] : 0
      for (const s of [-1, 1]) {
        for (let i = 0; i < 10; i++) {
          const z = i * 8 - 33
          if (isBlockedByOrganicInfra(ox + s * 47, oz + z, 2.4, true)) continue
          for (let k = 0; k < 5; k++) push(s * 47 + (r() - 0.5) * 2.7, 0.95, z + (r() - 0.5) * 5.0, 0.65 + r() * 0.38)
        }
      }
      break
    }
    case 'd01_central':
      // Keep central cobblestone clean; grass lives in parks, island lawns, and raised planter beds.
      break
    case 'd02_residential':
      // Lawn borders flanking Sunset Terrace and Meadow Court.
      for (let i = 0; i < 95; i++) {
        const side = i % 2 === 0 ? -1 : 1
        push(side * (38 + r() * 14), 0.01, -18 + r() * 34, 0.78 + r() * 0.6)
      }
      break
  }
  return out
}

export function BermudaGrassTufts({ id, low }: { id: string; low: boolean }) {
  const spots = useMemo(() => (low ? [] : districtGrassSpots(id)), [id, low])
  const geo = useMemo(buildBermudaTuftGeo, [])
  const atlas = useMemo(getGrassAtlas, [])
  const mat = useMemo(() => new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      uDiff: { value: atlas.diff },
      uAlpha: { value: atlas.alpha },
      uTime: { value: 0 },
      uSunDir: { value: new Vector3(-0.48, 0.38, -0.8).normalize() }
    },
    vertexShader: `
      attribute float aHeight;
      uniform float uTime;
      varying vec2 vUv;
      varying float vH;
      varying vec3 vColor;
      void main() {
        vUv = uv;
        vH = aHeight;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.49, 0.71, 0.28);
        #endif
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float phase = wp.x * 0.52 + wp.z * 0.44;
        float sway = (sin(uTime * 1.65 + phase) * 0.11 + sin(uTime * 3.1 + phase * 1.7) * 0.035) * aHeight * aHeight;
        wp.x += sway;
        wp.z += sway * 0.55;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uDiff;
      uniform sampler2D uAlpha;
      varying vec2 vUv;
      varying float vH;
      varying vec3 vColor;
      void main() {
        float a = texture2D(uAlpha, vUv).r;
        if (a < 0.36) discard;
        // Brighten Poly Haven Bermuda leaf detail into sunny, lush emerald-olive tones matching turf.
        vec3 leafDetail = clamp(texture2D(uDiff, vUv).rgb * 2.6, 0.0, 1.0);
        vec3 lush = mix(vColor * 0.78, vColor * 1.24, vH);
        vec3 col = mix(lush, lush * (0.65 + 0.55 * leafDetail), 0.62);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  }), [atlas])

  const meshRef = useRef<InstancedMesh>(null)
  const reduced = useVisit(s => s.reduced)

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh || !spots.length) return
    const m = new Matrix4()
    const e = new Euler()
    const pos = new Vector3()
    const scale = new Vector3()
    const col = new Color()
    spots.forEach((sp, i) => {
      e.set(0, sp.ry, 0)
      pos.set(sp.x, sp.y, sp.z)
      scale.set(sp.s, sp.s * 0.92, sp.s)
      m.makeRotationFromEuler(e).setPosition(pos).scale(scale)
      mesh.setMatrixAt(i, m)
      col.set(sp.tint)
      mesh.setColorAt(i, col)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [spots])

  useFrame(({ clock }) => {
    if (!reduced) mat.uniforms.uTime.value = clock.elapsedTime
  })

  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])

  if (low || !spots.length) return null
  return <instancedMesh ref={meshRef} args={[geo, mat, spots.length]} frustumCulled={false} />
}
