import {
  BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type Object3D,
  PlaneGeometry, Shape, SphereGeometry, SRGBColorSpace, type Texture,
} from 'three'
import {
  getRiverBridges, isNearRiverBridge, ORGANIC_AVENUES, ORGANIC_FERRY_LINK,
  ORGANIC_QUARTERS, ORGANIC_TRAM_LOOP, SUNBEAM_RIVER_HALF_WIDTH,
  SUNBEAM_RIVER_SPLINE, WALKABLE_DISTRICT_ROADS, type OrganicQuarter, type Vec2,
} from '../shared/organicCity'
import { createFloorMaterial, floorForDistrict } from './floors'
import { createBermudaTurfMaterial } from './GrassField'

/**
 * Convert world (wx, wz) into a Three.js 2D Shape so `rotateX(-Math.PI / 2)`
 * maps `(wx, -wz, depth)` straight back to world `(wx, depth, wz)`.
 */
function shapeFromPolygon(pts: readonly Vec2[]): Shape {
  const s = new Shape()
  pts.forEach(([x, z], i) => {
    if (i === 0) s.moveTo(x, -z)
    else s.lineTo(x, -z)
  })
  s.closePath()
  return s
}

/**
 * Build a single non-overlapping mitered horizontal ribbon BufferGeometry in world XZ.
 * Unlike overlapping quads + cylinder caps, mitered strips have ZERO coplanar overlap,
 * completely eliminating Z-fighting/flickering at bends and junctions.
 */
function buildMiteredRibbonGeometry(line: readonly Vec2[], halfWidth: number, y: number): BufferGeometry {
  const n = line.length
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  let dist = 0

  for (let i = 0; i < n; i++) {
    const [cx, cz] = line[i]
    if (i > 0) dist += Math.hypot(cx - line[i - 1][0], cz - line[i - 1][1])

    const [px, pz] = i > 0 ? line[i - 1] : line[i]
    const [nxPt, nzPt] = i < n - 1 ? line[i + 1] : line[i]

    let dx0 = cx - px, dz0 = cz - pz
    const l0 = Math.hypot(dx0, dz0)
    if (l0 > 1e-6) { dx0 /= l0; dz0 /= l0 }

    let dx1 = nxPt - cx, dz1 = nzPt - cz
    const l1 = Math.hypot(dx1, dz1)
    if (l1 > 1e-6) { dx1 /= l1; dz1 /= l1 }

    // Left-hand normals
    const n0x = -dz0, n0z = dx0
    const n1x = -dz1, n1z = dx1
    let mx = l0 > 1e-6 && l1 > 1e-6 ? n0x + n1x : l0 > 1e-6 ? n0x : n1x
    let mz = l0 > 1e-6 && l1 > 1e-6 ? n0z + n1z : l0 > 1e-6 ? n0z : n1z
    const ml = Math.hypot(mx, mz)
    if (ml > 1e-6) { mx /= ml; mz /= ml } else { mx = 0; mz = 1 }

    // Clamp miter ratio to avoid long spikes on sharp corners
    const refNx = l1 > 1e-6 ? n1x : n0x
    const refNz = l1 > 1e-6 ? n1z : n0z
    const dot = Math.max(0.45, Math.abs(mx * refNx + mz * refNz))
    const scale = Math.min(halfWidth * 1.9, halfWidth / dot)

    pos.push(cx + mx * scale, y, cz + mz * scale)
    pos.push(cx - mx * scale, y, cz - mz * scale)
    uv.push(0, dist / 16)
    uv.push(1, dist / 16)

    if (i < n - 1) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

function addMiteredRibbon(
  group: Group,
  line: readonly Vec2[],
  halfWidth: number,
  y: number,
  mat: MeshStandardMaterial,
  receiveShadow = true,
) {
  if (line.length < 2) return
  const m = new Mesh(buildMiteredRibbonGeometry(line, halfWidth, y), mat)
  m.receiveShadow = receiveShadow
  group.add(m)
}

/** Split a polyline wherever it crosses inside any bridge or Central Plaza hero cutout. */
function splitLineExcluding(
  line: readonly Vec2[],
  shouldExclude: (x: number, z: number) => boolean,
): Vec2[][] {
  const segments: Vec2[][] = []
  let current: Vec2[] = []
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1]
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1])
    const steps = Math.max(1, Math.ceil(dist / 3.0))
    for (let s = 0; s <= steps; s++) {
      if (i > 0 && s === 0) continue
      const t = s / steps
      const px = a[0] + (b[0] - a[0]) * t
      const pz = a[1] + (b[1] - a[1]) * t
      if (shouldExclude(px, pz)) {
        if (current.length >= 2) segments.push(current)
        current = []
      } else {
        current.push([px, pz])
      }
    }
  }
  if (current.length >= 2) segments.push(current)
  return segments
}

function extrudePoly(pts: readonly Vec2[], y0: number, height: number, bevel = 0): ExtrudeGeometry {
  const geo = new ExtrudeGeometry(shapeFromPolygon(pts), {
    depth: Math.max(0.02, height),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevel > 0 ? 1 : 0,
  })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, y0, 0)
  return geo
}

function buildingColors(id: string): { wall: string; roof: string; hBase: number } {
  switch (id) {
    case 'd01_central': return { wall: '#e8d0b5', roof: '#b74929', hBase: 9.5 }
    case 'd02_residential': return { wall: '#e3b9a8', roof: '#9a4f38', hBase: 8.5 }
    case 'd03_entertainment': return { wall: '#cbb0d2', roof: '#513d63', hBase: 9.5 }
    case 'd04_nature': return { wall: '#b8c8a2', roof: '#4d6f40', hBase: 4.8 }
    case 'd05_coastal': return { wall: '#ede4d8', roof: '#346d75', hBase: 6.2 }
    case 'd06_educational': return { wall: '#cfd3e4', roof: '#464f6d', hBase: 10.5 }
    case 'd07_business': return { wall: '#aec1cf', roof: '#364652', hBase: 18.0 }
    case 'd08_creative': return { wall: '#e6c19e', roof: '#8c4b30', hBase: 8.5 }
    case 'd09_romantic': return { wall: '#f0cfd6', roof: '#964458', hBase: 5.5 }
    case 'd10_adventure': return { wall: '#c7d1ca', roof: '#3f5a52', hBase: 7.0 }
    case 'd11_community': return { wall: '#e0d6b2', roof: '#7c5d3a', hBase: 8.2 }
    case 'd12_fantasy': return { wall: '#c8b8e0', roof: '#5c4088', hBase: 11.5 }
    default: return { wall: '#dfd5c6', roof: '#5e5552', hBase: 8.0 }
  }
}

function quarterSurfaceMat(q: OrganicQuarter, overview: boolean): MeshStandardMaterial {
  if (overview) {
    return new MeshStandardMaterial({ color: q.color, roughness: 0.88, metalness: 0.0 })
  }
  if (q.id === 'd04_nature' || q.id === 'd12_fantasy') {
    const m = createBermudaTurfMaterial(120, 120, q.id === 'd12_fantasy' ? '#e7f1d4' : '#edf6db')
    m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1
    return m
  }
  if (q.id === 'd09_romantic') {
    const m = createFloorMaterial('stone_tiles_02', 90, 90, { tint: '#f6e7e9', normalStrength: 0.55 })
    m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1
    return m
  }
  const f = floorForDistrict(q.id)
  const m = createFloorMaterial(f.id, 110, 110, { tint: f.tint, normalStrength: 0.65 })
  m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1
  return m
}

function makeWaterTexture(): Texture {
  const cv = document.createElement('canvas')
  cv.width = 256; cv.height = 256
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = '#3c8c9e'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 64; i++) {
    const x = (i * 47) % 256
    const y = (i * 73) % 256
    ctx.fillStyle = i % 2 ? 'rgba(195,236,244,0.16)' : 'rgba(26,84,99,0.2)'
    ctx.beginPath()
    ctx.ellipse(x, y, 28 + (i % 20), 4 + (i % 4), 0.12, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new CanvasTexture(cv)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/**
 * Shared procedural 3D organic city generator used by BOTH:
 *  - `CityMapStage.tsx` (`overview = true`): full sculpted landmass with terraced heights,
 *    wedge sub-block buildings, landmark silhouettes, river, bridges, peninsula, and island.
 *  - `Blocks.tsx` `streetsModel()` (`overview = false`): flicker-free walkable ground layer
 *    using strictly stratified mitered ribbons (zero overlapping coplanar faces or Z-fighting),
 *    bank curbs cleanly gapped at every bridge, and continuous paved roads linking all 12 districts.
 */
export function buildOrganicCity3D(overview: boolean): Group {
  const root = new Group()
  root.name = overview ? 'OrganicCityOverview' : 'OrganicCityGround'
  const bridges = getRiverBridges()

  const seaFloorMat = new MeshStandardMaterial({ color: '#2d7a8a', roughness: 0.72, metalness: 0.05 })
  const wallBankMat = new MeshStandardMaterial({ color: '#8f7d6e', roughness: 0.92 })
  const roadMat = new MeshStandardMaterial({
    color: overview ? '#f7eee0' : '#d9cebd', roughness: 0.88,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  const roadEdgeMat = new MeshStandardMaterial({
    color: '#b4a38f', roughness: 0.92,
    polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5,
  })
  const laneMarkMat = new MeshStandardMaterial({
    color: '#f2eadb', roughness: 0.85,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })
  const bridgeStoneMat = new MeshStandardMaterial({ color: '#cbb9a4', roughness: 0.84 })
  const bridgeDeckMat = new MeshStandardMaterial({ color: '#efe3cf', roughness: 0.86 })
  const bridgeParapetMat = new MeshStandardMaterial({ color: '#9c8672', roughness: 0.9 })
  const tramMat = new MeshStandardMaterial({ color: '#a84452', roughness: 0.65 })
  const woodMat = new MeshStandardMaterial({ color: '#8b5c3e', roughness: 0.9 })
  const waterTex = makeWaterTexture()
  const riverMat = new MeshStandardMaterial({
    map: waterTex, color: '#5fb0c2', roughness: 0.22, metalness: 0.14,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  const foamMat = new MeshStandardMaterial({
    color: '#c4e4ea', roughness: 0.55,
    polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5,
  })

  // Broad surrounding ocean/bay plane below coastlines.
  const ocean = new Mesh(new PlaneGeometry(1400, 1400), seaFloorMat)
  ocean.rotation.x = -Math.PI / 2
  ocean.position.set(56, overview ? -1.4 : -0.38, 0)
  ocean.receiveShadow = true
  root.add(ocean)

  // Irregular landmass polygons for all 12 quarters — unique Y offset per quarter eliminates Z-fighting!
  ORGANIC_QUARTERS.forEach((q, qi) => {
    const topY = overview ? Math.max(0.6, q.elevation * 0.20) : -0.042 - qi * 0.0025
    const baseY = overview ? -1.35 : -0.85
    const bevel = overview ? 0.40 : 0.16
    const bankH = Math.max(0.1, topY - baseY - bevel - 0.06)
    const bankGeo = extrudePoly(q.polygon, baseY, bankH, bevel)
    const bank = new Mesh(bankGeo, wallBankMat)
    bank.receiveShadow = true
    bank.castShadow = overview
    root.add(bank)

    const capMat = quarterSurfaceMat(q, overview)
    const capGeo = extrudePoly(q.polygon, overview ? topY - 0.02 : topY - 0.08, overview ? 0.14 : 0.08)
    const cap = new Mesh(capGeo, capMat)
    cap.receiveShadow = true
    root.add(cap)

    if (!overview) return

    // Colored shoreline outline rim for crisp overview silhouette.
    const rimMat = new MeshStandardMaterial({ color: q.stroke, roughness: 0.9 })
    addMiteredRibbon(root, [...q.polygon, q.polygon[0]], 0.55, topY + 0.13, rimMat, false)

    // Extruded angled wedge sub-blocks & pitched-style roof caps (non-square urban grain!).
    const style = buildingColors(q.id)
    const wallMat = new MeshStandardMaterial({ color: style.wall, roughness: 0.84 })
    const roofMat = new MeshStandardMaterial({ color: style.roof, roughness: 0.62 })
    q.blocks.forEach((blk, bi) => {
      const h = style.hBase + ((bi * 31) % 5) * (q.id === 'd07_business' ? 4.4 : 1.7)
      const body = new Mesh(extrudePoly(blk, topY + 0.08, h), wallMat)
      body.castShadow = true
      body.receiveShadow = true
      root.add(body)

      const roof = new Mesh(extrudePoly(blk, topY + 0.08 + h, q.id === 'd07_business' ? 0.9 : 1.4, 0.25), roofMat)
      roof.castShadow = true
      root.add(roof)
    })

    const treeCount = q.id === 'd04_nature' ? 22 : q.id === 'd10_adventure' ? 12 : q.id === 'd09_romantic' ? 8 : 6
    const trunkMat = new MeshStandardMaterial({ color: '#694533', roughness: 0.92 })
    const leafCol = q.id === 'd09_romantic' ? '#ec9ea8' : q.id === 'd12_fantasy' ? '#a78ad4' : '#537e42'
    const leafMat = new MeshStandardMaterial({ color: leafCol, roughness: 0.86 })
    const trunkGeo = new CylinderGeometry(0.42, 0.62, 4.2, 6)
    const crownGeo = new SphereGeometry(3.1, 8, 6)
    for (let ti = 0; ti < treeCount; ti++) {
      const [vx, vz] = q.polygon[ti % q.polygon.length]
      const mix = 0.22 + ((ti * 0.37) % 0.45)
      const tx = vx + (q.label[0] - vx) * mix
      const tz = vz + (q.label[1] - vz) * mix
      const tr = new Mesh(trunkGeo, trunkMat)
      tr.position.set(tx, topY + 2.0, tz)
      root.add(tr)
      const cr = new Mesh(crownGeo, leafMat)
      cr.position.set(tx, topY + 5.2, tz)
      cr.scale.set(1 + (ti % 3) * 0.18, 0.85 + (ti % 2) * 0.2, 1 + (ti % 2) * 0.15)
      cr.castShadow = true
      root.add(cr)
    }
  })

  // S-curving Sunbeam River as single non-overlapping mitered strips (ZERO Z-fighting at bends!).
  const riverY = overview ? 0.56 : -0.028
  addMiteredRibbon(root, SUNBEAM_RIVER_SPLINE, SUNBEAM_RIVER_HALF_WIDTH + 2.1, riverY - 0.006, foamMat, true)
  addMiteredRibbon(root, SUNBEAM_RIVER_SPLINE, SUNBEAM_RIVER_HALF_WIDTH, riverY, riverMat, true)

  // Stone riverbank curb ledges flanking the river — CLEANLY GAPPED around every bridge deck!
  if (!overview) {
    const leftBank: Vec2[] = []
    const rightBank: Vec2[] = []
    for (let i = 0; i < SUNBEAM_RIVER_SPLINE.length; i++) {
      const [px, pz] = SUNBEAM_RIVER_SPLINE[i]
      const [nxPt, nzPt] = SUNBEAM_RIVER_SPLINE[Math.min(i + 1, SUNBEAM_RIVER_SPLINE.length - 1)]
      const [pvPt, pvZ] = SUNBEAM_RIVER_SPLINE[Math.max(i - 1, 0)]
      const dx = nxPt - pvPt, dz = nzPt - pvZ
      const len = Math.hypot(dx, dz) || 1
      const ox = (-dz / len) * (SUNBEAM_RIVER_HALF_WIDTH + 1.8)
      const oz = (dx / len) * (SUNBEAM_RIVER_HALF_WIDTH + 1.8)
      leftBank.push([px + ox, pz + oz])
      rightBank.push([px - ox, pz - oz])
    }
    const skipBridge = (x: number, z: number) => isNearRiverBridge(x, z, 1.5, bridges)
    for (const seg of splitLineExcluding(leftBank, skipBridge)) {
      addMiteredRibbon(root, seg, 0.85, -0.008, wallBankMat, true)
    }
    for (const seg of splitLineExcluding(rightBank, skipBridge)) {
      addMiteredRibbon(root, seg, 0.85, -0.008, wallBankMat, true)
    }
  }

  // Curved radial avenues (overview) OR full connected 12-district travel road network (walkable)!
  if (overview) {
    const roadY = 1.05
    ORGANIC_AVENUES.forEach((av, ai) => {
      addMiteredRibbon(root, av, 3.8, roadY + ai * 0.004, roadEdgeMat, true)
      addMiteredRibbon(root, av, 2.8, roadY + 0.02 + ai * 0.004, roadMat, true)
    })
    addMiteredRibbon(root, ORGANIC_TRAM_LOOP, 0.85, roadY + 0.09, tramMat, false)
    addMiteredRibbon(root, ORGANIC_FERRY_LINK, 1.35, riverY + 0.14, woodMat, false)
  } else {
    // Walkable roads stay strictly between quarter caps (-0.042) and GLB floors (0.000),
    // cleanly gapped around Central Plaza's hero cobblestone and inside bridge spans.
    const skipWalk = (x: number, z: number) =>
      Math.hypot(x, z) < 28 || isNearRiverBridge(x, z, -0.5, bridges)
    WALKABLE_DISTRICT_ROADS.forEach((road, ri) => {
      const yOff = ri * 0.0006
      for (const seg of splitLineExcluding(road, skipWalk)) {
        addMiteredRibbon(root, seg, 4.4, -0.020 + yOff, roadEdgeMat, true)
        addMiteredRibbon(root, seg, 3.3, -0.015 + yOff, roadMat, true)
        addMiteredRibbon(root, seg, 0.22, -0.011 + yOff, laneMarkMat, false)
      }
    })
    // Wooden ferry dock pier leading toward Romantic Island.
    for (const seg of splitLineExcluding(ORGANIC_FERRY_LINK, (x, z) => isNearRiverBridge(x, z, 1.0, bridges))) {
      addMiteredRibbon(root, seg, 1.9, -0.006, woodMat, true)
    }
  }

  // 3 Arched Stone Bridges cleanly spanning Sunbeam River (zero curbs or road strips slicing across).
  const deckGeo = new BoxGeometry(1, overview ? 0.7 : 0.12, 1)
  const parapetGeo = new BoxGeometry(0.7, overview ? 1.15 : 0.85, 1)
  const archGeo = new CylinderGeometry(3.2, 3.2, 1, 14)
  for (const b of bridges) {
    const grp = new Group()
    grp.name = b.id
    grp.position.set(b.x, overview ? 1.25 : 0.0, b.z)
    grp.rotation.y = b.angle

    const deck = new Mesh(deckGeo, bridgeDeckMat)
    deck.scale.set(b.width, 1, b.length)
    deck.position.y = overview ? 0 : -0.015
    deck.castShadow = overview
    deck.receiveShadow = true
    grp.add(deck)

    // Crisp center stripe running along the bridge deck matching the travel roads.
    if (!overview) {
      const stripe = new Mesh(new BoxGeometry(0.32, 0.015, b.length - 0.6), laneMarkMat)
      stripe.position.y = 0.052
      grp.add(stripe)
    }

    for (const s of [-1, 1]) {
      const pWall = new Mesh(parapetGeo, bridgeParapetMat)
      pWall.position.set(s * (b.width * 0.5 - 0.35), overview ? 0.75 : 0.44, 0)
      pWall.scale.set(1, 1, b.length)
      pWall.castShadow = overview
      grp.add(pWall)

      const pier = new Mesh(archGeo, bridgeStoneMat)
      pier.position.set(0, -1.6, s * 6.5)
      pier.rotation.z = Math.PI / 2
      pier.scale.set(0.45, b.width + 0.8, 0.85)
      grp.add(pier)
    }
    root.add(grp)
  }

  // Overview-only signature landmarks.
  if (overview) {
    const goldMat = new MeshStandardMaterial({ color: '#ffcb74', emissive: '#ff9d3b', emissiveIntensity: 0.45, roughness: 0.4 })
    const whiteMat = new MeshStandardMaterial({ color: '#fff8ec', roughness: 0.6 })
    const spireMat = new MeshStandardMaterial({ color: '#6b4ba3', roughness: 0.5 })
    const snowMat = new MeshStandardMaterial({ color: '#f7f3eb', roughness: 0.8 })
    const rockMat = new MeshStandardMaterial({ color: '#7b878e', roughness: 0.92 })

    const plaza = new Mesh(new CylinderGeometry(7.2, 8.2, 1.8, 24), whiteMat)
    plaza.position.set(42, 2.0, -3)
    root.add(plaza)
    const fWater = new Mesh(new CylinderGeometry(5.5, 5.5, 0.3, 20), riverMat)
    fWater.position.set(42, 2.95, -3)
    root.add(fWater)

    const wheel = new Mesh(new CylinderGeometry(10.5, 10.5, 1.8, 20, 1, true), new MeshStandardMaterial({ color: '#e66c5a', roughness: 0.55 }))
    wheel.position.set(125, 14, -10)
    wheel.rotation.x = Math.PI / 2
    root.add(wheel)

    const lh = new Mesh(new CylinderGeometry(2.2, 3.6, 17, 14), whiteMat)
    lh.position.set(-108, 9.5, 108)
    lh.castShadow = true
    root.add(lh)
    const lhTop = new Mesh(new SphereGeometry(2.3, 12, 8), goldMat)
    lhTop.position.set(-108, 18.8, 108)
    root.add(lhTop)

    for (const [ox, oz, h] of [[223, -94, 24], [212, -88, 16], [234, -99, 18]] as const) {
      const tw = new Mesh(new CylinderGeometry(2.3, 3.2, h, 10), whiteMat)
      tw.position.set(ox, h * 0.5 + 3.2, oz)
      tw.castShadow = true
      root.add(tw)
      const cap = new Mesh(new CylinderGeometry(0.1, 3.4, 9, 10), spireMat)
      cap.position.set(ox, h + 7.5, oz)
      root.add(cap)
    }

    const gaz = new Mesh(new CylinderGeometry(4.2, 4.5, 6.2, 12), whiteMat)
    gaz.position.set(220, 3.6, 104)
    root.add(gaz)
    const dome = new Mesh(new SphereGeometry(4.4, 14, 10), new MeshStandardMaterial({ color: '#e59aa8', roughness: 0.6 }))
    dome.position.set(220, 7.2, 104)
    root.add(dome)

    for (let i = 0; i < 6; i++) {
      const px = -142 + i * 24
      const pz = -132 - (i % 2) * 14
      const h = 24 + (i % 3) * 9
      const peak = new Mesh(new CylinderGeometry(0.8, 17, h, 7), rockMat)
      peak.position.set(px, h * 0.5 + 1.5, pz)
      root.add(peak)
      const cap = new Mesh(new CylinderGeometry(0.5, 8.2, h * 0.42, 7), snowMat)
      cap.position.set(px, h * 0.8 + 1.5, pz)
      root.add(cap)
    }
  } else {
    const rockMat = new MeshStandardMaterial({ color: '#807e8a', roughness: 0.94 })
    const snowMat = new MeshStandardMaterial({ color: '#ebe1d3', roughness: 0.92 })
    const peakGeo = new CylinderGeometry(0.2, 32, 1, 8)
    const capGeo = new CylinderGeometry(0.2, 14, 1, 8)
    for (let i = 0; i < 20; i++) {
      const h = 22 + 16 * Math.sin(i * 2.5) + (i % 4) * 5
      const m = new Mesh(peakGeo, rockMat)
      m.position.set(-185 + i * 25, h * 0.5 - 3, -206 - (i % 3) * 10)
      m.scale.set(1, h, 1.1)
      root.add(m)
      if (h > 34) {
        const s = new Mesh(capGeo, snowMat)
        s.position.set(-185 + i * 25, h * 0.89 - 3, -206 - (i % 3) * 10)
        s.scale.set(1, h * 0.24, 1.1)
        root.add(s)
      }
    }
    // Seamless lower safety apron strictly below quarter caps (-0.075) and above ocean (-0.38).
    const apronMat = new MeshStandardMaterial({ color: '#cfc3b2', roughness: 0.94 })
    const apron = new Mesh(new BoxGeometry(460, 0.16, 350), apronMat)
    apron.position.set(56, -0.26, 0)
    apron.receiveShadow = true
    root.add(apron)
  }

  return root
}

/** Dispose all geometries, materials, and textures created by `buildOrganicCity3D`. */
export function disposeOrganicCity3D(group: Object3D) {
  const geos = new Set<object>()
  const mats = new Set<object>()
  const texs = new Set<Texture>()
  group.traverse(o => {
    if (!(o instanceof Mesh)) return
    if (o.geometry && !geos.has(o.geometry)) {
      geos.add(o.geometry)
      o.geometry.dispose()
    }
    const list = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of list) {
      if (!m || mats.has(m)) continue
      mats.add(m)
      if ('map' in m && m.map instanceof CanvasTexture) texs.add(m.map)
      m.dispose()
    }
  })
  texs.forEach(t => t.dispose())
}
