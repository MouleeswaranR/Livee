import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  AdditiveBlending, CanvasTexture, Color, DoubleSide,
  Mesh, MeshStandardMaterial, type Object3D, Plane, RepeatWrapping, ShaderMaterial,
  Sprite, SpriteMaterial, SRGBColorSpace, Vector3
} from 'three'
import { registerStaticFilter, type TriPredicate } from './canopies'
import { getFloorMaps } from './floors'
import { getRichWoodPbr } from './PetShelterRealism'
import { getGlowTexture } from './Atmosphere'
import { daylight, type Daylight } from './daylight'
import { useVisit } from './session'

export function makeAwningTex(stripeA: string[], stripeB: string[]) {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 256
  const ctx = c.getContext('2d')!
  for (let i = 0; i < 8; i++) {
    const x = i * 64
    const g = ctx.createLinearGradient(x, 0, x + 64, 0)
    const cols = i % 2 ? stripeB : stripeA
    cols.forEach((v, j) => g.addColorStop(j / (cols.length - 1), v))
    ctx.fillStyle = g
    ctx.fillRect(x, 0, 64, 256)
    ctx.fillStyle = 'rgba(255,244,224,0.08)'
    for (let j = 0; j < 64; j += 4) ctx.fillRect(x + j, 0, 1, 256)
  }
  ctx.fillStyle = 'rgba(18,12,16,0.08)'
  for (let j = 0; j < 256; j += 4) ctx.fillRect(0, j, 512, 1)
  ctx.fillStyle = '#e7b15e'
  ctx.fillRect(0, 246, 512, 6)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = RepeatWrapping
  tex.repeat.x = 1
  tex.anisotropy = 4
  return tex
}

// Legacy prop world footprints (glTF coords: x, -blenderY) matching build_phase2_central_flagship.py
const LAMP_SPOTS: [number, number][] = [
  [-3.2, -3.6], [8.2, -2.2], [-3.8, 6.8], [4.6, 6.8], [-11.0, -4.5], [14.5, 1.5]
]
const BENCH_SPOTS: [number, number][] = [
  [7.6, 2.9], [-8.8, 2.5], [-5.8, -5.2]
]
const STALL_SPOTS: [number, number, number][] = [
  [-11.5, 5.2, 2.35], [12.2, -1.8, 2.35], [11.5, 6.5, 2.55]
]

/**
 * Registry of active surgical triangle filters on a district GLB root.
 * Switching graphics tiers (Low <-> Full <-> Ultra) in any order always rebuilds
 * index buffers cleanly from each mesh's original geometry — never leaving
 * orphaned holes or clobbering another active filter.
 */
export type { TriPredicate }

export function registerPlazaFilter(
  root: Object3D, id: string, pred: TriPredicate, hideMeshRe?: RegExp
): () => void {
  return registerStaticFilter(root, id, pred, hideMeshRe)
}

/** Surgically strip replaced legacy plaza prop triangles from d01_central.glb (restored on unmount). */
export function filterLegacyPlazaProps(root: Object3D): () => void {
  return registerPlazaFilter(
    root,
    'plazaProps',
    (n, mx, my, mz) => {
      if (/plaza_cobble|grass_lush|stone_sandstone|stone_cobble_border/.test(n)) return false
      // Never disturb Bloom Café itself (leave D01_Lamp_0 at (-3.2, -3.6) outside guard).
      if (mx > -3.0 && mx < 7.3 && mz > -18.3 && mz < -3.85 && my > 0.05) return false
      // Central fountain
      if (Math.hypot(mx + 5.8, mz + 1.0) < 2.85 && my < 3.4) return true
      // 6 streetlamps
      if (my < 5.0) {
        for (const [lx, lz] of LAMP_SPOTS) {
          if (Math.hypot(mx - lx, mz - lz) < 0.72) return true
        }
      }
      // 3 plaza benches
      if (my < 1.25) {
        for (const [bx, bz] of BENCH_SPOTS) {
          if (Math.hypot(mx - bx, mz - bz) < 1.42) return true
        }
      }
      // 2 market stalls + info kiosk
      if (my < 4.5) {
        for (const [sx, sz, sr] of STALL_SPOTS) {
          if (Math.hypot(mx - sx, mz - sz) < sr) return true
        }
      }
      // Foreground noticeboard
      if (Math.hypot(mx + 1.8, mz - 8.8) < 1.68 && my < 2.8) return true
      // Welcome arch
      if (Math.abs(mx) < 5.2 && Math.abs(mz - 13.5) < 1.25 && my < 7.6) return true
      // Hedges W & E
      if (my < 1.6) {
        if (Math.abs(mx + 14.5) < 1.15 && Math.abs(mz + 1.5) < 3.45) return true
        if (Math.abs(mx - 15.5) < 1.15 && Math.abs(mz + 4.5) < 2.95) return true
      }
      // Legacy thick festoon cords spanning between lamps
      if (n === 'Static_DE_metal_iron_dark' && my > 3.25 && my < 4.4 && mx > -4.2 && mx < 8.6 && mz > -4.0 && mz < 7.2) return true
      return false
    },
    /^Static_DE_(tex_awning_(mustard|teal)_cream|sign_city_info|emissive_string_bulb|water_(foam|fountain))/
  )
}

/** Animated shimmering caustic water discs for both tiers of the Renaissance plaza fountain. */
export function FountainRipples({ time }: { time: Daylight }) {
  const reduced = useVisit(s => s.reduced)
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new Color('#77d9e4') },
      uDeep: { value: new Color('#1c798c') },
      uSpec: { value: new Color('#ffe7c2') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow, uDeep, uSpec;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float ring1 = sin(r * 28.0 - uTime * 3.8) * 0.5 + 0.5;
        float ring2 = sin(r * 16.0 - uTime * 2.3 + atan(vUv.y, vUv.x) * 3.0) * 0.5 + 0.5;
        float caustic = pow(ring1 * ring2, 1.45);
        vec3 col = mix(uDeep, uShallow, smoothstep(1.0, 0.14, r));
        col += uSpec * caustic * 0.44;
        float foam = smoothstep(0.91, 0.99, r) * 0.38 + smoothstep(0.22, 0.08, r) * 0.48;
        col = mix(col, vec3(0.95, 0.99, 1.0), foam);
        gl_FragColor = vec4(col, 0.86);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }), [])
  useEffect(() => {
    mat.uniforms.uSpec.value.set(daylight[time].key)
  }, [time, mat])
  useFrame(({ clock }) => {
    if (!reduced) mat.uniforms.uTime.value = clock.elapsedTime
  })
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <>
      <mesh position={[-5.8, 0.72, -1.0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} renderOrder={2}>
        <circleGeometry args={[2.06, 48]} />
      </mesh>
      <mesh position={[-5.8, 1.56, -1.0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} renderOrder={2}>
        <circleGeometry args={[0.98, 32]} />
      </mesh>
    </>
  )
}

/** Soft warm lantern halos on the 6 Victorian streetlamps & Welcome Arch. */
function LanternHalos({ glow }: { glow: number }) {
  const reduced = useVisit(s => s.reduced)
  const tex = useMemo(getGlowTexture, [])
  const mat = useMemo(() => new SpriteMaterial({
    map: tex, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: Math.min(0.75, glow * 0.95)
  }), [tex, glow])
  const refs = useRef<(Sprite | null)[]>([])
  const spots: [number, number, number, number][] = [
    [-3.82, 5.15, 13.5, 1.9], [3.82, 5.15, 13.5, 1.9]
  ]
  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    refs.current.forEach((sp, i) => {
      if (!sp) return
      const f = 1.0 + Math.sin(t * 4.2 + i * 1.9) * 0.045
      const s = spots[i][3] * f
      sp.scale.set(s, s, 1)
    })
  })
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <>
      {spots.map(([x, y, z, s], i) => (
        <sprite key={i} ref={el => { refs.current[i] = el }} position={[x, y, z]} scale={[s, s, 1]} material={mat} />
      ))}
    </>
  )
}

export function PlazaSurroundings({
  time, baseRoot
}: {
  time: Daylight
  baseRoot: Object3D
}) {
  const gltf = useLoader(GLTFLoader, '/models/districts/plaza_surroundings_hero.glb')
  const glow = daylight[time].glow

  const assets = useMemo(() => ({
    awningMustard: makeAwningTex(['#b67b1f', '#dca034', '#c58724'], ['#e0cfb0', '#fff4dc', '#f1e2c4']),
    awningTeal: makeAwningTex(['#114b46', '#26756b', '#1b5f57'], ['#e2d9c6', '#fff8e8', '#f0e7d4']),
    stone: getFloorMaps('stone_tiles_02', 2.4, 2.4),
    roof: getFloorMaps('cobblestone_floor_001', 2.0, 2.0),
    wood: getRichWoodPbr(),
  }), [])

  useEffect(() => filterLegacyPlazaProps(baseRoot), [baseRoot])

  // The festoons share meshes with street furniture. Clip only high fragments
  // close to the lens, keeping the paving, benches and distant lights intact.
  const festoonClip = useMemo(() => [new Plane(), new Plane(new Vector3(0, -1, 0), 2.5)], [])
  useFrame(({ camera }) => {
    const near = festoonClip[0]
    camera.getWorldDirection(near.normal)
    near.constant = -near.normal.dot(camera.position) - 2.8
  })

  const model = useMemo(() => {
    const root = gltf.scene.clone(true)
    const mats: MeshStandardMaterial[] = []
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const orig = obj.material
      if (!(orig instanceof MeshStandardMaterial)) return
      const key = (orig.name || '').toLowerCase()
      const m = orig.clone()
      if (/^ps_(metal_(iron|brass)|emissive_(bulb|warm))$/.test(key)) {
        m.clippingPlanes = festoonClip
        m.clipIntersection = true
      }
      obj.castShadow = !key.includes('water_arc') && !key.includes('emissive')
      obj.receiveShadow = !key.includes('emissive')

      if (key.includes('ps_stone_limestone') || key.includes('ps_stone_marble') || key.includes('ps_stone_wet')) {
        m.normalMap = assets.stone.normalMap
        m.roughnessMap = assets.stone.roughnessMap
        m.normalScale.set(key.includes('marble') ? 0.16 : 0.36, key.includes('marble') ? 0.16 : 0.36)
        m.roughness = key.includes('wet') ? 0.22 : key.includes('marble') ? 0.20 : 0.72
      } else if (key.includes('ps_wood_teak') || key.includes('ps_wood_walnut') || key.includes('ps_wood_crate')) {
        m.map = assets.wood.map
        m.normalMap = assets.wood.normalMap
        m.roughnessMap = assets.wood.roughnessMap
        m.normalScale.set(0.35, 0.35)
        m.roughness = key.includes('crate') ? 0.80 : 0.50
      } else if (key.includes('ps_roof_terracotta')) {
        m.normalMap = assets.roof.normalMap
        m.normalScale.set(0.50, 0.50)
        m.roughness = 0.58
      } else if (key.includes('ps_awning_mustard')) {
        m.map = assets.awningMustard
        m.color.set('#ffffff')
        m.side = DoubleSide
        m.roughness = 0.88
      } else if (key.includes('ps_awning_teal')) {
        m.map = assets.awningTeal
        m.color.set('#ffffff')
        m.side = DoubleSide
        m.roughness = 0.88
      } else if (key.includes('ps_water_arc')) {
        m.transparent = true
        m.opacity = 0.62
        m.depthWrite = false
        m.roughness = 0.08
        m.envMapIntensity = 1.6
      } else if (key.includes('ps_emissive')) {
        m.color.set('#fff6de')
        m.emissive.set('#ffc566')
        m.emissiveIntensity = key.includes('bulb') ? 2.2 : 1.7
      } else if (key.includes('ps_metal_brass') || key.includes('ps_metal_bronze')) {
        m.roughness = 0.22
        m.envMapIntensity = 1.65
      } else if (key.includes('ps_leaf_')) {
        m.side = DoubleSide
      }
      obj.material = m
      mats.push(m)
    })
    return { root, mats }
  }, [gltf, assets, festoonClip])

  useEffect(() => () => {
    model.mats.forEach(m => m.dispose())
    assets.awningMustard.dispose()
    assets.awningTeal.dispose()
  }, [model, assets])

  return (
    <>
      <primitive object={model.root} />
      <FountainRipples time={time} />
      <LanternHalos glow={glow} />
    </>
  )
}
