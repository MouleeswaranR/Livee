import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide,
  Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, Points, PointsMaterial,
  ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace
} from 'three'
import { getFloorMaps } from './floors'
import { getRichWoodPbr } from './PetShelterRealism'
import { getGlowTexture } from './Atmosphere'
import { daylight, type Daylight } from './daylight'
import { useVisit } from './session'
import { filterLegacyPlazaProps, FountainRipples, makeAwningTex } from './PlazaSurroundings'

function makeTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  draw(cv.getContext('2d')!)
  const t = new CanvasTexture(cv)
  t.colorSpace = SRGBColorSpace
  t.flipY = false
  t.anisotropy = 8
  return t
}

/** Radial coastal turquoise & terracotta tile mosaic inside the Renaissance fountain basin. */
function makeMosaicTex() {
  return makeTex(1024, 1024, c => {
    const cx = 512, cy = 512
    c.fillStyle = '#185e6c'
    c.fillRect(0, 0, 1024, 1024)
    const rings: [number, string, number][] = [
      [496, '#d9b58b', 64], [462, '#1f7484', 56], [420, '#85d5df', 48],
      [352, '#c86c43', 36], [308, '#f0e2c6', 32], [250, '#166070', 28],
      [182, '#5cc3d0', 20], [116, '#e2b562', 16]
    ]
    for (const [r, col, tiles] of rings) {
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = col; c.fill()
      c.strokeStyle = 'rgba(14,40,48,0.45)'; c.lineWidth = 3
      for (let i = 0; i < tiles; i++) {
        const a = (i / tiles) * Math.PI * 2
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke()
      }
      c.beginPath(); c.arc(cx, cy, r - 6, 0, Math.PI * 2); c.stroke()
    }
    // Central 8-point coastal compass rose
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      c.save(); c.translate(cx, cy); c.rotate(a)
      c.beginPath(); c.moveTo(0, 0); c.lineTo(28, 34); c.lineTo(0, 148); c.lineTo(-28, 34); c.closePath()
      c.fillStyle = i % 2 ? '#c4633a' : '#f6df98'; c.fill()
      c.restore()
    }
  })
}

/** Gilded "Sunbeam Plaza" Welcome Arch crest plaque. */
function makeArchSignTex() {
  return makeTex(2048, 512, c => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, '#0f2823'); g.addColorStop(0.5, '#1b443b'); g.addColorStop(1, '#0c201c')
    c.fillStyle = g; c.fillRect(0, 0, 2048, 512)
    c.strokeStyle = '#e7b865'; c.lineWidth = 14; c.strokeRect(20, 20, 2008, 472)
    c.lineWidth = 4; c.strokeRect(42, 42, 1964, 428)
    c.fillStyle = '#ffeab8'; c.textAlign = 'center'
    c.shadowColor = '#040a08'; c.shadowOffsetY = 8; c.shadowBlur = 12
    c.font = 'bold 172px Georgia'
    c.fillText('Sunbeam Plaza', 1024, 286)
    c.shadowBlur = 0; c.shadowOffsetY = 0
    c.fillStyle = '#e7b865'; c.font = 'italic 54px Georgia'
    c.fillText('·  EST. SUNBEAM CITY  ·', 1024, 388)
    for (const s of [-1, 1]) {
      c.save(); c.translate(1024 + s * 760, 256); c.scale(s, 1)
      c.strokeStyle = '#e7b865'; c.lineWidth = 5
      c.beginPath(); c.moveTo(-60, 0); c.quadraticCurveTo(20, -40, 120, 0); c.stroke()
      c.beginPath(); c.arc(135, 0, 12, 0, Math.PI * 2); c.fill()
      c.restore()
    }
  })
}

/** Artisan market stall hanging signboard texture. */
function makeStallSignTex(title: string, subtitle: string, bg: string, accent: string) {
  return makeTex(1024, 256, c => {
    c.fillStyle = bg; c.fillRect(0, 0, 1024, 256)
    c.strokeStyle = accent; c.lineWidth = 10; c.strokeRect(12, 12, 1000, 232)
    c.lineWidth = 3; c.strokeRect(26, 26, 972, 204)
    c.fillStyle = '#fff1d2'; c.textAlign = 'center'
    c.font = 'bold 88px Georgia'; c.fillText(title, 512, 124)
    c.fillStyle = accent; c.font = 'italic 38px Georgia'; c.fillText(subtitle, 512, 190)
  })
}

/** Parisian A-frame sidewalk chalkboard menu texture. */
function makeChalkTex(heading: string, lines: [string, string][], tagline: string) {
  return makeTex(512, 768, c => {
    const g = c.createLinearGradient(0, 0, 512, 768)
    g.addColorStop(0, '#18221e'); g.addColorStop(1, '#101714')
    c.fillStyle = g; c.fillRect(0, 0, 512, 768)
    c.strokeStyle = 'rgba(244,236,214,0.68)'; c.lineWidth = 5; c.strokeRect(22, 22, 468, 724)
    c.strokeStyle = 'rgba(232,184,104,0.55)'; c.lineWidth = 2; c.strokeRect(34, 34, 444, 700)
    c.fillStyle = '#f8e4a8'; c.textAlign = 'center'
    c.font = 'italic 54px Georgia'; c.fillText(heading, 256, 118)
    c.strokeStyle = 'rgba(248,228,168,0.55)'; c.lineWidth = 3
    c.beginPath(); c.moveTo(86, 148); c.lineTo(426, 148); c.stroke()
    c.textAlign = 'left'; c.fillStyle = '#f3efe4'; c.font = '34px Georgia'
    lines.forEach(([name, price], i) => {
      const y = 240 + i * 74
      c.textAlign = 'left'; c.fillText(name, 62, y)
      c.textAlign = 'right'; c.fillText(price, 450, y)
      c.strokeStyle = 'rgba(243,239,228,0.16)'; c.lineWidth = 1.5
      c.beginPath(); c.moveTo(62, y + 18); c.lineTo(450, y + 18); c.stroke()
    })
    c.textAlign = 'center'; c.fillStyle = '#e7b865'; c.font = 'italic 30px Georgia'
    c.fillText(tagline, 256, 672)
  })
}

/** Illustrated Sunbeam City map poster for the octagonal Info Pavilion vitrines. */
function makeMapTex() {
  return makeTex(1024, 1024, c => {
    c.fillStyle = '#f0e5cc'; c.fillRect(0, 0, 1024, 1024)
    c.strokeStyle = '#6c5234'; c.lineWidth = 18; c.strokeRect(18, 18, 988, 988)
    c.fillStyle = '#92d2d8'; c.fillRect(42, 748, 940, 234)
    c.fillStyle = '#d8e4b6'; c.fillRect(42, 42, 940, 320)
    // Main avenues
    c.strokeStyle = '#cbb792'; c.lineWidth = 42
    c.beginPath(); c.moveTo(42, 512); c.lineTo(982, 512); c.moveTo(512, 42); c.lineTo(512, 982); c.stroke()
    c.strokeStyle = '#fff6df'; c.lineWidth = 4; c.setLineDash([18, 14])
    c.beginPath(); c.moveTo(42, 512); c.lineTo(982, 512); c.moveTo(512, 42); c.lineTo(512, 982); c.stroke()
    c.setLineDash([])
    // Districts
    const pins: [number, number, string, string][] = [
      [512, 470, '#c84b3e', 'YOU ARE HERE · Central Plaza'],
      [250, 480, '#2a6c64', 'Residential'],
      [780, 460, '#a66d24', 'Market Square'],
      [512, 220, '#3a7a3a', 'Botanical Garden'],
      [512, 820, '#1f6e86', 'Sunset Beach'],
      [220, 220, '#7c4c8a', 'Mountain Camp'],
      [810, 210, '#3c5f8c', 'Library'],
    ]
    pins.forEach(([x, y, col, label]) => {
      c.fillStyle = col; c.beginPath(); c.arc(x, y, 22, 0, Math.PI * 2); c.fill()
      c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke()
      c.fillStyle = '#2c2016'; c.font = 'bold 26px Georgia'; c.textAlign = 'center'
      c.fillText(label, x, y + 48)
    })
    c.fillStyle = '#183f38'; c.font = 'bold 54px Georgia'; c.textAlign = 'center'
    c.fillText('SUNBEAM CITY', 512, 108)
  })
}

/** Community bulletin corkboard canvas with pinned flyers, jazz poster, polaroids & pushpins. */
function makeNoticeTex() {
  return makeTex(1024, 576, c => {
    c.fillStyle = '#a07248'; c.fillRect(0, 0, 1024, 576)
    c.fillStyle = 'rgba(72,42,18,0.20)'
    for (let i = 0; i < 1600; i++) c.fillRect((i * 73) % 1024, (i * 199) % 576, 3, 3)
    const drawCard = (x: number, y: number, w: number, h: number, rot: number, bg: string, title: string, line: string, pin: string) => {
      c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(rot)
      c.shadowColor = 'rgba(0,0,0,0.32)'; c.shadowBlur = 10; c.shadowOffsetY = 6
      c.fillStyle = bg; c.fillRect(-w / 2, -h / 2, w, h)
      c.shadowBlur = 0; c.shadowOffsetY = 0
      c.fillStyle = '#24302b'; c.textAlign = 'center'; c.font = 'bold 28px Georgia'
      c.fillText(title, 0, -18)
      c.font = '20px Georgia'; c.fillStyle = '#4a433c'
      c.fillText(line, 0, 26)
      c.fillStyle = pin; c.beginPath(); c.arc(0, -h / 2 + 18, 9, 0, Math.PI * 2); c.fill()
      c.restore()
    }
    drawCard(54, 48, 280, 220, -0.05, '#fbf0d4', 'JAZZ AT BLOOM', 'Fri 7 PM · Patio', '#c93832')
    drawCard(372, 42, 290, 238, 0.04, '#fae0e0', 'SUNSET WALK', 'Meet at Arch · Sat', '#d9a441')
    drawCard(696, 56, 268, 214, -0.03, '#dcecd8', 'FLOWER SWAP', 'East Stall · Sun', '#2b6c64')
    drawCard(88, 308, 264, 210, 0.06, '#dce8f4', 'BOOK CLUB', 'Library · Wed 6 PM', '#c93832')
    drawCard(400, 316, 240, 200, -0.04, '#fff6e4', 'BAKERY FRESH', 'Croissants 8 AM', '#d9a441')
    drawCard(682, 302, 276, 220, 0.05, '#f6e0ea', 'ADOPT A PET', 'Shelter Square', '#2b6c64')
  })
}

/** Rising golden-hour fountain splash mist & water sparkle sprites. */
function FountainMist() {
  const reduced = useVisit(s => s.reduced)
  const tex = useMemo(getGlowTexture, [])
  const mat = useMemo(() => new SpriteMaterial({
    map: tex, color: new Color('#e8fbff'), transparent: true, opacity: 0.24, depthWrite: false, blending: AdditiveBlending
  }), [tex])
  const refs = useRef<(Sprite | null)[]>([])
  const count = 12
  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    refs.current.forEach((sp, i) => {
      if (!sp) return
      const a = (i / count) * Math.PI * 2 + t * 0.25
      const cyc = (t * 0.65 + i * 0.23) % 1
      sp.position.set(-5.8 + Math.cos(a) * (1.28 + cyc * 0.35), 0.72 + cyc * 0.68, -1.0 + Math.sin(a) * (1.28 + cyc * 0.35))
      const sc = 0.26 + cyc * 0.42
      sp.scale.set(sc, sc, 1)
    })
  })
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <sprite key={i} ref={el => { refs.current[i] = el }} position={[-5.8, 0.85, -1.0]} scale={[0.35, 0.35, 1]} material={mat} />
      ))}
    </>
  )
}

/** Gentle warm drifting dusk/night fireflies & golden dust motes around lamps, arch & fountain. */
function PlazaMotes({ time }: { time: Daylight }) {
  const reduced = useVisit(s => s.reduced)
  const show = time !== 'Noon'
  const ref = useRef<Points>(null)
  const base = useMemo(() => {
    const n = 90
    const arr = new Float32Array(n * 3)
    const phase = new Float32Array(n)
    let seed = 4201
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
    for (let i = 0; i < n; i++) {
      arr[i * 3] = -14 + rnd() * 28
      arr[i * 3 + 1] = 0.9 + rnd() * 4.4
      arr[i * 3 + 2] = -10 + rnd() * 22
      phase[i] = rnd() * Math.PI * 2
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(arr.slice(), 3))
    return { geo: g, origin: arr, phase, n }
  }, [])
  const mat = useMemo(() => new PointsMaterial({
    color: new Color(time === 'Night' ? '#ffd982' : '#ffe6a8'),
    size: time === 'Night' ? 0.14 : 0.10,
    map: getGlowTexture(),
    transparent: true,
    opacity: time === 'Night' ? 0.78 : 0.42,
    depthWrite: false,
    blending: AdditiveBlending,
  }), [time])
  useFrame(({ clock }) => {
    if (reduced || !ref.current) return
    const t = clock.elapsedTime
    const attr = base.geo.getAttribute('position') as BufferAttribute
    for (let i = 0; i < base.n; i++) {
      const ph = base.phase[i]
      attr.setXYZ(
        i,
        base.origin[i * 3] + Math.sin(t * 0.42 + ph) * 0.35,
        base.origin[i * 3 + 1] + Math.sin(t * 0.65 + ph * 1.4) * 0.22,
        base.origin[i * 3 + 2] + Math.cos(t * 0.38 + ph) * 0.35
      )
    }
    attr.needsUpdate = true
  })
  useEffect(() => () => { base.geo.dispose(); mat.dispose() }, [base, mat])
  if (!show) return null
  return <points ref={ref} geometry={base.geo} material={mat} />
}

/** Subtle glossy wet-stone reflection ring around the fountain splash perimeter. */
function WetFountainApron() {
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        float ring = smoothstep(0.45, 0.56, r) * smoothstep(1.0, 0.62, r);
        gl_FragColor = vec4(vec3(0.08, 0.09, 0.11), ring * 0.34);
      }
    `,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `
  }), [])
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <mesh position={[-5.8, 0.015, -1.0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} renderOrder={1}>
      <circleGeometry args={[3.95, 48]} />
    </mesh>
  )
}

/** Soft additive lantern halos on the 6 Victorian streetlamps & twin Welcome Arch chandeliers. */
function UltraLanternHalos({ glow }: { glow: number }) {
  const reduced = useVisit(s => s.reduced)
  const tex = useMemo(getGlowTexture, [])
  const mat = useMemo(() => new SpriteMaterial({
    map: tex, blending: AdditiveBlending, transparent: true, depthWrite: false,
    color: new Color('#ffcf84'), opacity: Math.min(0.82, glow * 1.05)
  }), [tex, glow])
  const refs = useRef<(Sprite | null)[]>([])
  const spots: [number, number, number, number][] = [
    [-3.2, 4.05, -3.6, 1.55], [8.2, 4.05, -2.2, 1.55], [-3.8, 4.05, 6.8, 1.55],
    [4.6, 4.05, 6.8, 1.55], [-11.0, 4.05, -4.5, 1.45], [14.5, 4.05, 1.5, 1.45],
    [-3.78, 5.10, 13.5, 2.05], [3.78, 5.10, 13.5, 2.05],
  ]
  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    refs.current.forEach((sp, i) => {
      if (!sp) return
      const s = spots[i][3] * (1 + Math.sin(t * 3.8 + i * 1.7) * 0.04)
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

export function UltraPlazaSurroundings({
  time, baseRoot, filterBase = true
}: {
  time: Daylight
  baseRoot: Object3D
  filterBase?: boolean
}) {
  const gl = useThree(s => s.gl)
  const gltf = useLoader(GLTFLoader, '/models/districts/plaza_surroundings_ultra.glb')
  const glow = daylight[time].glow

  const assets = useMemo(() => ({
    awningMustard: makeAwningTex(['#b67b1f', '#dca034', '#c58724'], ['#e0cfb0', '#fff4dc', '#f1e2c4']),
    awningTeal: makeAwningTex(['#114b46', '#26756b', '#1b5f57'], ['#e2d9c6', '#fff8e8', '#f0e7d4']),
    mosaic: makeMosaicTex(),
    archSign: makeArchSignTex(),
    bakerySign: makeStallSignTex('BAKERY', 'Fresh Croissants & Sourdough', '#2b1e16', '#e6b25e'),
    floristSign: makeStallSignTex('FLOWERS', 'Bouquets · Citrus · Herbs', '#14302a', '#e6b25e'),
    chalkW: makeChalkTex('Morning Menu', [['Espresso', '€3'], ['Rose Latte', '€5'], ['Croissant', '€4'], ['Almond Tart', '€5'], ['Iced Matcha', '€5']], 'Served on the sunny terrace'),
    chalkE: makeChalkTex('Golden Hour', [['Vanilla Brew', '€5'], ['Hot Cocoa', '€4'], ['Macaron Box', '€8'], ['Citrus Spritz', '€6'], ['Jazz at 7PM', 'Free']], 'Two seats by the window'),
    mapTex: makeMapTex(),
    noticeTex: makeNoticeTex(),
    stone: getFloorMaps('stone_tiles_02', 2.4, 2.4),
    roof: getFloorMaps('cobblestone_floor_001', 2.0, 2.0),
    wood: getRichWoodPbr(),
  }), [])

  useEffect(() => {
    if (!filterBase) return
    return filterLegacyPlazaProps(baseRoot)
  }, [baseRoot, filterBase])

  useEffect(() => {
    gl.domElement.dataset.ultraSurroundings = 'ready'
    return () => { delete gl.domElement.dataset.ultraSurroundings }
  }, [gl])

  const model = useMemo(() => {
    const root = gltf.scene.clone(true)
    const mats: MeshStandardMaterial[] = []
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const orig = obj.material
      if (!(orig instanceof MeshStandardMaterial)) return
      const key = (orig.name || '').toLowerCase()
      let m: MeshStandardMaterial = orig.clone()
      obj.castShadow = !key.includes('water_arc') && !key.includes('emissive') && !key.includes('glass_')
      obj.receiveShadow = !key.includes('emissive')

      if (key.includes('psu_stone_limestone') || key.includes('psu_stone_ashlar') || key.includes('psu_stone_marble') || key.includes('psu_stone_wet')) {
        m.normalMap = assets.stone.normalMap
        m.roughnessMap = assets.stone.roughnessMap
        m.normalScale.set(key.includes('marble') ? 0.14 : 0.42, key.includes('marble') ? 0.14 : 0.42)
        m.roughness = key.includes('wet') ? 0.15 : key.includes('marble') ? 0.16 : 0.70
      } else if (key.includes('psu_mosaic_floor')) {
        m.map = assets.mosaic
        m.color.set('#ffffff')
        m.roughness = 0.20
      } else if (key.includes('psu_wood_teak') || key.includes('psu_wood_walnut') || key.includes('psu_wood_crate')) {
        m.map = assets.wood.map
        m.normalMap = assets.wood.normalMap
        m.roughnessMap = assets.wood.roughnessMap
        m.normalScale.set(0.38, 0.38)
        m.roughness = key.includes('crate') ? 0.78 : 0.46
      } else if (key.includes('psu_roof_')) {
        m.normalMap = assets.roof.normalMap
        m.normalScale.set(0.55, 0.55)
        m.roughness = 0.54
      } else if (key.includes('psu_awning_mustard')) {
        m.map = assets.awningMustard; m.color.set('#ffffff'); m.side = DoubleSide; m.roughness = 0.86
      } else if (key.includes('psu_awning_teal')) {
        m.map = assets.awningTeal; m.color.set('#ffffff'); m.side = DoubleSide; m.roughness = 0.86
      } else if (key.includes('psu_sign_arch')) {
        m.map = assets.archSign; m.emissiveMap = assets.archSign; m.emissive.set('#ffeab8'); m.emissiveIntensity = 0.28; m.color.set('#ffffff'); m.roughness = 0.32
      } else if (key.includes('psu_sign_bakery')) {
        m.map = assets.bakerySign; m.color.set('#ffffff'); m.roughness = 0.42
      } else if (key.includes('psu_sign_florist')) {
        m.map = assets.floristSign; m.color.set('#ffffff'); m.roughness = 0.42
      } else if (key.includes('psu_sign_chalk_w')) {
        m.map = assets.chalkW; m.color.set('#ffffff'); m.roughness = 0.86
      } else if (key.includes('psu_sign_chalk_e')) {
        m.map = assets.chalkE; m.color.set('#ffffff'); m.roughness = 0.86
      } else if (key.includes('psu_sign_map')) {
        m.map = assets.mapTex; m.color.set('#ffffff'); m.roughness = 0.58
      } else if (key.includes('psu_sign_notice')) {
        m.map = assets.noticeTex; m.color.set('#ffffff'); m.roughness = 0.84
      } else if (key.includes('psu_glass_lantern') || key.includes('psu_glass_cloche')) {
        m = new MeshPhysicalMaterial({
          color: new Color(key.includes('cloche') ? '#e8fbfd' : '#fff5de'),
          roughness: 0.05, metalness: 0.05, transparent: true, opacity: key.includes('cloche') ? 0.18 : 0.22,
          depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.9, side: DoubleSide,
        })
      } else if (key.includes('psu_water_arc')) {
        m.transparent = true; m.opacity = 0.58; m.depthWrite = false; m.roughness = 0.06; m.envMapIntensity = 1.85
      } else if (key.includes('psu_emissive')) {
        m.color.set('#fff8e0')
        m.emissive.set('#ffc564')
        m.userData.bulbPower = key.includes('bulb') ? 3.2 : 2.3
        m.emissiveIntensity = m.userData.bulbPower
        m.toneMapped = false
      } else if (key.includes('psu_metal_brass') || key.includes('psu_metal_chrome') || key.includes('psu_metal_copper')) {
        m.roughness = key.includes('chrome') ? 0.12 : 0.20
        m.envMapIntensity = 1.85
      } else if (key.includes('psu_leaf_')) {
        m.side = DoubleSide
      }
      obj.material = m
      mats.push(m)
    })
    return { root, mats }
  }, [gltf, assets])

  useEffect(()=>{
    for(const material of model.mats){
      if(material.userData.bulbPower){
        material.emissiveIntensity=material.userData.bulbPower*({Dawn:.54,Noon:.035,Dusk:.83,Night:1}[time])
        material.color.set(time==='Noon'?'#d5c2ab':'#fff0cc')
      }
    }
  },[model,time])

  useEffect(() => () => {
    model.mats.forEach(m => m.dispose())
    assets.awningMustard.dispose(); assets.awningTeal.dispose()
    assets.mosaic.dispose(); assets.archSign.dispose()
    assets.bakerySign.dispose(); assets.floristSign.dispose()
    assets.chalkW.dispose(); assets.chalkE.dispose()
    assets.mapTex.dispose(); assets.noticeTex.dispose()
  }, [model, assets])

  return (
    <>
      <primitive object={model.root} />
      <WetFountainApron />
      <FountainRipples time={time} />
      <FountainMist />
      <PlazaMotes time={time} />
      <UltraLanternHalos glow={glow} />
    </>
  )
}
