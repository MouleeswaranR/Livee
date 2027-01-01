import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  CanvasTexture, Color, DoubleSide, Mesh, MeshStandardMaterial, type Object3D,
  RepeatWrapping, SRGBColorSpace
} from 'three'
import { getFloorMaps } from './floors'
import {
  getHonedLimestonePbr, getHonedMarblePbr, getInteriorPlasterPbr,
  getKilnBrickPbr, getLimewashStucco, getRichWoodPbr, getSubwayTilePbr
} from './PetShelterRealism'
import { daylight, type Daylight } from './daylight'
import { registerPlazaFilter } from './PlazaSurroundings'
import { bindWorldDoors, stepWorldDoors, type DoorHandle } from './shopDoors'
import { useVisit } from './session'
import type { Point } from '../shared/scene'

// Oriented footprints matching build_phase2_central_flagship.py (glTF coords: x, -blenderY, ry = +rz)
const LEGACY_NEIGHBORS = [
  { cx: -14.5, cz: -16.0, ry: -0.22, hw: 6.25, hd: 5.8, maxY: 16.0 }, // D01_Bakery_Euro (awning tip reaches lz=5.55)
  { cx: 16.5, cz: -15.0, ry: 0.18, hw: 6.5, hd: 5.6, maxY: 14.0 },   // D01_Bookstore_Cafe
]

/** Surgically strip the two replaced legacy neighboring buildings from d01_central.glb (restored on unmount). */
export function filterLegacyNeighborBuildings(root: Object3D): () => void {
  return registerPlazaFilter(root, 'plazaNeighbors', (name, mx, my, mz) => {
    if (/plaza_cobble|grass_lush|stone_sandstone|stone_cobble_border|bark_|foliage_|sakura_/.test(name)) return false
    if (my < 0.04) return false
    // Never touch Bloom Café's footprint.
    if (mx > -3.6 && mx < 7.6 && mz > -18.5 && mz < -3.6) return false
    for (const b of LEGACY_NEIGHBORS) {
      if (my > b.maxY) continue
      const dx = mx - b.cx, dz = mz - b.cz
      const c = Math.cos(b.ry), s = Math.sin(b.ry)
      const lx = dx * c - dz * s
      const lz = dx * s + dz * c
      if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) return true
    }
    return false
  })
}

function makeCanvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  draw(cv.getContext('2d')!)
  const t = new CanvasTexture(cv)
  t.colorSpace = SRGBColorSpace
  t.flipY = false
  t.anisotropy = 8
  return t
}

/** Bloom-Café-parity 1024x512 woven striped canvas awning texture with weave grain & gold hem piping. */
export function makeWovenAwningTex(stripeA: [string, string, string], stripeB: [string, string, string]) {
  const t = makeCanvasTex(1024, 512, c => {
    for (let i = 0; i < 8; i++) {
      const x = i * 128
      const g = c.createLinearGradient(x, 0, x + 128, 0)
      const cols = i % 2 ? stripeB : stripeA
      cols.forEach((v, j) => g.addColorStop(j / 2, v))
      c.fillStyle = g
      c.fillRect(x, 0, 128, 512)
      c.fillStyle = 'rgba(255,240,214,0.08)'
      for (let j = 0; j < 128; j += 4) c.fillRect(x + j, 0, 1, 512)
    }
    c.fillStyle = 'rgba(18,11,18,0.09)'
    for (let j = 0; j < 512; j += 4) c.fillRect(0, j, 1024, 1)
    c.fillStyle = '#e7b15e'
    c.fillRect(0, 496, 1024, 10)
  })
  t.wrapS = RepeatWrapping
  t.repeat.x = 1
  return t
}

export function makeNeighborSignTex(title: string, subtitle: string, bgTop: string, bgBot: string, accent: string) {
  return makeCanvasTex(2048, 256, c => {
    const g = c.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, bgTop); g.addColorStop(0.5, bgBot); g.addColorStop(1, bgTop)
    c.fillStyle = g; c.fillRect(0, 0, 2048, 256)
    c.strokeStyle = accent; c.lineWidth = 10; c.strokeRect(14, 14, 2020, 228)
    c.lineWidth = 3; c.strokeRect(28, 28, 1992, 200)
    c.fillStyle = '#fff0cb'; c.textAlign = 'center'
    c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowOffsetY = 5; c.shadowBlur = 8
    c.font = 'bold 126px Georgia, serif'
    c.fillText(title, 1024, 142)
    c.shadowBlur = 0; c.shadowOffsetY = 0
    c.fillStyle = accent; c.font = 'italic 42px Georgia, serif'
    c.fillText(subtitle, 1024, 204)
    for (const s of [-1, 1]) {
      c.save(); c.translate(1024 + s * 760, 128); c.scale(s, 1)
      c.strokeStyle = accent; c.lineWidth = 5
      c.beginPath(); c.moveTo(-40, 0); c.quadraticCurveTo(20, -28, 92, 0); c.stroke()
      c.beginPath(); c.arc(105, 0, 8, 0, Math.PI * 2); c.fillStyle = accent; c.fill()
      c.restore()
    }
  })
}

export function makeNeighborBladeTex(label: string, bg: string, accent: string) {
  return makeCanvasTex(512, 384, c => {
    c.fillStyle = bg; c.fillRect(0, 0, 512, 384)
    c.strokeStyle = accent; c.lineWidth = 12; c.strokeRect(16, 16, 480, 352)
    c.lineWidth = 3; c.strokeRect(32, 32, 448, 320)
    c.fillStyle = '#fff1cf'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'bold 88px Georgia, serif'
    c.fillText(label, 256, 196)
  })
}

export function makeNeighborArtTex(bakery: boolean) {
  return makeCanvasTex(512, 640, c => {
    const g = c.createLinearGradient(0, 0, 0, 640)
    if (bakery) { g.addColorStop(0, '#f4d2a6'); g.addColorStop(1, '#c97e56') }
    else { g.addColorStop(0, '#21453d'); g.addColorStop(1, '#0e221e') }
    c.fillStyle = g; c.fillRect(0, 0, 512, 640)
    if (bakery) {
      c.fillStyle = '#6b2834'; c.beginPath(); c.ellipse(256, 360, 150, 92, -0.15, 0, Math.PI * 2); c.fill()
      c.fillStyle = '#e5a454'; c.beginPath(); c.ellipse(256, 344, 134, 76, -0.15, 0, Math.PI * 2); c.fill()
      c.strokeStyle = '#f8e6be'; c.lineWidth = 8
      for (const d of [-45, 0, 45]) {
        c.beginPath(); c.moveTo(220 + d, 290); c.lineTo(255 + d, 395); c.stroke()
      }
    } else {
      c.strokeStyle = '#e4bc72'; c.lineWidth = 6
      c.beginPath(); c.moveTo(256, 560); c.quadraticCurveTo(220, 320, 290, 110); c.stroke()
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? '#e9b0a6' : '#a9c698'
        c.beginPath(); c.ellipse(256 + (i % 2 ? 42 : -42), 180 + i * 44, 34, 14, i % 2 ? -0.5 : 0.5, 0, Math.PI * 2); c.fill()
      }
    }
  })
}

export function makeNeighborChalkTex(heading: string, lines: [string, string][], tagline: string) {
  return makeCanvasTex(512, 768, c => {
    const g = c.createLinearGradient(0, 0, 512, 768)
    g.addColorStop(0, '#18231f'); g.addColorStop(1, '#101714')
    c.fillStyle = g; c.fillRect(0, 0, 512, 768)
    c.strokeStyle = 'rgba(244,236,214,0.72)'; c.lineWidth = 5; c.strokeRect(22, 22, 468, 724)
    c.strokeStyle = 'rgba(232,184,104,0.55)'; c.lineWidth = 2; c.strokeRect(34, 34, 444, 700)
    c.fillStyle = '#f8e4a8'; c.textAlign = 'center'
    c.font = 'italic 54px Georgia'; c.fillText(heading, 256, 118)
    c.strokeStyle = 'rgba(248,228,168,0.55)'; c.lineWidth = 3
    c.beginPath(); c.moveTo(86, 148); c.lineTo(426, 148); c.stroke()
    c.font = '34px Georgia'
    lines.forEach(([name, price], i) => {
      const y = 248 + i * 82
      c.fillStyle = '#f3efe4'
      c.textAlign = 'left'; c.fillText(name, 62, y)
      c.textAlign = 'right'; c.fillText(price, 450, y)
    })
    c.textAlign = 'center'; c.fillStyle = '#e7b865'; c.font = 'italic 30px Georgia'
    c.fillText(tagline, 256, 682)
  })
}

export function PlazaNeighbors({
  tier, time, baseRoot, getPlayerPos
}: {
  tier: 'low' | 'full'
  time: Daylight
  baseRoot: Object3D
  getPlayerPos?: () => Point
}) {
  const gltf = useLoader(GLTFLoader, `/models/districts/plaza_neighbors_${tier}.glb`)
  const reduced = useVisit(s => s.reduced)
  const glow = daylight[time].glow
  const isFull = tier === 'full'
  const doorsRef = useRef<DoorHandle[]>([])

  const assets = useMemo(() => ({
    awningRose: makeWovenAwningTex(['#7a2234', '#ad3d54', '#922e43'], ['#dfc9a8', '#fff2d8', '#eedbb8']),
    awningTeal: makeWovenAwningTex(['#103b37', '#26736a', '#195a52'], ['#dcd2bc', '#fff6e2', '#ede1c4']),
    bakerySign: makeNeighborSignTex('Rose Bakery', '· BOULANGERIE & PATISSERIE ·', '#3e121d', '#632132', '#e7b865'),
    bookSign: makeNeighborSignTex('Folio & Tea', '· BOOKS · TEA · CLASSICS ·', '#0e2c2a', '#1b4a46', '#e7b865'),
    bladeBakery: makeNeighborBladeTex('BAKERY', '#4a1824', '#e7b865'),
    bladeBook: makeNeighborBladeTex('BOOKS', '#123936', '#e7b865'),
    artBakery: makeNeighborArtTex(true),
    artBook: makeNeighborArtTex(false),
    chalkBakery: makeNeighborChalkTex('Rose Bakery', [['Sourdough', '€5'], ['Croissant', '€3'], ['Brioche', '€4'], ['Berry Tart', '€6']], 'Warm from the oven'),
    chalkBook: makeNeighborChalkTex('Folio & Tea', [['Classics', '€9'], ['Earl Grey', '€4'], ['Poems', '€7'], ['Matcha', '€5']], 'Browse & sip inside'),
    plaster: isFull ? getInteriorPlasterPbr() : null,
    stucco: isFull ? getLimewashStucco() : null,
    limestone: isFull ? getHonedLimestonePbr() : null,
    brick: isFull ? getKilnBrickPbr() : null,
    subway: isFull ? getSubwayTilePbr() : null,
    marble: isFull ? getHonedMarblePbr() : null,
    roof: isFull ? getFloorMaps('cobblestone_floor_001', 2.2, 2.2) : null,
    wood: isFull ? getRichWoodPbr() : null,
  }), [isFull])

  useEffect(() => filterLegacyNeighborBuildings(baseRoot), [baseRoot])

  const model = useMemo(() => {
    const root = gltf.scene.clone(true)
    const mats: MeshStandardMaterial[] = []
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const orig = obj.material
      if (!(orig instanceof MeshStandardMaterial)) return
      const key = (orig.name || '').toLowerCase()
      const m = orig.clone()
      obj.castShadow = isFull && !key.includes('emissive') && !key.includes('glass_') && !key.includes('window_warm')
      obj.receiveShadow = isFull && !key.includes('emissive') && !key.includes('window_warm')

      if (key.includes('nb_awning_rose')) {
        m.map = assets.awningRose; m.color.set('#ffffff'); m.side = DoubleSide; m.roughness = 0.88
      } else if (key.includes('nb_awning_teal')) {
        m.map = assets.awningTeal; m.color.set('#ffffff'); m.side = DoubleSide; m.roughness = 0.88
      } else if (key.includes('nb_sign_bakery')) {
        m.map = assets.bakerySign; m.emissiveMap = assets.bakerySign; m.emissive.set('#ffeab8')
        m.emissiveIntensity = 0.22 + glow * 0.26; m.color.set('#ffffff'); m.roughness = 0.40
      } else if (key.includes('nb_sign_bookshop')) {
        m.map = assets.bookSign; m.emissiveMap = assets.bookSign; m.emissive.set('#ffeab8')
        m.emissiveIntensity = 0.22 + glow * 0.26; m.color.set('#ffffff'); m.roughness = 0.40
      } else if (key.includes('nb_blade_bakery')) {
        m.map = assets.bladeBakery; m.color.set('#ffffff'); m.roughness = 0.44
      } else if (key.includes('nb_blade_bookshop')) {
        m.map = assets.bladeBook; m.color.set('#ffffff'); m.roughness = 0.44
      } else if (key.includes('nb_art_bakery')) {
        m.map = assets.artBakery; m.color.set('#ffffff'); m.roughness = 0.46
      } else if (key.includes('nb_art_bookshop')) {
        m.map = assets.artBook; m.color.set('#ffffff'); m.roughness = 0.46
      } else if (key.includes('nb_chalk_bakery')) {
        m.map = assets.chalkBakery; m.color.set('#ffffff'); m.roughness = 0.86
      } else if (key.includes('nb_chalk_bookshop')) {
        m.map = assets.chalkBook; m.color.set('#ffffff'); m.roughness = 0.86
      } else if (key.includes('nb_glass_')) {
        m.transparent = true
        m.opacity = key.includes('pastry') ? 0.14 : key.includes('upper') ? 0.16 : 0.18
        m.depthWrite = false; m.roughness = 0.06; m.envMapIntensity = 1.5; m.side = DoubleSide
      } else if (key.includes('nb_emissive_lamp')) {
        m.color.set('#fff3d6'); m.emissive.set('#ffc168'); m.emissiveIntensity = 1.05 + glow * 1.15
      } else if (key.includes('nb_emissive_cove')) {
        m.color.set('#f4dfc0'); m.emissive.set('#ffb864'); m.emissiveIntensity = 0.25 + glow * 0.45
      } else if (key.includes('nb_emissive_hearth')) {
        m.color.set('#ff6c1e'); m.emissive.set('#e84d12'); m.emissiveIntensity = 1.55 + glow * 0.85
      } else if (key.includes('nb_window_warm')) {
        m.emissive.set('#ffbb66'); m.emissiveIntensity = 0.35 + glow * 0.65
      } else if (key.includes('nb_interior_wall_')) {
        // Real painted mineral plaster: ZERO self-emission so lamps & corners carve natural depth!
        if (isFull && assets.plaster) {
          m.map = assets.plaster.map
          m.normalMap = assets.plaster.normalMap; m.roughnessMap = assets.plaster.roughnessMap
          m.normalScale.set(0.16, 0.16)
        }
        m.emissive.set('#000000'); m.emissiveIntensity = 0
        m.roughness = 0.88
      } else if (key.includes('nb_leaf')) {
        m.side = DoubleSide
      } else if (isFull && assets.brick && key.includes('nb_brick_')) {
        m.map = assets.brick.map
        m.normalMap = assets.brick.normalMap; m.roughnessMap = assets.brick.roughnessMap
        m.color.set('#ebe0d8')
        m.normalScale.set(0.46, 0.46)
        m.roughness = 0.88
      } else if (isFull && assets.subway && key.includes('nb_tile_back')) {
        m.map = assets.subway.map
        m.normalMap = assets.subway.normalMap; m.roughnessMap = assets.subway.roughnessMap
        m.color.set('#f6f0e6')
        m.normalScale.set(0.28, 0.28)
        m.roughness = 0.26
      } else if (isFull && assets.marble && key.includes('nb_tile_floor_')) {
        m.map = assets.marble.map
        m.normalMap = assets.marble.normalMap; m.roughnessMap = assets.marble.roughnessMap
        m.normalScale.set(0.12, 0.12)
        m.roughness = 0.32
      } else if (isFull && assets.limestone && key.includes('nb_stone_limestone')) {
        m.map = assets.limestone.map
        m.normalMap = assets.limestone.normalMap; m.roughnessMap = assets.limestone.roughnessMap
        m.normalScale.set(0.22, 0.22)
        m.roughness = 0.78
      } else if (isFull && assets.stucco && (key.includes('nb_stucco_') || key.includes('nb_stone_'))) {
        m.map = assets.stucco.map
        m.normalMap = assets.stucco.normalMap; m.roughnessMap = assets.stucco.roughnessMap
        m.normalScale.set(0.20, 0.20)
        m.roughness = 0.84
      } else if (isFull && assets.wood && key.includes('nb_wood_')) {
        if (key.includes('floor')) {
          m.map = assets.wood.map
          m.normalMap = assets.wood.normalMap
          m.roughnessMap = assets.wood.roughnessMap
          m.color.set('#b89778')
          m.normalScale.set(0.26, 0.26)
          m.roughness = 0.44
        } else {
          // Subtle satin painted/stained timber normal without plank seams striping vertical paneling
          m.normalMap = assets.wood.normalMap
          m.normalScale.set(0.08, 0.08)
          m.roughness = key.includes('bordeaux') || key.includes('teal') ? 0.40 : 0.46
        }
      } else if (isFull && assets.roof && key.includes('nb_roof_slate')) {
        m.normalMap = assets.roof.normalMap
        m.normalScale.set(0.50, 0.50)
        m.roughness = 0.50
      } else if (key.includes('nb_metal_brass') || key.includes('nb_metal_chrome')) {
        m.roughness = key.includes('chrome') ? 0.16 : 0.24; m.metalness = 0.92; m.envMapIntensity = 1.65
      } else if (key.includes('nb_marble')) {
        if (isFull && assets.marble) {
          m.map = assets.marble.map
          m.normalMap = assets.marble.normalMap; m.roughnessMap = assets.marble.roughnessMap
          m.normalScale.set(0.10, 0.10)
        }
        m.roughness = 0.18; m.envMapIntensity = 1.45
      }
      obj.material = m
      mats.push(m)
    })
    return { root, mats, doors: bindWorldDoors(root) }
  }, [gltf, assets, isFull, glow])

  useEffect(() => {
    doorsRef.current = model.doors
    return () => { doorsRef.current = [] }
  }, [model])

  useFrame(({ gl }, dt) => {
    if (!doorsRef.current.length) return
    const open = stepWorldDoors(doorsRef.current, getPlayerPos ? getPlayerPos() : null, dt, reduced)
    const val = open.join(',')
    if (gl.domElement.dataset.openShopDoor !== val) gl.domElement.dataset.openShopDoor = val
  })

  useEffect(() => () => {
    model.mats.forEach(m => m.dispose())
    assets.awningRose.dispose(); assets.awningTeal.dispose()
    assets.bakerySign.dispose(); assets.bookSign.dispose()
    assets.bladeBakery.dispose(); assets.bladeBook.dispose()
    assets.artBakery.dispose(); assets.artBook.dispose()
    assets.chalkBakery.dispose(); assets.chalkBook.dispose()
  }, [model, assets])

  const washColor = useMemo(() => new Color('#ffc884'), [])

  return (
    <>
      <primitive object={model.root} />
      {isFull && (
        <>
          {/* Sculpted warm 2700K interior pools + firelight locked cleanly to exact firebox mouths */}
          <pointLight position={[-15.5, 2.85, -10.8]} color={washColor} intensity={glow * 12} distance={8.5} decay={1.8} />
          <pointLight position={[-15.1, 2.85, -13.8]} color="#ffd5a4" intensity={6.5 + glow * 9} distance={8.2} decay={1.8} />
          <pointLight position={[-14.04, 1.52, -19.42]} color="#ff7a28" intensity={5.5 + glow * 4.5} distance={5.6} decay={2.0} />
          <pointLight position={[17.3, 2.95, -10.0]} color={washColor} intensity={glow * 12} distance={8.5} decay={1.8} />
          <pointLight position={[17.0, 2.85, -13.0]} color="#ffd5a4" intensity={6.5 + glow * 9} distance={8.2} decay={1.8} />
          <pointLight position={[14.15, 0.56, -18.95]} color="#ff7a28" intensity={5.5 + glow * 4.5} distance={5.2} decay={2.0} />
        </>
      )}
    </>
  )
}
