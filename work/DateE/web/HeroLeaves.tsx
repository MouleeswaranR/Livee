import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Euler, Float32BufferAttribute,
  type Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshDepthMaterial,
  MeshStandardMaterial, type Object3D, type Plane, Quaternion, RGBADepthPacking, SRGBColorSpace, Vector3
} from 'three'
import { registerStaticFilter } from './canopies'
import { daylight, type Daylight } from './daylight'
import {
  getOakSprigTex, getPottedBlossomSprigTex, getPottedFoliageSprigTex,
  getSakuraSprigTex, getTrailingIvySprigTex
} from './PetShelterRealism'
import { useVisit } from './session'
import { isInsideBuildingVolume } from '../shared/worldManifest'

type SprigData = {
  species: 'oak' | 'sakura'
  height: number
  crownCenter: [number, number, number]
  // [gx, gy, gz, yaw, pitch, roll, scale, nx, ny, nz, phase, ao, weight]
  sprigs: number[][]
}

type Placement = [number, number, number, number, number] // x, y, z, rotY, scale

// Exact canonical D01 positions from build_phase2_central_flagship.py (Blender -> glTF: (x, z, -y))
const OAK_PLACES: Placement[] = [
  [-10.2, 0, -8.8, 0.4, 1.02],
  [-15.5, 0, 10.0, 2.1, 0.96],
]
const SAKURA_PLACES: Placement[] = [
  [-9.4, 0, 3.6, 0.2, 1.0],
  [10.5, 0, -0.7, 1.9, 1.04],
  [11.2, 0, -8.2, 3.7, 0.96],
  [16.5, 0, 9.8, 5.0, 0.98],
]

function seeded(n: number) {
  let s = n >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const barkCache: Record<string, CanvasTexture> = {}

/** High-resolution 512×512 fissured bark diffuse + bump texture (matches Ultra foliage). */
function getBarkMaps() {
  if (barkCache.barkHeroD) return { map: barkCache.barkHeroD, bumpMap: barkCache.barkHeroB }
  const S = 512
  const cD = document.createElement('canvas'); cD.width = cD.height = S
  const cB = document.createElement('canvas'); cB.width = cB.height = S
  const d = cD.getContext('2d')!, b = cB.getContext('2d')!
  const r = seeded(7104)
  d.fillStyle = '#5a4337'; d.fillRect(0, 0, S, S)
  b.fillStyle = '#707070'; b.fillRect(0, 0, S, S)
  for (let i = 0; i < 420; i++) {
    const x = r() * S, y = r() * S, h = 28 + r() * 140, w = 2 + r() * 6
    const light = i % 3 === 0
    d.strokeStyle = light ? 'rgba(130,104,88,0.28)' : 'rgba(34,22,17,0.34)'
    b.strokeStyle = light ? 'rgba(220,220,220,0.35)' : 'rgba(25,25,25,0.42)'
    d.lineWidth = b.lineWidth = w
    for (const dy of [0, -S]) {
      d.beginPath(); d.moveTo(x, y + dy)
      d.bezierCurveTo(x + (r() - 0.5) * 14, y + dy + h * 0.35, x + (r() - 0.5) * 14, y + dy + h * 0.7, x, y + dy + h)
      d.stroke()
      b.beginPath(); b.moveTo(x, y + dy)
      b.bezierCurveTo(x + (r() - 0.5) * 14, y + dy + h * 0.35, x + (r() - 0.5) * 14, y + dy + h * 0.7, x, y + dy + h)
      b.stroke()
    }
  }
  const map = new CanvasTexture(cD); map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = 1000; map.anisotropy = 8
  const bumpMap = new CanvasTexture(cB); bumpMap.wrapS = bumpMap.wrapT = 1000; bumpMap.anisotropy = 4
  barkCache.barkHeroD = map; barkCache.barkHeroB = bumpMap
  return { map, bumpMap }
}

/** Curved crossed leaf-sprig mesh (two gently arched intersecting quads — full 3D volume from every angle). */
function buildSprigGeometry(): BufferGeometry {
  const pos: number[] = []
  const norm: number[] = []
  const uvs: number[] = []
  const idx: number[] = []
  for (let p = 0; p < 2; p++) {
    const yaw = p === 0 ? -0.42 : 1.15
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const base = pos.length / 3
    for (let j = 0; j <= 2; j++) {
      const v = j / 2
      const y = (v - 0.36) * 1.18
      const arch = Math.sin(v * Math.PI) * 0.16
      for (let i = 0; i <= 2; i++) {
        const u = i / 2
        const x = (u - 0.5) * 1.24
        const cup = -Math.abs(u - 0.5) * 0.24
        const z = arch + cup
        pos.push(x * cy + z * sy, y, -x * sy + z * cy)
        norm.push(sy * 0.4, 0.85, cy * 0.4)
        uvs.push(u, v)
      }
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const a = base + j * 3 + i
        idx.push(a, a + 1, a + 4, a, a + 4, a + 3)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(norm, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  return g
}

function makeLivingFoliageMaterials(species: 'oak' | 'sakura', timeUniform: { value: number }, sunUniform: { value: Vector3 }, sunColUniform: { value: Color }) {
  const map = species === 'sakura' ? getSakuraSprigTex() : getOakSprigTex()
  const sub = species === 'sakura' ? new Color('#ff9cb4') : new Color('#a6d448')
  const windChunk = `
    float wPhase = aWind.x;
    float wAo = aWind.y;
    float wWeight = aWind.z;
    float tLean = sin(uTime * 0.62) * 0.055 * wWeight * wWeight;
    float bSway = sin(uTime * 1.48 + wPhase) * 0.095 * wWeight + cos(uTime * 1.12 + wPhase * 0.7) * 0.04 * wWeight;
    float tip = uv.y;
    float flutter = sin(uTime * 3.75 + wPhase * 2.9 + position.x * 5.2 + position.y * 4.1) * 0.045 * tip;
    transformed.x += (tLean + bSway + flutter);
    transformed.z += (tLean * 0.5 + bSway * 0.62 - flutter * 0.55);
    transformed.y += sin(uTime * 2.6 + wPhase * 1.7 + uv.x * 3.2) * 0.024 * tip;
  `

  const mat = new MeshStandardMaterial({
    map,
    alphaTest: 0.36,
    side: DoubleSide,
    roughness: species === 'sakura' ? 0.62 : 0.68,
    metalness: 0.0,
    envMapIntensity: 0.78,
  })
  mat.customProgramCacheKey = () => `hero-leaf-v2-${species}`
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = timeUniform
    shader.uniforms.uSunDir = sunUniform
    shader.uniforms.uSunCol = sunColUniform
    shader.uniforms.uSub = { value: sub }
    shader.vertexShader = `
      attribute vec3 aWind;
      attribute vec3 aCrownNorm;
      uniform float uTime;
      varying float vCrownAo;
      varying vec3 vCrownN;
      varying vec3 vLeafWorldPos;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${windChunk}\nvCrownAo = wAo;\nvCrownN = normalize(aCrownNorm);`
    )
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>\nvLeafWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`
    )
    shader.fragmentShader = `
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uSub;
      varying float vCrownAo;
      varying vec3 vCrownN;
      varying vec3 vLeafWorldPos;
    ` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      vec3 crownViewN = normalize((viewMatrix * vec4(vCrownN, 0.0)).xyz);
      normal = normalize(mix(normal, crownViewN, 0.68));`
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `vec3 vDir = normalize(cameraPosition - vLeafWorldPos);
      float backlit = pow(clamp(dot(-vDir, uSunDir), 0.0, 1.0), 2.8);
      gl_FragColor.rgb = gl_FragColor.rgb * mix(0.56, 1.06, vCrownAo) + uSub * uSunCol * backlit * 0.24;
      #include <dithering_fragment>`
    )
  }

  const depthMat = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map, alphaTest: 0.42, side: DoubleSide })
  depthMat.customProgramCacheKey = () => `hero-leaf-depth-v2-${species}`
  depthMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = timeUniform
    shader.vertexShader = `
      attribute vec3 aWind;
      uniform float uTime;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${windChunk}`
    )
  }

  return { mat, depthMat }
}

const LEGACY_TREE_SPOTS: [number, number][] = [
  [-9.4, 3.6], [10.5, -0.7], [-10.2, -8.8], [11.2, -8.2], [-15.5, 10.0], [16.5, 9.8]
]

/** Strip the 6 legacy low-poly oak/sakura blobs & trunks via the shared filter registry so
 * PlazaSurroundings / PlazaNeighbors never restore static unmovable foliage underneath HeroLeaves. */
function filterLegacyTreeMeshes(root: Object3D): () => void {
  return registerStaticFilter(
    root,
    'heroLeaves',
    (n, mx, my, mz) => {
      if (!/^Static_DE_(foliage_oak_|sakura_)/.test(n)) return false
      if (my <= 1.25) return false
      for (const [tx, tz] of LEGACY_TREE_SPOTS) {
        if (Math.hypot(mx - tx, mz - tz) < 4.9) return true
      }
      return false
    },
    /^Static_DE_bark_(oak|sakura)$/
  )
}

function HeroSpeciesGroup({
  species, places, timeMode, clearance, onLoaded
}: {
  species: 'oak' | 'sakura'
  places: Placement[]
  timeMode: Daylight
  clearance?: Plane
  onLoaded: () => void
}) {
  const gltf = useLoader(GLTFLoader, `/models/vegetation/hero_${species}.glb`)
  const reduced = useVisit(s => s.reduced)
  const timeUniform = useRef({ value: 0 })
  const sunUniform = useRef({ value: new Vector3(-0.6, 0.42, 0.35).normalize() })
  const sunColUniform = useRef({ value: new Color('#ffd29a') })
  const meshRef = useRef<InstancedMesh | null>(null)
  const grpRef = useRef<Group>(null!)
  const { invalidate } = useThree()

  useEffect(() => {
    const sky = daylight[timeMode]
    const [dx, dy, dz] = sky.direction
    sunUniform.current.value.set(dx, dy, dz).normalize()
    sunColUniform.current.value.set(sky.key)
  }, [timeMode])

  const barkMaps = useMemo(getBarkMaps, [])
  const woodInstances = useMemo(() => {
    return places.map(([x, y, z, rotY, sc], i) => {
      const clone = gltf.scene.clone(true)
      clone.position.set(x, y, z)
      clone.rotation.y = rotY
      clone.scale.setScalar(sc)
      clone.traverse(o => {
        if (o instanceof Mesh) {
          clone.updateWorldMatrix(true, true)
          o.updateWorldMatrix(true, false)
          const srcGeo = o.geometry as BufferGeometry
          const pos = srcGeo.getAttribute('position')
          const srcIdx = srcGeo.getIndex()
          if (pos && srcIdx) {
            const a = new Vector3(), b = new Vector3(), c = new Vector3(), mid = new Vector3()
            const kept: number[] = []
            for (let t = 0; t < srcIdx.count; t += 3) {
              const i0 = srcIdx.getX(t), i1 = srcIdx.getX(t + 1), i2 = srcIdx.getX(t + 2)
              a.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld)
              b.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld)
              c.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld)
              mid.addVectors(a, b).add(c).multiplyScalar(1 / 3)
              if (!isInsideBuildingVolume(mid.x, mid.y, mid.z, 0.20)) kept.push(i0, i1, i2)
            }
            if (kept.length !== srcIdx.count) {
              const trimmed = srcGeo.clone()
              trimmed.setIndex(kept)
              o.geometry = trimmed
            }
          }
          o.castShadow = true
          o.receiveShadow = true
          const mat = new MeshStandardMaterial({
            color: species === 'sakura' ? '#7a5b54' : '#8d6c53',
            map: barkMaps.map,
            bumpMap: barkMaps.bumpMap,
            bumpScale: 0.045,
            roughness: 0.90,
            metalness: 0.0,
            clippingPlanes: clearance ? [clearance] : null,
          })
          o.material = mat
          o.name = `HeroBark_${species}_${i}`
        }
      })
      return clone
    })
  }, [gltf, places, species, barkMaps, clearance])

  const { mat, depthMat } = useMemo(
    () => makeLivingFoliageMaterials(species, timeUniform.current, sunUniform.current, sunColUniform.current),
    [species]
  )
  useEffect(() => {
    mat.clippingPlanes = clearance ? [clearance] : null
    mat.needsUpdate = true
  }, [mat, clearance])
  const sprigGeo = useMemo(buildSprigGeometry, [])

  useEffect(() => {
    let cancelled = false
    fetch(`/models/vegetation/hero_${species}_sprigs.json`)
      .then(r => r.json() as Promise<SprigData>)
      .then(data => {
        if (cancelled) return
        const maxTotal = data.sprigs.length * places.length
        const geo = sprigGeo.clone()
        const windArr = new Float32Array(maxTotal * 3)
        const normArr = new Float32Array(maxTotal * 3)
        const matrices: Matrix4[] = []
        const m = new Matrix4()
        const q = new Quaternion()
        const e = new Euler()
        const vPos = new Vector3()
        const vSc = new Vector3()
        const treeM = new Matrix4()
        const treeQ = new Quaternion()
        const treeN = new Vector3()
        let idx = 0

        for (let pi = 0; pi < places.length; pi++) {
          const [tx, ty, tz, tRotY, tSc] = places[pi]
          treeQ.setFromEuler(new Euler(0, tRotY, 0))
          treeM.compose(new Vector3(tx, ty, tz), treeQ, new Vector3(tSc, tSc, tSc))
          for (const s of data.sprigs) {
            const [gx, gy, gz, yaw, pitch, roll, sc, nx, ny, nz, phase, ao, weight] = s
            e.set(pitch, yaw, roll, 'YXZ')
            q.setFromEuler(e)
            vPos.set(gx, gy, gz)
            vSc.setScalar(species === 'oak' ? sc * 1.18 : sc * 1.06)
            m.compose(vPos, q, vSc)
            m.premultiply(treeM)
            if (isInsideBuildingVolume(m.elements[12], m.elements[13], m.elements[14], 0.90)) continue
            matrices.push(m.clone())

            treeN.set(nx, ny, nz).applyQuaternion(treeQ).normalize()
            normArr[idx * 3] = treeN.x
            normArr[idx * 3 + 1] = treeN.y
            normArr[idx * 3 + 2] = treeN.z

            windArr[idx * 3] = phase + pi * 2.13
            windArr[idx * 3 + 1] = ao
            windArr[idx * 3 + 2] = weight
            idx++
          }
        }
        const inst = new InstancedMesh(geo, mat, idx)
        inst.customDepthMaterial = depthMat
        inst.castShadow = true
        inst.receiveShadow = true
        inst.frustumCulled = false
        inst.name = `HeroLeaves_${species}`
        for (let i = 0; i < idx; i++) inst.setMatrixAt(i, matrices[i])
        geo.setAttribute('aWind', new InstancedBufferAttribute(windArr.subarray(0, idx * 3), 3))
        geo.setAttribute('aCrownNorm', new InstancedBufferAttribute(normArr.subarray(0, idx * 3), 3))
        inst.instanceMatrix.needsUpdate = true
        meshRef.current = inst
        if (grpRef.current) grpRef.current.add(inst)
        onLoaded()
        invalidate()
      })
      .catch(() => { onLoaded() })
    return () => {
      cancelled = true
      if (meshRef.current) {
        meshRef.current.parent?.remove(meshRef.current)
        meshRef.current.geometry.dispose()
        meshRef.current.dispose()
        meshRef.current = null
      }
    }
  }, [species, places, sprigGeo, mat, depthMat, onLoaded, invalidate])

  useEffect(() => () => {
    woodInstances.forEach(w => w.traverse(o => { if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) o.material.dispose() }))
    mat.dispose()
    depthMat.dispose()
    sprigGeo.dispose()
  }, [woodInstances, mat, depthMat, sprigGeo])

  useFrame(({ clock }) => {
    timeUniform.current.value = reduced ? 0 : clock.elapsedTime
  })

  return (
    <group ref={grpRef}>
      {woodInstances.map((obj, i) => <primitive key={i} object={obj} />)}
    </group>
  )
}

/** Full-graphics foliage using the Ultra oak & sakura twig sprig cards, wind shader, and shadows. */
export function HeroLeaves({
  time, baseRoot, clearance, onReady
}: {
  time: Daylight
  baseRoot?: Object3D
  clearance?: Plane
  onReady?: () => void
}) {
  const readyCount = useRef(0)
  const markReady = useMemo(() => () => {
    readyCount.current++
    if (readyCount.current >= 2) onReady?.()
  }, [onReady])

  useEffect(() => {
    if (!baseRoot) return
    return filterLegacyTreeMeshes(baseRoot)
  }, [baseRoot])

  return (
    <>
      <HeroSpeciesGroup species="oak" places={OAK_PLACES} timeMode={time} clearance={clearance} onLoaded={markReady} />
      <HeroSpeciesGroup species="sakura" places={SAKURA_PLACES} timeMode={time} clearance={clearance} onLoaded={markReady} />
      <HeroPottedLeaves time={time} clearance={clearance} />
    </>
  )
}

// ===== ULTRA MOVING POTTED-PLANT LEAF SPRIGS, BLOSSOMS & TRAILING IVY =====
// Used in Full graphics (Web & Desktop) AND Ultra graphics (Desktop) via HeroLeaves.tsx + PetShelterRealism.tsx only.

type PotPlacement = [number, number, number, number, number] // x, y, z, scale, yaw

function localToWorldPot(ox: number, oz: number, ry: number, lx: number, y: number, lz: number, sc: number): PotPlacement {
  const c = Math.cos(ry), s = Math.sin(ry)
  return [ox + lx * c + lz * s, y, oz - lx * s + lz * c, sc, ry]
}

const PLAZA_URN_BASE: PotPlacement[] = [
  [-4.5, 0.72, 13.5, 0.86, 0.3],
  [4.5, 0.72, 13.5, 0.86, 1.4],
  [-2.6, 0.72, -2.6, 0.86, 2.2],
  [7.6, 0.72, -3.8, 0.86, 3.6],
]
const PLAZA_URN_ULTRA_EXTRA: PotPlacement[] = [
  [-8.8, 0.72, -1.2, 0.86, 0.8],
  [9.8, 0.72, 3.5, 0.86, 2.9],
]
const LAMP_BASKETS: PotPlacement[] = [
  [-3.2, -3.6], [8.2, -2.2], [-3.8, 6.8], [4.6, 6.8]
].flatMap(([lx, lz], i) => [
  [lx - 0.28, 2.98, lz, 0.44, i * 1.1] as PotPlacement,
  [lx + 0.28, 2.98, lz, 0.44, i * 1.1 + 1.7] as PotPlacement,
])
const NEIGHBOR_URNS: PotPlacement[] = [
  // Rose Bakery (-14.5, -16.0, ry=-0.22)
  localToWorldPot(-14.5, -16.0, -0.22, -4.95, 0.96, 4.64, 0.62),
  localToWorldPot(-14.5, -16.0, -0.22, 4.95, 0.96, 4.64, 0.62),
  // Folio & Tea (16.5, -15.0, ry=+0.18)
  localToWorldPot(16.5, -15.0, 0.18, -5.15, 0.96, 4.42, 0.62),
  localToWorldPot(16.5, -15.0, 0.18, 5.15, 0.96, 4.42, 0.62),
]
const BLOOM_POTS: PotPlacement[] = [
  // Ground interior ficus planters & upper loft planters (matching bloomCafeManifest.json)
  [-2.4, 0.66, -4.85, 0.76, 0.4],
  [6.4, 0.66, -4.85, 0.76, 1.9],
  [-2.4, 4.90, -16.8, 0.72, 2.5],
  [4.6, 4.90, -16.8, 0.72, 0.9],
  [6.4, 4.90, -4.9, 0.72, 3.1],
]

type BoxSpec = { x: number; y: number; z: number; ry: number; width: number; tufts: number; scale: number; ivy: boolean }
const WINDOW_BOXES: BoxSpec[] = [
  // Bloom Café 2 ground window planters + 5 upper balcony boxes
  { x: -1.36, y: 0.72, z: -3.02, ry: 0, width: 2.9, tufts: 5, scale: 0.56, ivy: true },
  { x: 5.36, y: 0.72, z: -3.02, ry: 0, width: 2.9, tufts: 5, scale: 0.56, ivy: true },
  ...[-2, -1, 0, 1, 2].map(j => ({ x: 2 + j * 1.9, y: 5.12, z: -3.18, ry: 0, width: 1.35, tufts: 3, scale: 0.46, ivy: true })),
  // Rose Bakery 6 upper front window boxes
  ...[0, 1].flatMap(fl => [-3.28, 0.0, 3.28].map(lx => {
    const p = localToWorldPot(-14.5, -16.0, -0.22, lx, 4.98 + fl * 3.25, 4.50, 0.46)
    return { x: p[0], y: p[1], z: p[2], ry: -0.22, width: 1.28, tufts: 3, scale: 0.46, ivy: true }
  })),
  // Folio & Tea 3 upper balcony boxes
  ...[-3.40, 0.0, 3.40].map(lx => {
    const p = localToWorldPot(16.5, -15.0, 0.18, lx, 4.88, 4.44, 0.46)
    return { x: p[0], y: p[1], z: p[2], ry: 0.18, width: 1.28, tufts: 3, scale: 0.46, ivy: true }
  }),
]

/** Curved crossed 3-blade rosette geometry anchored at bottom stem (y=0) so plants sway naturally from the pot soil. */
function buildPotRosetteGeo(): BufferGeometry {
  const pos: number[] = [], norm: number[] = [], uvs: number[] = [], idx: number[] = []
  for (let p = 0; p < 3; p++) {
    const yaw = (p / 3) * Math.PI
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const base = pos.length / 3
    for (let j = 0; j <= 2; j++) {
      const v = j / 2
      const y = v * 0.92
      const arch = Math.sin(v * Math.PI * 0.85) * 0.10
      for (let i = 0; i <= 2; i++) {
        const u = i / 2
        const x = (u - 0.5) * 0.94
        const cup = -Math.abs(u - 0.5) * 0.18
        const z = arch + cup
        pos.push(x * cy + z * sy, y, -x * sy + z * cy)
        norm.push(sy * 0.45, 0.84, cy * 0.45)
        uvs.push(u, v)
      }
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const a = base + j * 3 + i
        idx.push(a, a + 1, a + 4, a, a + 4, a + 3)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(norm, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  return g
}

/** Graceful drooping vine card anchored at rim top (y=0, extending downward to y=-0.88). */
function buildIvyDrapeGeo(): BufferGeometry {
  const pos: number[] = [], norm: number[] = [], uvs: number[] = [], idx: number[] = []
  for (let j = 0; j <= 3; j++) {
    const v = 1 - j / 3 // top v=1 stays pinned at rim, bottom v=0 flutters free!
    const t = j / 3
    const y = -t * 0.88
    const out = Math.sin(t * Math.PI * 0.65) * 0.14
    for (let i = 0; i <= 2; i++) {
      const u = i / 2
      const x = (u - 0.5) * 0.58
      pos.push(x, y, out)
      norm.push(0, 0.2, 0.98)
      uvs.push(u, v)
    }
  }
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 2; i++) {
      const a = j * 3 + i
      idx.push(a, a + 1, a + 4, a, a + 4, a + 3)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(norm, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  return g
}

function makePotWindMaterials(kind: 'foliage' | 'blossom' | 'ivy', timeU: { value: number }, sunU: { value: Vector3 }, sunColU: { value: Color }) {
  const map = kind === 'ivy' ? getTrailingIvySprigTex() : kind === 'blossom' ? getPottedBlossomSprigTex() : getPottedFoliageSprigTex()
  const sub = kind === 'blossom' ? new Color('#ffb4c2') : new Color('#a6d448')
  const tipExpr = kind === 'ivy' ? '(1.0 - uv.y)' : 'uv.y'
  const windChunk = `
    float wPhase = aWind.x;
    float wAo = aWind.y;
    float tip = ${tipExpr};
    float swayX = sin(uTime * 1.55 + wPhase) * 0.068 * tip + cos(uTime * 2.85 + wPhase * 1.9 + position.x * 6.0) * 0.022 * tip;
    float swayZ = cos(uTime * 1.28 + wPhase * 0.85) * 0.052 * tip + sin(uTime * 3.1 + wPhase * 2.3) * 0.018 * tip;
    transformed.x += swayX;
    transformed.z += swayZ;
    transformed.y += sin(uTime * 2.15 + wPhase * 1.4 + uv.x * 2.5) * 0.014 * tip;
  `
  const mat = new MeshStandardMaterial({
    map,
    alphaTest: 0.34,
    side: DoubleSide,
    roughness: kind === 'blossom' ? 0.58 : 0.62,
    metalness: 0.0,
    envMapIntensity: 0.85,
  })
  mat.customProgramCacheKey = () => `hero-pot-leaf-v1-${kind}`
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = timeU
    shader.uniforms.uSunDir = sunU
    shader.uniforms.uSunCol = sunColU
    shader.uniforms.uSub = { value: sub }
    shader.vertexShader = `
      attribute vec3 aWind;
      uniform float uTime;
      varying float vPotAo;
      varying vec3 vPotWorldPos;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${windChunk}\nvPotAo = wAo;`
    )
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>\nvPotWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`
    )
    shader.fragmentShader = `
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uSub;
      varying float vPotAo;
      varying vec3 vPotWorldPos;
    ` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `vec3 vDir = normalize(cameraPosition - vPotWorldPos);
      float backlit = pow(clamp(dot(-vDir, uSunDir), 0.0, 1.0), 2.6);
      gl_FragColor.rgb = gl_FragColor.rgb * mix(0.72, 1.08, vPotAo) + uSub * uSunCol * backlit * 0.22;
      #include <dithering_fragment>`
    )
  }
  const depthMat = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map, alphaTest: 0.40, side: DoubleSide })
  depthMat.customProgramCacheKey = () => `hero-pot-depth-v1-${kind}`
  depthMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = timeU
    shader.vertexShader = `
      attribute vec3 aWind;
      uniform float uTime;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${windChunk}`
    )
  }
  return { mat, depthMat }
}

/** Moving Ultra leaf sprigs, blossoms & cascading English ivy for ALL potted plants, urns, window boxes & baskets. */
export function HeroPottedLeaves({
  time, extraUrns = false, clearance
}: {
  time: Daylight
  extraUrns?: boolean
  clearance?: Plane
}) {
  const reduced = useVisit(s => s.reduced)
  const timeU = useRef({ value: 0 })
  const sunU = useRef({ value: new Vector3(-0.6, 0.42, 0.35).normalize() })
  const sunColU = useRef({ value: new Color('#ffd29a') })

  useEffect(() => {
    const sky = daylight[time]
    sunU.current.value.set(sky.direction[0], sky.direction[1], sky.direction[2]).normalize()
    sunColU.current.value.set(sky.key)
  }, [time])

  const foliageMats = useMemo(() => makePotWindMaterials('foliage', timeU.current, sunU.current, sunColU.current), [])
  const blossomMats = useMemo(() => makePotWindMaterials('blossom', timeU.current, sunU.current, sunColU.current), [])
  const ivyMats = useMemo(() => makePotWindMaterials('ivy', timeU.current, sunU.current, sunColU.current), [])

  useEffect(() => {
    for (const m of [foliageMats.mat, blossomMats.mat, ivyMats.mat]) {
      m.clippingPlanes = clearance ? [clearance] : null
      m.needsUpdate = true
    }
  }, [clearance, foliageMats, blossomMats, ivyMats])

  const { foliageMesh, blossomMesh, ivyMesh } = useMemo(() => {
    const urns = extraUrns ? [...PLAZA_URN_BASE, ...PLAZA_URN_ULTRA_EXTRA] : PLAZA_URN_BASE
    const pots = [...urns, ...LAMP_BASKETS, ...NEIGHBOR_URNS, ...BLOOM_POTS]
    const r = seeded(6029)
    const fList: { m: Matrix4; phase: number; ao: number }[] = []
    const bList: { m: Matrix4; phase: number; ao: number }[] = []
    const iList: { m: Matrix4; phase: number; ao: number }[] = []
    const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3()

    const add = (list: typeof fList, x: number, y: number, z: number, ry: number, rx: number, rz: number, sc: number, ao: number) => {
      e.set(rx, ry, rz, 'YXZ'); q.setFromEuler(e); p.set(x, y, z); s.setScalar(sc)
      list.push({ m: m.clone().compose(p, q, s), phase: r() * Math.PI * 2, ao })
    }

    for (const [px, py, pz, sc, ry] of pots) {
      add(fList, px, py - 0.04, pz, ry, 0.05, 0.03, sc, 0.92)
      add(fList, px, py - 0.02, pz, ry + 1.04, -0.06, 0.05, sc * 0.88, 0.78)
      add(bList, px, py + 0.02, pz, ry + 0.55, 0.04, -0.04, sc * 0.86, 1.0)
      if (sc >= 0.6) {
        const ivyOut = sc >= 0.8 ? 0.42 : 0.24
        add(iList, px + Math.sin(ry) * ivyOut, py - 0.02, pz + Math.cos(ry) * ivyOut, ry, 0, 0, sc * 0.76, 0.88)
      }
    }
    for (const box of WINDOW_BOXES) {
      const c = Math.cos(box.ry), sn = Math.sin(box.ry)
      for (let i = 0; i < box.tufts; i++) {
        const u = box.tufts === 1 ? 0 : (i / (box.tufts - 1) - 0.5) * box.width * 0.86
        const wx = box.x + u * c
        const wz = box.z - u * sn
        add(fList, wx, box.y, wz, box.ry + (i - 1) * 0.45, 0.06, 0.04, box.scale * (0.9 + r() * 0.22), 0.88)
        if (i % 2 === 0 || box.tufts <= 3) {
          add(bList, wx, box.y + 0.04, wz, box.ry + 0.8 + i * 0.6, 0.05, -0.04, box.scale * (0.86 + r() * 0.18), 1.0)
        }
        if (box.ivy && (i === 0 || i === box.tufts - 1 || i === Math.floor(box.tufts / 2))) {
          add(iList, wx + sn * 0.18, box.y + 0.06, wz + c * 0.18, box.ry, 0.08, 0, box.scale * (0.92 + r() * 0.25), 0.90)
        }
      }
    }

    const buildInst = (name: string, geo: BufferGeometry, mats: ReturnType<typeof makePotWindMaterials>, list: typeof fList) => {
      const inst = new InstancedMesh(geo, mats.mat, list.length)
      inst.customDepthMaterial = mats.depthMat
      inst.castShadow = true
      inst.receiveShadow = true
      inst.frustumCulled = false
      inst.name = name
      const windArr = new Float32Array(list.length * 3)
      list.forEach((item, idx) => {
        inst.setMatrixAt(idx, item.m)
        windArr[idx * 3] = item.phase
        windArr[idx * 3 + 1] = item.ao
        windArr[idx * 3 + 2] = 1
      })
      geo.setAttribute('aWind', new InstancedBufferAttribute(windArr, 3))
      inst.instanceMatrix.needsUpdate = true
      return inst
    }

    return {
      foliageMesh: buildInst('HeroPotted_Foliage', buildPotRosetteGeo(), foliageMats, fList),
      blossomMesh: buildInst('HeroPotted_Blossoms', buildPotRosetteGeo(), blossomMats, bList),
      ivyMesh: buildInst('HeroPotted_Ivy', buildIvyDrapeGeo(), ivyMats, iList),
    }
  }, [extraUrns, foliageMats, blossomMats, ivyMats])

  useEffect(() => () => {
    for (const inst of [foliageMesh, blossomMesh, ivyMesh]) {
      inst.geometry.dispose()
      inst.dispose()
    }
    for (const group of [foliageMats, blossomMats, ivyMats]) {
      group.mat.dispose()
      group.depthMat.dispose()
    }
  }, [foliageMesh, blossomMesh, ivyMesh, foliageMats, blossomMats, ivyMats])

  useFrame(({ clock }) => {
    timeU.current.value = reduced ? 0 : clock.elapsedTime
  })

  return (
    <>
      <primitive object={foliageMesh} />
      <primitive object={blossomMesh} />
      <primitive object={ivyMesh} />
    </>
  )
}
