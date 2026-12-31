import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, type Object3D, Plane, PlaneGeometry, RepeatWrapping, ShaderMaterial, SRGBColorSpace,
  Vector2, Vector3
} from 'three'
import { cutBloomFront } from './camera'
import { floorAt } from '../shared/streets'
import type { Point } from '../shared/scene'
import { getFloorMaps } from './floors'
import { getRichWoodPbr } from './PetShelterRealism'
import { getGlowTexture } from './Atmosphere'
import { daylight, type Daylight } from './daylight'
import { useVisit } from './session'

function makeCanvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  paint(c.getContext('2d')!)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

function makeAwningTex() {
  const t = makeCanvasTex(1024, 512, c => {
    for (let i = 0; i < 8; i++) {
      const x = i * 128
      const g = c.createLinearGradient(x, 0, x + 128, 0)
      const cols = i % 2 ? ['#c2ad86', '#fff3d4', '#eedcb4'] : ['#10352d', '#2b6356', '#1c4f42']
      cols.forEach((v, j) => g.addColorStop(j / 2, v))
      c.fillStyle = g; c.fillRect(x, 0, 128, 512)
      c.fillStyle = 'rgba(255,238,212,0.09)'
      for (let j = 0; j < 128; j += 4) c.fillRect(x + j, 0, 1, 512)
    }
    c.fillStyle = 'rgba(18,11,18,0.09)'
    for (let j = 0; j < 512; j += 4) c.fillRect(0, j, 1024, 1)
    c.fillStyle = '#e7b15e'; c.fillRect(0, 496, 1024, 10)
  })
  t.wrapS = RepeatWrapping
  t.repeat.x = 1
  return t
}

function makeSignTex(menu: boolean) {
  return makeCanvasTex(2048, menu ? 1024 : 276, c => {
    const h = c.canvas.height
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#0f1c1b')
    g.addColorStop(0.45, '#20453a')
    g.addColorStop(1, '#0e2220')
    c.fillStyle = g; c.fillRect(0, 0, 2048, h)
    c.strokeStyle = '#e2af63'
    c.lineWidth = 7; c.strokeRect(14, 14, 2020, h - 28)
    c.lineWidth = 3; c.strokeRect(28, 28, 1992, h - 56)
    c.fillStyle = '#ffe9b8'
    c.textAlign = 'center'
    c.shadowColor = '#040a0a'
    c.shadowOffsetY = 6
    c.shadowBlur = 10
    c.font = menu ? 'italic 132px Georgia' : 'bold 190px Georgia'
    c.fillText('Bloom Café', 1024, menu ? 190 : 202)
    for (const s of [-1, 1]) {
      c.save()
      c.translate(1024 + s * 760, menu ? 136 : 138)
      c.scale(s, 1)
      c.beginPath(); c.moveTo(-136, 20); c.quadraticCurveTo(0, 20, 145, -36); c.stroke()
      for (let i = 0; i < 6; i++) {
        const x = -85 + i * 38
        c.beginPath(); c.ellipse(x, 12 - i * i * 1.8 + (i % 2 ? 20 : -18), 34, 10, i % 2 ? 0.48 : -1, 0, Math.PI * 2); c.fill()
      }
      c.restore()
    }
    if (!menu) return
    c.fillRect(108, 246, 1832, 3)
    c.fillRect(1024, 316, 3, 608)
    const drinks = [['Espresso', '03'], ['Flat white', '04'], ['Rose latte', '05'], ['Cold brew', '05']]
    const bakes = [['Croissant', '03'], ['Almond twist', '04'], ['Lemon tart', '05'], ['Berry cake', '05']]
    for (const [i, items] of [drinks, bakes].entries()) {
      const x = 132 + i * 972
      c.textAlign = 'left'
      c.font = 'bold 60px Georgia'
      c.fillStyle = '#f8bb74'
      c.fillText(i ? 'PÂTISSERIE' : 'COFFEE', x, 384)
      c.font = '72px Georgia'
      items.forEach(([name, price], j) => {
        const y = 516 + j * 124
        c.fillStyle = '#fff5dc'
        c.fillText(name, x, y)
        c.fillStyle = 'rgba(226,175,99,0.55)'
        c.fillRect(x, y + 22, 770, 2)
        c.fillStyle = '#ffe9b8'
        c.fillText(price, x + 682, y)
      })
    }
  })
}

function makeArtTex(sunset: boolean) {
  return makeCanvasTex(512, 384, c => {
    const g = c.createLinearGradient(0, 0, 0, 384)
    if (sunset) {
      g.addColorStop(0, '#c89bc4'); g.addColorStop(0.55, '#f6b394'); g.addColorStop(0.75, '#ffe0b5'); g.addColorStop(1, '#2a6f82')
    } else {
      g.addColorStop(0, '#f4d3c5'); g.addColorStop(0.52, '#a7bcd4'); g.addColorStop(1, '#588175')
    }
    c.fillStyle = g; c.fillRect(0, 0, 512, 384)
    c.fillStyle = sunset ? '#fff2cc' : '#ffcad4'
    c.beginPath(); c.arc(sunset ? 185 : 320, sunset ? 210 : 148, sunset ? 48 : 34, 0, Math.PI * 2); c.fill()
    c.fillStyle = sunset ? '#235969' : '#3d6356'
    c.beginPath(); c.moveTo(0, 300); c.quadraticCurveTo(180, 250, 360, 286); c.quadraticCurveTo(440, 298, 512, 270); c.lineTo(512, 384); c.lineTo(0, 384); c.fill()
  })
}

/** Animated shimmering plaza fountain water + concentric ripples in Ultra mode. */
function FountainWater({ time }: { time: Daylight }) {
  const reduced = useVisit(s => s.reduced)
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new Color('#6fd1dc') },
      uDeep: { value: new Color('#1f7e91') },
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
        float caustic = pow(ring1 * ring2, 1.4);
        vec3 col = mix(uDeep, uShallow, smoothstep(1.0, 0.12, r));
        col += uSpec * caustic * 0.42;
        float foam = smoothstep(0.92, 0.99, r) * 0.35 + smoothstep(0.18, 0.06, r) * 0.42;
        col = mix(col, vec3(0.94, 0.99, 1.0), foam);
        gl_FragColor = vec4(col, 0.84);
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
    <mesh position={[-5.8, 0.72, -1.0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} renderOrder={2}>
      <circleGeometry args={[2.06, 48]} />
    </mesh>
  )
}

/** Gentle rising steam wisps over the window latte cups and brass espresso machine. */
function CoffeeSteam() {
  const reduced = useVisit(s => s.reduced)
  const tex = useMemo(getGlowTexture, [])
  const spots: [number, number, number][] = [
    [-0.95, 1.12, -6.0], [-0.45, 1.12, -6.0], [5.72, 1.72, -9.1], [5.95, 1.72, -9.1]
  ]
  const refs = useRef<(Mesh | null)[]>([])
  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    refs.current.forEach((m, i) => {
      if (!m) return
      const cycle = ((t * 0.48 + i * 0.37) % 1)
      const [bx, by, bz] = spots[i % spots.length]
      m.position.set(bx + Math.sin(t * 1.4 + i) * 0.035, by + cycle * 0.46, bz + Math.cos(t * 1.1 + i) * 0.025)
      const sc = 0.08 + cycle * 0.22
      m.scale.set(sc, sc * 1.4, sc)
      const mat = m.material as MeshStandardMaterial
      mat.opacity = Math.sin(cycle * Math.PI) * 0.26
    })
  })
  return (
    <>
      {spots.flatMap((s, i) => [0, 1].map(k => (
        <mesh key={`${i}-${k}`} ref={el => { refs.current[i * 2 + k] = el }} position={s} renderOrder={4}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex} transparent opacity={0.18} depthWrite={false} color="#fff7eb" blending={AdditiveBlending} />
        </mesh>
      )))}
    </>
  )
}

/** Soft volumetric golden light shafts slanting through Bloom Café's open doorway & windows at Dusk/Dawn. */
function WindowLightShafts({ time }: { time: Daylight }) {
  const show = time === 'Dusk' || time === 'Dawn'
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: { uCol: { value: new Color('#ffc884') } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uCol; varying vec2 vUv;
      void main() {
        float x = sin(vUv.x * 3.14159);
        float y = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        gl_FragColor = vec4(uCol, x * y * 0.048);
      }
    `,
  }), [])
  useEffect(() => {
    mat.uniforms.uCol.value.set(time === 'Dawn' ? '#ffd0bf' : '#ffc87e')
  }, [time, mat])
  useEffect(() => () => mat.dispose(), [mat])
  if (!show) return null
  return (
    <>
      {[-1.2, 2.0, 5.2].map((x, i) => (
        <mesh key={i} position={[x, 2.15, -5.8]} rotation={[0.55, 0.25, -0.36]} material={mat} renderOrder={4}>
          <planeGeometry args={[1.9, 4.8]} />
        </mesh>
      ))}
    </>
  )
}

/** High-resolution Poly Haven 1K warm sandstone/stone-tile plaza overlay in Ultra mode. */
function UltraPlazaStone() {
  const mat = useMemo(() => {
    const maps = getFloorMaps('stone_tiles_02', 64, 64)
    return new MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new Vector2(0.72, 0.72),
      roughnessMap: maps.roughnessMap,
      roughness: 0.74,
      metalness: 0.04,
      color: new Color('#f6dec4'),
      envMapIntensity: 1.12,
    })
  }, [])
  const geo = useMemo(() => new PlaneGeometry(64, 64), [])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return (
    <mesh position={[0, 0.008, -1.5]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo} material={mat} receiveShadow />
  )
}

// Legacy hero tree world positions in d01_central.glb (for surgical removal of solid low-poly blobs).
const LEGACY_TREE_SPOTS: [number, number][] = [
  [-9.4, 3.6], [10.5, -0.7], [-10.2, -8.8], [11.2, -8.2], [-15.5, 10.0], [16.5, 9.8]
]

/** Hide legacy Bloom Café & the 6 low-poly faceted tree blobs inside Static_DE_* merged meshes. */
function filterLegacyCentralMeshes(root: Object3D): () => void {
  const restored: { mesh: Mesh; geo: BufferGeometry; vis: boolean }[] = []
  root.updateWorldMatrix(true, true)
  const v = new Vector3()
  root.traverse(obj => {
    if (!(obj instanceof Mesh) || !obj.name.startsWith('Static_DE_')) return
    const n = obj.name
    if (/^Static_DE_(bark_(oak|sakura)$|menu_bloom_menu|sign_bloom_cafe|tex_awning_red_cream)/.test(n)) {
      restored.push({ mesh: obj, geo: obj.geometry, vis: obj.visible })
      obj.visible = false
      return
    }
    const isTreeMat = /^Static_DE_(foliage_oak_|sakura_)/.test(n)
    // Skip giant ground slabs and distant roads.
    if (/plaza_cobble|grass_lush|stone_sandstone|stone_cobble_border/.test(n)) return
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
      const cx = (x0 + v.x) * 0.5, cy = (y0 + v.y) * 0.5, cz = (z0 + v.z) * 0.5
      v.fromBufferAttribute(pos, i2).applyMatrix4(mw)
      const mx = (cx * 2 + v.x) / 3, my = (cy * 2 + v.y) / 3, mz = (cz * 2 + v.z) / 3

      // Remove legacy Bloom Café building shell (x: [-3.8..7.8], z: [-12.0..-2.05], y: [0.05..11.2])
      const inCafe = mx > -3.8 && mx < 7.8 && mz > -12.0 && mz < -2.05 && my > 0.03 && my < 11.4
      // Remove legacy solid faceted oak/sakura blobs at the 6 hero tree spots (keeping low hedges/flowers!)
      let inTree = false
      if (isTreeMat && my > 1.25) {
        for (const [tx, tz] of LEGACY_TREE_SPOTS) {
          if (Math.hypot(mx - tx, mz - tz) < 4.9) { inTree = true; break }
        }
      }
      if (inCafe || inTree) { dropped++; continue }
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

export function UltraBloom({
  time, baseRoot, playerPos, onReady
}: {
  time: Daylight
  baseRoot: Object3D
  playerPos: Point
  onReady?: () => void
}) {
  const gltf = useLoader(GLTFLoader, '/models/interiors/bloom_cafe_ultra.glb')
  const frontPlane = useMemo(() => new Plane(new Vector3(0, 0, -1), 9999), [])

  const textures = useMemo(() => {
    const woodBase = getRichWoodPbr()
    const floorWood = {
      map: woodBase.map.clone(),
      normalMap: woodBase.normalMap.clone(),
      roughnessMap: woodBase.roughnessMap.clone(),
    }
    for (const t of [floorWood.map, floorWood.normalMap, floorWood.roughnessMap]) {
      t.repeat.set(0.45, 0.45)
      t.needsUpdate = true
    }
    return {
      awning: makeAwningTex(),
      sign: makeSignTex(false),
      menu: makeSignTex(true),
      artL: makeArtTex(true),
      artR: makeArtTex(false),
      roof: getFloorMaps('cobblestone_floor_001', 4, 4),
      stone: getFloorMaps('stone_tiles_02', 2.5, 2.5),
      wood: woodBase,
      floorWood,
    }
  }, [])

  useEffect(() => filterLegacyCentralMeshes(baseRoot), [baseRoot])

  const model = useMemo(() => {
    const root = gltf.scene.clone(true)
    const upper = root.getObjectByName('BC_UpperRoof')
    const disposedMats: MeshStandardMaterial[] = []
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      obj.castShadow = !obj.name.startsWith('BCU_Floor') && !obj.name.startsWith('BCU_Ceiling') && !obj.name.includes('Glass')
      obj.receiveShadow = true
      const orig = obj.material
      if (!(orig instanceof MeshStandardMaterial)) return
      const key = (orig.name || '').toLowerCase()
      let m: MeshStandardMaterial = orig.clone()
      if (key.includes('bu_awning_canvas')) {
        m.map = textures.awning
        m.color.set('#ffffff')
        m.roughness = 0.88
        m.side = DoubleSide
      } else if (key.includes('bu_sign_face') || key.includes('bu_menu_face')) {
        // Rendered via razor-crisp planar UV overlays right in front of the backing plate.
        m.color.set('#0e231d')
        m.roughness = 0.55
      } else if (key.includes('bu_artwork_l')) {
        m.map = textures.artL; m.color.set('#ffffff'); m.roughness = 0.46
      } else if (key.includes('bu_artwork_r')) {
        m.map = textures.artR; m.color.set('#ffffff'); m.roughness = 0.46
      } else if (key.includes('bu_stucco') || key.includes('bu_plaster')) {
        m.normalMap = textures.stone.normalMap
        m.roughnessMap = textures.stone.roughnessMap
        m.normalScale.set(0.28, 0.28)
        m.roughness = 0.80
      } else if (key.includes('bu_stone_limestone')) {
        m.map = textures.stone.map
        m.normalMap = textures.stone.normalMap
        m.normalScale.set(0.42, 0.42)
        m.color.set('#fff0dc')
        m.roughness = 0.72
      } else if (key.includes('bu_roof_terracotta')) {
        m.normalMap = textures.roof.normalMap
        m.normalScale.set(0.55, 0.55)
        m.roughness = 0.56
      } else if (key.includes('bu_wood_floor_oak')) {
        m.map = textures.floorWood.map
        m.normalMap = textures.floorWood.normalMap
        m.roughnessMap = textures.floorWood.roughnessMap
        m.normalScale.set(0.32, 0.32)
        m.color.multiplyScalar(1.22)
        m.roughness = 0.42
      } else if (key.includes('bu_wood_walnut')) {
        m.map = textures.wood.map
        m.normalMap = textures.wood.normalMap
        m.roughnessMap = textures.wood.roughnessMap
        m.normalScale.set(0.38, 0.38)
        m.roughness = 0.46
      } else if (key.includes('bu_glass_storefront') || key.includes('bu_glass_pastry')) {
        m = new MeshPhysicalMaterial({
          color: new Color(key.includes('pastry') ? '#e6fbfd' : '#d2eff0'),
          roughness: 0.04,
          metalness: 0.06,
          transparent: true,
          opacity: key.includes('pastry') ? 0.14 : 0.20,
          depthWrite: false,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          envMapIntensity: 1.85,
          side: DoubleSide,
        })
        obj.castShadow = false
      } else if (key.includes('bu_emissive_bulb')) {
        m.color.set('#fff8e0')
        m.emissive.set('#ffc968')
        m.emissiveIntensity = 3.2
        m.toneMapped = false
      } else if (key.includes('bu_emissive_cove')) {
        m.color.set('#ffeac2')
        m.emissive.set('#ffb854')
        m.emissiveIntensity = 2.0
        m.toneMapped = false
      } else if (key.includes('bu_glass_upper_warm')) {
        m.color.set('#ffe09e')
        m.emissive.set('#ffa638')
        m.emissiveIntensity = 1.65
        m.toneMapped = false
      } else if (key.includes('bu_metal_brass')) {
        m.roughness = 0.20
        m.metalness = 0.92
        m.envMapIntensity = 1.85
      } else if (key.includes('bu_marble')) {
        m.roughness = 0.14
        m.envMapIntensity = 1.65
      }
      // Attach one persistent cutaway plane so looking inside from south hides front awning/wall cleanly.
      m.clippingPlanes = [frontPlane]
      m.clipShadows = true
      obj.material = m
      disposedMats.push(m)
    })
    return { root, upper, disposedMats }
  }, [gltf, textures, frontPlane])

  const signMat = useMemo(() => new MeshStandardMaterial({
    map: textures.sign, emissiveMap: textures.sign, emissive: new Color('#fff1c8'),
    emissiveIntensity: 0.54, roughness: 0.40, clippingPlanes: [frontPlane]
  }), [textures.sign, frontPlane])
  const menuMat = useMemo(() => new MeshStandardMaterial({
    map: textures.menu, emissiveMap: textures.menu, emissive: new Color('#fff0c8'),
    emissiveIntensity: 0.52, roughness: 0.56
  }), [textures.menu])

  const lastHide = useRef<boolean | undefined>(undefined)
  useFrame(({ camera }) => {
    const inside = floorAt('d01_central', playerPos.x, playerPos.z) > 0
    const hide = cutBloomFront(inside, playerPos.z, camera.position.z)
    if (lastHide.current !== hide) {
      lastHide.current = hide
      if (model.upper) model.upper.visible = !hide
      frontPlane.constant = hide ? -4.32 : 9999
    }
  })

  useEffect(() => {
    onReady?.()
  }, [onReady])

  useEffect(() => () => {
    model.disposedMats.forEach(m => m.dispose())
    signMat.dispose(); menuMat.dispose()
    textures.awning.dispose()
    textures.sign.dispose()
    textures.menu.dispose()
    textures.artL.dispose()
    textures.artR.dispose()
    textures.floorWood.map.dispose()
    textures.floorWood.normalMap.dispose()
    textures.floorWood.roughnessMap.dispose()
  }, [model, textures, signMat, menuMat])

  const warmBoost = time === 'Night' ? 1.35 : time === 'Noon' ? 0.5 : 1.0

  return (
    <>
      <primitive object={model.root} />
      {/* Razor-crisp planar fascia sign & back-wall menu board overlays */}
      <mesh position={[2.0, 4.35, -3.44]} material={signMat}>
        <planeGeometry args={[6.12, 0.82]} />
      </mesh>
      <mesh position={[2.0, 2.76, -11.24]} material={menuMat}>
        <planeGeometry args={[3.88, 1.86]} />
      </mesh>
      <UltraPlazaStone />
      <FountainWater time={time} />
      <CoffeeSteam />
      <WindowLightShafts time={time} />
      {/* Real local warm lighting: bar pendants, window table, sofa nook, doorway plaza spill */}
      <pointLight position={[4.9, 3.05, -8.92]} color="#ffd294" intensity={18 * warmBoost} distance={9} decay={1.6} />
      <pointLight position={[-0.7, 2.95, -6.0]} color="#ffc882" intensity={14 * warmBoost} distance={7.5} decay={1.6} />
      <pointLight position={[-1.5, 2.95, -8.25]} color="#ffc684" intensity={10 * warmBoost} distance={7} decay={1.6} />
      <pointLight position={[2.0, 2.85, -2.5]} color="#ffbe72" intensity={12 * warmBoost} distance={9} decay={1.8} />
    </>
  )
}
