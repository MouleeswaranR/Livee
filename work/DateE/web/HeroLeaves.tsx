import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Euler, Float32BufferAttribute,
  type Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshDepthMaterial,
  MeshStandardMaterial, type Object3D, type Plane, Quaternion, RGBADepthPacking, SRGBColorSpace, Vector3
} from 'three'
import { daylight, type Daylight } from './daylight'
import { getOakSprigTex, getSakuraSprigTex } from './PetShelterRealism'
import { useVisit } from './session'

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

/** Strip the 6 legacy low-poly oak/sakura blobs & trunks from d01_central.glb (restored on unmount). */
function filterLegacyTreeMeshes(root: Object3D): () => void {
  const restored: { mesh: Mesh; geo: BufferGeometry; vis: boolean }[] = []
  root.updateWorldMatrix(true, true)
  const v = new Vector3()
  root.traverse(obj => {
    if (!(obj instanceof Mesh) || !obj.name.startsWith('Static_DE_')) return
    const n = obj.name
    if (/^Static_DE_bark_(oak|sakura)$/.test(n)) {
      restored.push({ mesh: obj, geo: obj.geometry, vis: obj.visible })
      obj.visible = false
      return
    }
    if (!/^Static_DE_(foliage_oak_|sakura_)/.test(n)) return
    const geo = obj.geometry
    const pos = geo.getAttribute('position')
    if (!pos) return
    const idx = geo.getIndex()
    const count = idx ? idx.count : pos.count
    const mw = obj.matrixWorld
    const keep: number[] = []
    let dropped = 0
    for (let i = 0; i < count; i += 3) {
      const i0 = idx ? idx.getX(i) : i
      const i1 = idx ? idx.getX(i + 1) : i + 1
      const i2 = idx ? idx.getX(i + 2) : i + 2
      v.fromBufferAttribute(pos, i0).applyMatrix4(mw)
      const x0 = v.x, y0 = v.y, z0 = v.z
      v.fromBufferAttribute(pos, i1).applyMatrix4(mw)
      const x1 = v.x, y1 = v.y, z1 = v.z
      v.fromBufferAttribute(pos, i2).applyMatrix4(mw)
      const mx = (x0 + x1 + v.x) / 3, my = (y0 + y1 + v.y) / 3, mz = (z0 + z1 + v.z) / 3
      let inTree = false
      if (my > 1.25) {
        for (const [tx, tz] of LEGACY_TREE_SPOTS) {
          if (Math.hypot(mx - tx, mz - tz) < 4.9) { inTree = true; break }
        }
      }
      if (inTree) { dropped++; continue }
      keep.push(i0, i1, i2)
    }
    if (dropped === 0) return
    const cloned = geo.clone()
    cloned.setIndex(new BufferAttribute(new Uint32Array(keep), 1))
    restored.push({ mesh: obj, geo, vis: obj.visible })
    obj.geometry = cloned
  })
  return () => {
    for (const r of restored) {
      if (r.mesh.geometry !== r.geo) r.mesh.geometry.dispose()
      r.mesh.geometry = r.geo
      r.mesh.visible = r.vis
    }
  }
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
        const total = data.sprigs.length * places.length
        const geo = sprigGeo.clone()
        const inst = new InstancedMesh(geo, mat, total)
        inst.customDepthMaterial = depthMat
        inst.castShadow = true
        inst.receiveShadow = true
        inst.frustumCulled = false
        inst.name = `HeroLeaves_${species}`

        const windArr = new Float32Array(total * 3)
        const normArr = new Float32Array(total * 3)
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
            inst.setMatrixAt(idx, m)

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
        geo.setAttribute('aWind', new InstancedBufferAttribute(windArr, 3))
        geo.setAttribute('aCrownNorm', new InstancedBufferAttribute(normArr, 3))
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
    </>
  )
}
