import {daylight,type Daylight} from './daylight'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture,
  Color, DoubleSide, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  type Object3D, type Plane, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping,
  SRGBColorSpace, ShaderMaterial, Sprite, SpriteMaterial, Vector2, Vector3
} from 'three'
import {foliageKind,foliageMinY,modelCrowns,plantedCrowns,registerStaticFilter,type Species,type Crown} from './canopies'
import {venues} from '../shared/promenade'
import { useVisit } from './session'

function seeded(n: number) {
  let s = n >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const pbrCache: Record<string, CanvasTexture> = {}

/** Sobel tangent-space RGB normal map generator from grayscale height canvas. */
function makeNormalFromHeight(src: HTMLCanvasElement, strength = 2.0, rx = 1, ry = 1): CanvasTexture {
  const w = src.width, h = src.height
  const data = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data
  const dst = document.createElement('canvas')
  dst.width = w; dst.height = h
  const dctx = dst.getContext('2d')!
  const out = dctx.createImageData(w, h)
  const od = out.data
  const inv255 = strength / 255
  for (let y = 0; y < h; y++) {
    const ym = (y === 0 ? h - 1 : y - 1) * w
    const y0 = y * w
    const yp = (y === h - 1 ? 0 : y + 1) * w
    for (let x = 0; x < w; x++) {
      const xm = x === 0 ? w - 1 : x - 1
      const xp = x === w - 1 ? 0 : x + 1
      const dx = (data[(ym + xp) * 4] + 2 * data[(y0 + xp) * 4] + data[(yp + xp) * 4] - (data[(ym + xm) * 4] + 2 * data[(y0 + xm) * 4] + data[(yp + xm) * 4])) * inv255
      const dy = (data[(yp + xm) * 4] + 2 * data[(yp + x) * 4] + data[(yp + xp) * 4] - (data[(ym + xm) * 4] + 2 * data[(ym + x) * 4] + data[(ym + xp) * 4])) * inv255
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      const i = (y0 + x) * 4
      od[i] = (-dx * inv * 0.5 + 0.5) * 255 + 0.5 | 0
      od[i + 1] = (-dy * inv * 0.5 + 0.5) * 255 + 0.5 | 0
      od[i + 2] = (inv * 0.5 + 0.5) * 255 + 0.5 | 0
      od[i + 3] = 255
    }
  }
  dctx.putImageData(out, 0, 0)
  const tex = new CanvasTexture(dst)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(rx, ry)
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.anisotropy = 4
  return tex
}

// Group generated pieces by surface as well as shape. One draw per batch,
// regardless of how many times a local building kit repeats a part.
const finishes=new Map<string,string>()
for(const [name,colors] of Object.entries({
  bark_oak:['#76503a'],
  foliage_oak:['#468454','#7e9c45','#7bad5b','#54782b','#709539','#8fa841','#739734','#63996c','#a7be71','#539389','#648432','#4e6d21','#668728','#7c9c32','#b6c84a','#9bb53a','#c8d65a'],
  sakura_mid:['#d86f7a','#f39d97','#ffb6a7','#d56776','#e98778','#ffaf9f','#ee9682','#ffd2da','#ffb5c1','#ffa3b3','#d6626c','#e8808b','#f59aa4'],
  foliage_pine:['#22564c','#32705c','#538050'],
  wood_cedar:['#914e39','#99512d','#713d2c','#a76044','#824431','#bf7e49','#ac6741','#b67343','#cf8651'],
  metal_brass:['#da9543','#bf753a','#b58139','#fab546'],
  metal_iron_dark:['#362c34','#37434a'],
  stucco_ivory:['#ea9985','#9cbea1','#665984','#fff0cf','#fff0ce','#ffe6ba','#ffe2b4','#ffecc6','#efa876','#96b4a5','#dc886f','#eabe83','#b59aa7','#efd0a2','#e7c7a3'],
  roof_terracotta:['#b74929'],
  roof_slate:['#484351','#b34f31','#cc603d','#593537','#695494'],
  glass_window:['#53716f','#749094'],
  glass_warm_glow:['#ffd68f','#f4bd73','#ffcb7c']
}))for(const color of colors)finishes.set(color,':DE_'+name)

export function streetFinish(color:string){return finishes.get(color)??''}

export function finishStreetParts(group:Object3D){
  for(const child of group.children){
    if(!(child instanceof InstancedMesh)||!child.material.name)continue
    const mat=child.material as MeshStandardMaterial
    upgradeCityMaterial(mat)
    if(mat.name.startsWith('DE_metal_'))mat.metalness=.48
    if(mat.name==='DE_roof_terracotta'||mat.name==='DE_glass_warm_glow'){
      const white=new Color()
      for(let i=0;i<child.count;i++)child.setColorAt(i,white)
    }
    mat.userData.citySurface=true
  }
  return group
}

/** Seamless tileable 2D value-noise FBM helper (zero polka-dot circles!). */
function makeTileableFbm(size: number, seed: number, baseFreq = 4, octaves = 4) {
  const r = seeded(seed)
  const grid = 32
  const perm = new Float32Array(grid * grid)
  for (let i = 0; i < perm.length; i++) perm[i] = r()
  const sample = (u: number, v: number, freq: number) => {
    const x = ((u * freq) % freq + freq) % freq
    const y = ((v * freq) % freq + freq) % freq
    const x0 = Math.floor(x) % grid, y0 = Math.floor(y) % grid
    const x1 = (x0 + 1) % grid, y1 = (y0 + 1) % grid
    const fx = x - Math.floor(x), fy = y - Math.floor(y)
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const n00 = perm[y0 * grid + x0], n10 = perm[y0 * grid + x1]
    const n01 = perm[y1 * grid + x0], n11 = perm[y1 * grid + x1]
    return (n00 * (1 - sx) + n10 * sx) * (1 - sy) + (n01 * (1 - sx) + n11 * sx) * sy
  }
  const out = new Float32Array(size * size)
  let norm = 0
  for (let o = 0; o < octaves; o++) norm += Math.pow(0.5, o)
  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      let sum = 0
      for (let o = 0; o < octaves; o++) {
        sum += sample(u, v, baseFreq * (1 << o)) * Math.pow(0.5, o)
      }
      out[y * size + x] = sum / norm
    }
  }
  return out
}

/** Smooth tileable limewash plaster PBR set (organic FBM clouding + fine mineral grain — no dots). */
export function getLimewashStucco() {
  if (pbrCache.stuccoA) return { map: pbrCache.stuccoA, normalMap: pbrCache.stuccoN, roughnessMap: pbrCache.stuccoR }
  const S = 256, r = seeded(1201)
  const fbm = makeTileableFbm(S, 1207, 4, 4)
  const fine = makeTileableFbm(S, 1213, 12, 2)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  const aImg = a.createImageData(S, S), hImg = h.createImageData(S, S), rImg = rg.createImageData(S, S)
  for (let y = 0; y < S; y++) {
    const v = y / S
    // Subtle vertical tonal falloff near cornice/baseboard for architectural grounding
    const edgeAO = 1.0 - 0.045 * Math.pow(Math.abs(v * 2 - 1), 3)
    for (let x = 0; x < S; x++) {
      const idx = y * S + x, i = idx * 4
      const n = fbm[idx], fn = fine[idx]
      const grain = (r() - 0.5) * 0.025
      const tone = (0.94 + (n - 0.5) * 0.09 + (fn - 0.5) * 0.03 + grain) * edgeAO
      aImg.data[i] = Math.max(0, Math.min(255, Math.round(252 * tone)))
      aImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(248 * tone)))
      aImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(242 * tone)))
      aImg.data[i + 3] = 255
      const hv = Math.max(0, Math.min(255, Math.round(128 + (n - 0.5) * 54 + (fn - 0.5) * 38 + grain * 480)))
      hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
      hImg.data[i + 3] = 255
      const rv = Math.max(198, Math.min(246, Math.round(220 + (0.5 - n) * 28 + (fn - 0.5) * 16)))
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv
      rImg.data[i + 3] = 255
    }
  }
  a.putImageData(aImg, 0, 0)
  h.putImageData(hImg, 0, 0)
  rg.putImageData(rImg, 0, 0)

  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 0.72, 2, 2)
  pbrCache.stuccoA = map; pbrCache.stuccoN = normal; pbrCache.stuccoR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Smooth architectural eggshell/mineral matte plaster PBR for interior walls & ceilings. */
export function getInteriorPlasterPbr() {
  if (pbrCache.inPlasterA) return { map: pbrCache.inPlasterA, normalMap: pbrCache.inPlasterN, roughnessMap: pbrCache.inPlasterR }
  const S = 256, r = seeded(2101)
  const fbm = makeTileableFbm(S, 2111, 3, 4)
  const micro = makeTileableFbm(S, 2129, 14, 2)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  const aImg = a.createImageData(S, S), hImg = h.createImageData(S, S), rImg = rg.createImageData(S, S)
  for (let idx = 0; idx < S * S; idx++) {
    const i = idx * 4
    const n = fbm[idx], m = micro[idx]
    const brush = (r() - 0.5) * 0.014
    const tone = 0.96 + (n - 0.5) * 0.075 + (m - 0.5) * 0.02 + brush
    aImg.data[i] = Math.max(0, Math.min(255, Math.round(252 * tone)))
    aImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(250 * tone)))
    aImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(246 * tone)))
    aImg.data[i + 3] = 255
    const hv = Math.max(0, Math.min(255, Math.round(128 + (n - 0.5) * 28 + (m - 0.5) * 24 + brush * 300)))
    hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
    hImg.data[i + 3] = 255
    const rv = Math.max(212, Math.min(248, Math.round(230 + (0.5 - n) * 22)))
    rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv
    rImg.data[i + 3] = 255
  }
  a.putImageData(aImg, 0, 0); h.putImageData(hImg, 0, 0); rg.putImageData(rImg, 0, 0)
  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1.5, 1.5); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 0.55, 1.5, 1.5)
  pbrCache.inPlasterA = map; pbrCache.inPlasterN = normal; pbrCache.inPlasterR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Staggered aged kiln-fired brick PBR with recessed warm-grey lime mortar & soot variation. */
export function getKilnBrickPbr() {
  if (pbrCache.brickA) return { map: pbrCache.brickA, normalMap: pbrCache.brickN, roughnessMap: pbrCache.brickR }
  const S = 256, r = seeded(2309)
  const fbm = makeTileableFbm(S, 2333, 8, 3)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  a.fillStyle = '#aba093'; a.fillRect(0, 0, S, S)
  h.fillStyle = '#383838'; h.fillRect(0, 0, S, S)
  rg.fillStyle = '#e8e8e8'; rg.fillRect(0, 0, S, S)
  const rows = 8, cols = 4, bh = S / rows, bw = S / cols, mortar = 3.5
  const tones = ['#945440', '#844636', '#7b4134', '#9e5d46', '#713c32', '#8f523e']
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (bw * 0.5)
    for (let col = -1; col <= cols; col++) {
      const bx = col * bw + off + mortar * 0.5
      const by = row * bh + mortar * 0.5
      const w = bw - mortar, ht = bh - mortar
      a.fillStyle = tones[Math.floor(r() * tones.length)]
      a.fillRect(bx, by, w, ht)
      // Subtle soot / firing darkening near brick edge
      const soot = r() > 0.65 ? 'rgba(34,20,16,0.22)' : 'rgba(255,212,180,0.08)'
      a.fillStyle = soot
      a.fillRect(bx + 2, by + 2, w - 4, ht - 4)
      const hv = 175 + Math.floor(r() * 48)
      h.fillStyle = `rgb(${hv},${hv},${hv})`; h.fillRect(bx, by, w, ht)
      const rv = 198 + Math.floor(r() * 40)
      rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(bx, by, w, ht)
    }
  }
  const aImg = a.getImageData(0, 0, S, S), hImg = h.getImageData(0, 0, S, S)
  for (let idx = 0; idx < S * S; idx++) {
    const i = idx * 4, n = (fbm[idx] - 0.5) * 28
    aImg.data[i] = Math.max(0, Math.min(255, aImg.data[i] + n))
    aImg.data[i + 1] = Math.max(0, Math.min(255, aImg.data[i + 1] + n * 0.9))
    aImg.data[i + 2] = Math.max(0, Math.min(255, aImg.data[i + 2] + n * 0.85))
    hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = Math.max(0, Math.min(255, hImg.data[i] + n * 1.4))
  }
  a.putImageData(aImg, 0, 0); h.putImageData(hImg, 0, 0)
  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(2.2, 2.2); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 2.0, 2.2, 2.2)
  pbrCache.brickA = map; pbrCache.brickN = normal; pbrCache.brickR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Parisian cream glazed ceramic subway tile PBR (shallow grout normal + soft satin glaze). */
export function getSubwayTilePbr() {
  if (pbrCache.subTileA) return { map: pbrCache.subTileA, normalMap: pbrCache.subTileN, roughnessMap: pbrCache.subTileR }
  const S = 256, r = seeded(2503)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  a.fillStyle = '#c8bfb0'; a.fillRect(0, 0, S, S)
  h.fillStyle = '#747474'; h.fillRect(0, 0, S, S)
  rg.fillStyle = '#d8d8d8'; rg.fillRect(0, 0, S, S)
  const rows = 8, cols = 4, th = S / rows, tw = S / cols, g = 2.5
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (tw * 0.5)
    for (let col = -1; col <= cols; col++) {
      const tx = col * tw + off + g * 0.5, ty = row * th + g * 0.5
      const shade = 232 + Math.floor((r() - 0.5) * 14)
      a.fillStyle = `rgb(${shade},${shade - 6},${shade - 16})`; a.fillRect(tx, ty, tw - g, th - g)
      const gr = a.createLinearGradient(tx, ty, tx, ty + th - g)
      gr.addColorStop(0, 'rgba(255,252,244,0.22)'); gr.addColorStop(1, 'rgba(130,118,104,0.08)')
      a.fillStyle = gr; a.fillRect(tx, ty, tw - g, th - g)
      h.fillStyle = '#d8d8d8'; h.fillRect(tx, ty, tw - g, th - g)
      const rv = 62 + Math.floor(r() * 24)
      rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(tx, ty, tw - g, th - g)
    }
  }
  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(3.0, 2.0); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 1.35, 3.0, 2.0)
  pbrCache.subTileA = map; pbrCache.subTileN = normal; pbrCache.subTileR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Honed warm Carrara/travertine marble PBR with soft organic mineral veins. */
export function getHonedMarblePbr() {
  if (pbrCache.marbleA) return { map: pbrCache.marbleA, normalMap: pbrCache.marbleN, roughnessMap: pbrCache.marbleR }
  const S = 256
  const fbm = makeTileableFbm(S, 2707, 3, 4)
  const f2 = makeTileableFbm(S, 2719, 6, 3)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  const aImg = a.createImageData(S, S), hImg = h.createImageData(S, S), rImg = rg.createImageData(S, S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x, i = idx * 4
      const warp = Math.sin((x / S) * Math.PI * 2 + (y / S) * Math.PI * 2 + fbm[idx] * 6.5)
      const vein = Math.pow(Math.max(0, 1.0 - Math.abs(warp) * 3.0), 2.4) * (0.45 + 0.55 * f2[idx])
      const base = 0.96 - vein * 0.16 + (fbm[idx] - 0.5) * 0.05
      aImg.data[i] = Math.max(0, Math.min(255, Math.round(244 * base)))
      aImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(240 * base)))
      aImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(234 * base)))
      aImg.data[i + 3] = 255
      const hv = Math.round(132 - vein * 20)
      hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
      hImg.data[i + 3] = 255
      const rv = Math.round(52 + vein * 24)
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv
      rImg.data[i + 3] = 255
    }
  }
  a.putImageData(aImg, 0, 0); h.putImageData(hImg, 0, 0); rg.putImageData(rImg, 0, 0)
  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1.5, 1.5); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 0.35, 1.5, 1.5)
  pbrCache.marbleA = map; pbrCache.marbleN = normal; pbrCache.marbleR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Smooth carved Bath limestone PBR (subtle sedimentary bedding + fine pores, no cobble bump!). */
export function getHonedLimestonePbr() {
  if (pbrCache.limeA) return { map: pbrCache.limeA, normalMap: pbrCache.limeN, roughnessMap: pbrCache.limeR }
  const S = 256, r = seeded(2903)
  const fbm = makeTileableFbm(S, 2917, 4, 4)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  const aImg = a.createImageData(S, S), hImg = h.createImageData(S, S), rImg = rg.createImageData(S, S)
  for (let y = 0; y < S; y++) {
    const bed = Math.sin((y / S) * Math.PI * 6) * 0.025
    for (let x = 0; x < S; x++) {
      const idx = y * S + x, i = idx * 4
      const n = fbm[idx], pore = (r() - 0.5) * 0.028
      const tone = 0.94 + (n - 0.5) * 0.10 + bed + pore
      aImg.data[i] = Math.max(0, Math.min(255, Math.round(244 * tone)))
      aImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(238 * tone)))
      aImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(226 * tone)))
      aImg.data[i + 3] = 255
      const hv = Math.max(0, Math.min(255, Math.round(128 + (n - 0.5) * 44 + bed * 320 + pore * 500)))
      hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
      hImg.data[i + 3] = 255
      const rv = Math.max(180, Math.min(238, Math.round(206 + (0.5 - n) * 28)))
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv
      rImg.data[i + 3] = 255
    }
  }
  a.putImageData(aImg, 0, 0); h.putImageData(hImg, 0, 0); rg.putImageData(rImg, 0, 0)
  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 0.55, 2, 2)
  pbrCache.limeA = map; pbrCache.limeN = normal; pbrCache.limeR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Rich kiln-fired terracotta barrel tile PBR set (per-tile warm clay variation + fluted normal). */
export function getTerracottaPbr() {
  if (pbrCache.tileA) return { map: pbrCache.tileA, normalMap: pbrCache.tileN, roughnessMap: pbrCache.tileR }
  const S = 256, r = seeded(1301)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  const tileTones = ['#d26942', '#c85c36', '#dc754c', '#bd5231', '#df7d52', '#c9623b']
  const cw = 16, rh = 32
  for (let row = 0; row < S / rh; row++) {
    for (let col = 0; col < S / cw; col++) {
      const x = col * cw, y = row * rh
      const base = tileTones[Math.floor(r() * tileTones.length)]
      const g = a.createLinearGradient(x, y, x + cw, y)
      g.addColorStop(0.0, '#9c4628')
      g.addColorStop(0.28, base)
      g.addColorStop(0.62, '#ef9668')
      g.addColorStop(1.0, '#9c4628')
      a.fillStyle = g; a.fillRect(x, y, cw, rh)
      // Shadow lip under overlapping tile row
      const sg = a.createLinearGradient(x, y + rh - 5, x, y + rh)
      sg.addColorStop(0, 'rgba(60,22,14,0)'); sg.addColorStop(1, 'rgba(48,16,10,0.48)')
      a.fillStyle = sg; a.fillRect(x, y + rh - 5, cw, 5)
      // Roughness variation (worn terracotta sheen on ridge)
      const rv = 110 + Math.floor(r() * 55)
      rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(x, y, cw, rh)
    }
  }
  const hImg = h.createImageData(S, S)
  const colWave = new Float32Array(cw)
  for (let x = 0; x < cw; x++) colWave[x] = Math.sin((x / cw) * Math.PI) * 155
  for (let y = 0; y < S; y++) {
    const lip = (y % rh) > rh - 3 ? -48 : 0
    const rowOff = y * S * 4
    for (let x = 0; x < S; x++) {
      const hv = Math.max(0, Math.min(255, Math.round(72 + colWave[x % cw] + lip)))
      const i = rowOff + x * 4
      hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
      hImg.data[i + 3] = 255
    }
  }
  h.putImageData(hImg, 0, 0)
  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 1.85, 2, 2)
  pbrCache.tileA = map; pbrCache.tileN = normal; pbrCache.tileR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Rich satin wood & deep furrowed bark normal + roughness sets. */
export function getRichWoodPbr() {
  if (pbrCache.woodA) return { map: pbrCache.woodA, normalMap: pbrCache.woodN, roughnessMap: pbrCache.woodR }
  const S = 256, r = seeded(1401)
  const cA = document.createElement('canvas'), cH = document.createElement('canvas'), cR = document.createElement('canvas')
  cA.width = cA.height = cH.width = cH.height = cR.width = cR.height = S
  const a = cA.getContext('2d')!, h = cH.getContext('2d', { willReadFrequently: true })!, rg = cR.getContext('2d')!
  for (let y = 0; y < S; y++) {
    const grain = Math.sin(y * 0.16) * 0.5 + Math.sin(y * 0.68) * 0.3 + (r() - 0.5) * 0.35
    const plank = y % 64 < 2 ? -1.4 : 0
    const v = Math.max(0, Math.min(255, Math.round(135 + grain * 42 + plank * 65)))
    const ar = Math.max(40, Math.min(255, Math.round(223 + grain * 15 + plank * 30)))
    const ag = Math.max(30, Math.min(255, Math.round(206 + grain * 15 + plank * 29)))
    const ab = Math.max(25, Math.min(255, Math.round(185 + grain * 13 + plank * 28)))
    a.fillStyle = `rgb(${ar},${ag},${ab})`; a.fillRect(0, y, S, 1)
    h.fillStyle = `rgb(${v},${v},${v})`; h.fillRect(0, y, S, 1)
    const rv = Math.max(85, Math.min(230, Math.round(138 - grain * 28 - plank * 35)))
    rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(0, y, S, 1)
  }
  const map = new CanvasTexture(cA); map.colorSpace = SRGBColorSpace
  const rough = new CanvasTexture(cR)
  for (const t of [map, rough]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4 }
  const normal = makeNormalFromHeight(cH, 1.5, 2, 2)
  pbrCache.woodA = map; pbrCache.woodN = normal; pbrCache.woodR = rough
  return { map, normalMap: normal, roughnessMap: rough }
}

/** Seamless tileable FBM cloud density texture (baked once for ultra-fast multi-layer drifting sky clouds). */
function getCloudNoiseTex() {
  if (pbrCache.cloudN) return pbrCache.cloudN
  const W = 256, H = 256
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(W, H)
  const r = seeded(5501)
  const grid = 16
  const perm = new Float32Array(grid * grid)
  for (let i = 0; i < perm.length; i++) perm[i] = r()
  const sample = (u: number, v: number, freq: number) => {
    const x = ((u * freq) % freq + freq) % freq
    const y = ((v * freq) % freq + freq) % freq
    const x0 = Math.floor(x) % grid, y0 = Math.floor(y) % grid
    const x1 = (x0 + 1) % grid, y1 = (y0 + 1) % grid
    const fx = x - Math.floor(x), fy = y - Math.floor(y)
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const n00 = perm[y0 * grid + x0], n10 = perm[y0 * grid + x1]
    const n01 = perm[y1 * grid + x0], n11 = perm[y1 * grid + x1]
    return (n00 * (1 - sx) + n10 * sx) * (1 - sy) + (n01 * (1 - sx) + n11 * sx) * sy
  }
  for (let y = 0; y < H; y++) {
    const v = y / H
    for (let x = 0; x < W; x++) {
      const u = x / W
      const f = sample(u, v, 2) * 0.50 + sample(u, v, 4) * 0.27 + sample(u, v, 8) * 0.14 + sample(u, v, 16) * 0.09
      const b = Math.max(0, Math.min(255, Math.round(f * 255)))
      const i = (y * W + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = b
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new CanvasTexture(c)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  pbrCache.cloudN = tex
  return tex
}

/** Realistic Sunset Sky Dome shader with glowing multi-layered drifting clouds & Rayleigh/Mie scattering! */
export function RealisticSunsetSky({time='Dusk'}:{time?:Daylight}) {
  const sky=daylight[time]
  const cloudTex = useMemo(getCloudNoiseTex, [])
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uCloud: { value: cloudTex },
      uSunDir: { value: new Vector3().fromArray(sky.direction).normalize() },
      uHorizon: { value: new Color(sky.horizon) },
      uMidSky: { value: new Color(sky.mid) },
      uZenith: { value: new Color(sky.zenith) },
      uSunGlow: { value: new Color(sky.key) },
      uSunDisk: { value: new Color(sky.cloud) },
      uCloudShadow: { value: new Color(sky.shade) },
      uCloudLit: { value: new Color(sky.cloud) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uCloud;
      uniform vec3 uSunDir, uHorizon, uMidSky, uZenith, uSunGlow, uSunDisk, uCloudShadow, uCloudLit;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        // Linear Rayleigh-inspired golden-hour gradient matching cozy sunset palette
        vec3 sky = mix(uHorizon, uMidSky, smoothstep(0.0, 0.24, h));
        sky = mix(sky, uZenith, smoothstep(0.22, 0.78, h));

        // Mie scattering warm sun glow + soft disk
        float sunAmt = max(dot(d, uSunDir), 0.0);
        sky += uSunGlow * pow(sunAmt, 7.0) * 0.36;
        sky += uSunDisk * smoothstep(0.9965, 0.9992, sunAmt) * 0.85;

        // Dual-layer drifting sunlit cumulus clouds sampled from baked tileable FBM map
        if (d.y > 0.025) {
          vec2 uv = d.xz / (d.y + 0.18) * 0.26;
          vec2 drift = vec2(uTime * 0.0022, uTime * 0.0008);
          float n1 = texture2D(uCloud, uv + drift).r;
          float n2 = texture2D(uCloud, uv * 2.15 - drift * 0.7 + vec2(0.37, 0.19)).r;
          float density = smoothstep(0.49, 0.74, n1 * 0.72 + n2 * 0.32);
          float fade = smoothstep(0.025, 0.18, d.y) * (1.0 - smoothstep(0.36, 0.92, d.y));
          float litN = texture2D(uCloud, uv + drift + uSunDir.xz * 0.032).r;
          float edgeLit = clamp(0.48 + (n1 - litN) * 4.2 + sunAmt * 0.45, 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShadow, uCloudLit, edgeLit);
          sky = mix(sky, cloudCol, density * fade * 0.86);
        }
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }), [cloudTex,sky])

  const skyRef = useRef<Mesh>(null)
  const reduced = useVisit(s => s.reduced)
  useFrame(({ camera, clock }) => {
    skyRef.current?.position.copy(camera.position)
    if (!reduced) mat.uniforms.uTime.value = clock.elapsedTime
  })
  useEffect(() => () => mat.dispose(), [mat])

  return <mesh ref={skyRef} material={mat} renderOrder={-2} frustumCulled={false}>
    <sphereGeometry args={[210, 32, 20]} />
  </mesh>
}

/** High-detail 512×512 Ultra oak twig sprig alpha-cutout card texture with individual leaves & veins (shared with Full graphics). */
export function getOakSprigTex(): CanvasTexture {
  if (pbrCache.pOak) return pbrCache.pOak
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  const r = seeded(8101)
  ctx.strokeStyle = '#56412d'
  ctx.lineCap = 'round'
  for (let b = 0; b < 5; b++) {
    const ba = -Math.PI * 0.5 + (b - 2) * 0.42 + (r() - 0.5) * 0.14
    const len = 140 + r() * 90
    ctx.lineWidth = 4.5 - Math.abs(b - 2) * 0.6
    ctx.beginPath()
    ctx.moveTo(256, 392)
    ctx.quadraticCurveTo(256 + Math.cos(ba) * len * 0.48, 392 + Math.sin(ba) * len * 0.5, 256 + Math.cos(ba) * len, 392 + Math.sin(ba) * len)
    ctx.stroke()
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (r() - 0.5) * 0.35
    const dist = i < 9 ? 28 + r() * 58 : 88 + r() * 96
    const lx = 256 + Math.cos(a) * dist * 0.94
    const ly = 248 + Math.sin(a) * dist * 0.88
    const len = 76 + r() * 44
    const wid = 34 + r() * 18
    ctx.save()
    ctx.translate(lx, ly)
    ctx.rotate(a + (r() - 0.5) * 0.55)
    const bright = i < 9 ? 0.0 : r() * 0.6 + (ly < 240 ? 0.25 : 0.0)
    const g = ctx.createLinearGradient(-len * 0.48, 0, len * 0.52, 0)
    if (bright < 0.32) {
      g.addColorStop(0, '#36541c')
      g.addColorStop(0.55, '#527926')
      g.addColorStop(1, '#77a436')
    } else if (bright < 0.65) {
      g.addColorStop(0, '#496b20')
      g.addColorStop(0.52, '#739f32')
      g.addColorStop(1, '#a9c952')
    } else {
      g.addColorStop(0, '#628a29')
      g.addColorStop(0.5, '#96be44')
      g.addColorStop(1, '#cde274')
    }
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-len * 0.5, 0)
    ctx.bezierCurveTo(-len * 0.25, -wid, len * 0.22, -wid * 0.92, len * 0.52, 0)
    ctx.bezierCurveTo(len * 0.22, wid * 0.92, -len * 0.25, wid, -len * 0.5, 0)
    ctx.fill()
    ctx.strokeStyle = 'rgba(220,240,148,0.42)'
    ctx.lineWidth = 2.0
    ctx.beginPath()
    ctx.moveTo(-len * 0.42, 0)
    ctx.lineTo(len * 0.46, 0)
    ctx.stroke()
    ctx.restore()
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  return pbrCache.pOak = tex
}

/** High-detail 512×512 Ultra cherry blossom twig sprig alpha-cutout texture (shared with Full graphics). */
export function getSakuraSprigTex(): CanvasTexture {
  if (pbrCache.pSak) return pbrCache.pSak
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  const r = seeded(9202)
  ctx.strokeStyle = '#5a3a37'
  ctx.lineCap = 'round'
  for (let b = 0; b < 4; b++) {
    const ba = -Math.PI * 0.5 + (b - 1.5) * 0.48
    const len = 145 + r() * 80
    ctx.lineWidth = 4.0
    ctx.beginPath()
    ctx.moveTo(256, 388)
    ctx.quadraticCurveTo(256 + Math.cos(ba) * len * 0.5, 388 + Math.sin(ba) * len * 0.45, 256 + Math.cos(ba) * len, 388 + Math.sin(ba) * len)
    ctx.stroke()
  }
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2
    const lx = 256 + Math.cos(a) * (40 + r() * 90), ly = 252 + Math.sin(a) * (40 + r() * 85)
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(a)
    ctx.fillStyle = '#7ea149'
    ctx.beginPath(); ctx.ellipse(0, 0, 28, 12, 0, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  }
  for (let i = 0; i < 19; i++) {
    const a = (i / 19) * Math.PI * 2 + (r() - 0.5) * 0.35
    const dist = i < 6 ? 20 + r() * 52 : 76 + r() * 102
    const cx = 256 + Math.cos(a) * dist * 0.96
    const cy = 248 + Math.sin(a) * dist * 0.90
    const pr = 36 + r() * 20
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(r() * Math.PI)
    for (let p = 0; p < 5; p++) {
      ctx.save(); ctx.rotate((p / 5) * Math.PI * 2)
      const g = ctx.createRadialGradient(pr * 0.32, 0, 2, pr * 0.48, 0, pr * 0.66)
      g.addColorStop(0.0, '#fffafa')
      g.addColorStop(0.48, i % 3 === 0 ? '#ffd8e1' : '#ffc2d1')
      g.addColorStop(1.0, i < 6 ? '#de748d' : '#ee8ca2')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(pr * 0.46, 0, pr * 0.54, pr * 0.36, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = '#c44664'
    ctx.beginPath(); ctx.arc(0, 0, pr * 0.16, 0, Math.PI * 2); ctx.fill()
    for (let st = 0; st < 6; st++) {
      const sa = st * Math.PI / 3
      ctx.fillStyle = '#ffe5ad'
      ctx.beginPath(); ctx.arc(Math.cos(sa) * pr * 0.24, Math.sin(sa) * pr * 0.24, 3.0, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  return pbrCache.pSak = tex
}

/** High-detail 512×512 Ultra potted-plant foliage sprig alpha-cutout card (shared with Full graphics). */
export function getPottedFoliageSprigTex(): CanvasTexture {
  if (pbrCache.pPotLeaf) return pbrCache.pPotLeaf
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  const r = seeded(9511)
  // Branching woody & herbaceous stems radiating up from pot soil base
  ctx.lineCap = 'round'
  for (let s = 0; s < 7; s++) {
    const ba = -Math.PI * 0.5 + (s - 3) * 0.24 + (r() - 0.5) * 0.1
    const len = 180 + r() * 140
    ctx.strokeStyle = s % 2 ? '#3f5a26' : '#536e2c'
    ctx.lineWidth = 6 - Math.abs(s - 3) * 0.5
    ctx.beginPath()
    ctx.moveTo(256 + (s - 3) * 14, 468)
    ctx.quadraticCurveTo(
      256 + Math.cos(ba) * len * 0.45,
      468 + Math.sin(ba) * len * 0.52,
      256 + Math.cos(ba) * len * 1.05,
      468 + Math.sin(ba) * len * 0.96
    )
    ctx.stroke()
  }
  // 34 layered glossy ficus/boxwood/herb leaves with midribs, veins & sunlit new tips
  for (let i = 0; i < 34; i++) {
    const fan = -Math.PI * 0.92 + (i / 33) * Math.PI * 0.84 + (r() - 0.5) * 0.22
    const dist = i < 12 ? 70 + r() * 90 : 140 + r() * 148
    const lx = 256 + Math.cos(fan) * dist * 0.86
    const ly = 415 + Math.sin(fan) * dist * 1.06
    const len = 56 + r() * 52
    const wid = 24 + r() * 22
    ctx.save()
    ctx.translate(lx, ly)
    ctx.rotate(fan + (r() - 0.5) * 0.48)
    const bright = (i >= 16 ? 0.35 : 0.0) + (ly < 250 ? 0.3 : 0.0) + r() * 0.35
    const g = ctx.createLinearGradient(-len * 0.4, 0, len * 0.55, 0)
    if (bright < 0.36) {
      g.addColorStop(0, '#1f4421')
      g.addColorStop(0.55, '#33672a')
      g.addColorStop(1, '#558c36')
    } else if (bright < 0.72) {
      g.addColorStop(0, '#2e5d24')
      g.addColorStop(0.5, '#548b2f')
      g.addColorStop(1, '#8abb48')
    } else {
      g.addColorStop(0, '#4a7c26')
      g.addColorStop(0.5, '#7db23d')
      g.addColorStop(1, '#c0e06a')
    }
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-len * 0.48, 0)
    ctx.bezierCurveTo(-len * 0.2, -wid, len * 0.2, -wid * 0.88, len * 0.55, 0)
    ctx.bezierCurveTo(len * 0.2, wid * 0.88, -len * 0.2, wid, -len * 0.48, 0)
    ctx.fill()
    // Crisp sunlit midrib + pair of lateral veins
    ctx.strokeStyle = bright > 0.65 ? 'rgba(232,248,176,0.52)' : 'rgba(182,216,120,0.34)'
    ctx.lineWidth = 2.0
    ctx.beginPath()
    ctx.moveTo(-len * 0.42, 0); ctx.lineTo(len * 0.48, 0)
    ctx.moveTo(-len * 0.08, 0); ctx.lineTo(len * 0.14, -wid * 0.48)
    ctx.moveTo(-len * 0.08, 0); ctx.lineTo(len * 0.14, wid * 0.48)
    ctx.stroke()
    ctx.restore()
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  return pbrCache.pPotLeaf = tex
}

/** High-detail 512×512 Ultra flowering geranium/rose potted-plant sprig card (shared with Full graphics). */
export function getPottedBlossomSprigTex(): CanvasTexture {
  if (pbrCache.pPotBloom) return pbrCache.pPotBloom
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  const r = seeded(9612)
  // Green leafy cushion underneath blooms
  for (let i = 0; i < 20; i++) {
    const a = -Math.PI * 0.9 + (i / 19) * Math.PI * 0.8 + (r() - 0.5) * 0.25
    const dist = 60 + r() * 145
    const lx = 256 + Math.cos(a) * dist * 0.88
    const ly = 420 + Math.sin(a) * dist * 0.82
    const len = 62 + r() * 38, wid = 30 + r() * 18
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(a + (r() - 0.5) * 0.4)
    const g = ctx.createLinearGradient(-len * 0.4, 0, len * 0.5, 0)
    g.addColorStop(0, '#224923'); g.addColorStop(0.55, '#467b2b'); g.addColorStop(1, '#84b242')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-len * 0.45, 0)
    ctx.bezierCurveTo(-len * 0.2, -wid, len * 0.2, -wid * 0.88, len * 0.52, 0)
    ctx.bezierCurveTo(len * 0.2, wid * 0.88, -len * 0.2, wid, -len * 0.45, 0)
    ctx.fill()
    ctx.restore()
  }
  // Slender flower stalks
  const palette: [string, string, string][] = [
    ['#fff4f6', '#ffb4c6', '#dc4e70'],
    ['#fff1ea', '#ff8e84', '#c9384a'],
    ['#fffef5', '#ffe9c6', '#e6b87a'],
    ['#ffe6ee', '#f686a4', '#b9345a'],
  ]
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI * 0.86 + (i / 13) * Math.PI * 0.72 + (r() - 0.5) * 0.16
    const dist = i < 5 ? 95 + r() * 60 : 160 + r() * 135
    const cx = 256 + Math.cos(a) * dist * 0.88
    const cy = 408 + Math.sin(a) * dist * 0.96
    ctx.strokeStyle = '#3f6829'; ctx.lineWidth = 4
    ctx.beginPath(); ctx.moveTo(256, 456); ctx.quadraticCurveTo((256 + cx) * 0.5, (456 + cy) * 0.5 + 24, cx, cy); ctx.stroke()
    const [p0, p1, p2] = palette[i % palette.length]
    const pr = 30 + r() * 18
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(r() * Math.PI)
    for (let p = 0; p < 5; p++) {
      ctx.save(); ctx.rotate((p / 5) * Math.PI * 2)
      const g = ctx.createRadialGradient(pr * 0.24, 0, 2, pr * 0.48, 0, pr * 0.70)
      g.addColorStop(0.0, p0); g.addColorStop(0.55, p1); g.addColorStop(1.0, p2)
      ctx.fillStyle = g
      ctx.beginPath(); ctx.ellipse(pr * 0.46, 0, pr * 0.55, pr * 0.40, 0, 0, Math.PI * 2); ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = i % 3 === 0 ? '#ffd86b' : '#b83254'
    ctx.beginPath(); ctx.arc(0, 0, pr * 0.18, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  return pbrCache.pPotBloom = tex
}

/** High-detail 512×512 Ultra trailing English ivy vine sprig alpha-cutout card (cascades from v=1 down to v=0). */
export function getTrailingIvySprigTex(): CanvasTexture {
  if (pbrCache.pIvy) return pbrCache.pIvy
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  const r = seeded(9723)
  // 3 graceful drooping vine runners anchored near top center (y=24)
  for (let v = 0; v < 3; v++) {
    const startX = 256 + (v - 1) * 58
    const maxLen = v === 1 ? 450 : 340 + r() * 60
    const sway = (v - 1) * 32
    ctx.strokeStyle = '#335224'; ctx.lineWidth = 4.5
    ctx.beginPath(); ctx.moveTo(startX, 20)
    const pts: [number, number][] = []
    for (let s = 0; s <= 8; s++) {
      const t = s / 8
      const px = startX + Math.sin(t * Math.PI * 2.1 + v * 1.4) * 28 + sway * t
      const py = 20 + t * maxLen
      pts.push([px, py])
      ctx.lineTo(px, py)
    }
    ctx.stroke()
    // Alternating heart/lobed ivy leaves tapering cleanly toward the drooping vine tip
    for (let s = 1; s < pts.length; s++) {
      const [px, py] = pts[s]
      const side = s % 2 === 0 ? 1 : -1
      const scale = 1.0 - (s / pts.length) * 0.42
      const sz = (36 + r() * 14) * scale
      ctx.save()
      ctx.translate(px + side * sz * 0.45, py)
      ctx.rotate(side * 0.55 + Math.PI * 0.5 + (r() - 0.5) * 0.3)
      const g = ctx.createLinearGradient(-sz * 0.5, 0, sz * 0.6, 0)
      g.addColorStop(0, '#1c3e1e')
      g.addColorStop(0.55, s < 4 ? '#386d2a' : '#589436')
      g.addColorStop(1, '#9cc454')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(-sz * 0.4, 0)
      ctx.bezierCurveTo(-sz * 0.25, -sz * 0.72, sz * 0.22, -sz * 0.58, sz * 0.62, 0)
      ctx.bezierCurveTo(sz * 0.22, sz * 0.58, -sz * 0.25, sz * 0.72, -sz * 0.4, 0)
      ctx.fill()
      ctx.strokeStyle = 'rgba(220,242,168,0.42)'; ctx.lineWidth = 1.8
      ctx.beginPath(); ctx.moveTo(-sz * 0.32, 0); ctx.lineTo(sz * 0.52, 0); ctx.stroke()
      ctx.restore()
    }
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  return pbrCache.pIvy = tex
}

function makePainterlyOakTex() { return getOakSprigTex() }
function makePainterlySakuraTex() { return getSakuraSprigTex() }

// Small overlapping leaf shadows break up the solid core of each canopy.
// Wrap strokes at the texture edges so neighbouring repeats have no border.
function leafUnderlay(blossom:boolean){
  const key=blossom?'sakuraCore':'oakCore'
  if(pbrCache[key])return pbrCache[key]
  const c=document.createElement('canvas')
  c.width=c.height=256
  const ctx=c.getContext('2d')!,r=seeded(319)
  ctx.scale(0.5,0.5)
  ctx.fillStyle='#b4afa9';ctx.fillRect(0,0,512,512)
  for(let i=0;i<300;i++){
    const x=r()*512,y=r()*512,angle=r()*Math.PI,size=13+r()*17
    const tone=198+Math.floor(r()*55)
    for(const dx of [0,x<256?512:-512])for(const dy of [0,y<256?512:-512]){
      if(x+dx< -42||x+dx>554||y+dy< -42||y+dy>554)continue
      ctx.save();ctx.translate(x+dx,y+dy);ctx.rotate(angle)
      const g=ctx.createLinearGradient(-size,0,size,0)
      g.addColorStop(0,'#aaa6a1');g.addColorStop(1,'rgb('+tone+','+tone+','+tone+')')
      ctx.fillStyle=g;ctx.beginPath()
      ctx.ellipse(0,0,size,size*(blossom?.83:.51),0,0,Math.PI*2)
      ctx.fill();ctx.restore()
    }
  }
  const t=new CanvasTexture(c)
  t.colorSpace=SRGBColorSpace
  t.wrapS=t.wrapT=RepeatWrapping
  t.repeat.set(2,1)
  return pbrCache[key]=t
}

function barkGrain(){
  if(!pbrCache.bark){
    const c=document.createElement('canvas')
    c.width=c.height=256
    const ctx=c.getContext('2d')!,r=seeded(118)
    ctx.fillStyle='#f2ebdd';ctx.fillRect(0,0,256,256)
    for(let i=0;i<240;i++){
      const x=r()*256,y=r()*256,h=12+r()*86
      ctx.lineWidth=.8+r()*3
      ctx.strokeStyle=i%4?'rgba(90,63,51,.14)':'rgba(255,250,235,.52)'
      for(const dy of [0,-256]){
        ctx.beginPath();ctx.moveTo(x,y+dy)
        ctx.bezierCurveTo(x+7,y+dy+h*.24,x-4,y+dy+h*.67,x,y+dy+h)
        ctx.stroke()
      }
    }
    const t=new CanvasTexture(c)
    t.colorSpace=SRGBColorSpace
    t.wrapS=t.wrapT=RepeatWrapping
    pbrCache.bark=t
    pbrCache.barkN=makeNormalFromHeight(c,1.1)
  }
  return {map:pbrCache.bark,normal:pbrCache.barkN}
}

// Long split palm fronds and short paired needles share the canopy shader.
function fronds(palm:boolean){
  const key=palm?'palm':'pine'
  if(pbrCache[key])return pbrCache[key]
  const c=document.createElement('canvas')
  c.width=c.height=256
  const ctx=c.getContext('2d')!,rand=seeded(1420)
  ctx.scale(0.5,0.5)
  for(const angle of (palm?[-.55,.48]:[-1.1,-.5,0,.55,1.08])){
    ctx.save()
    ctx.translate(256,palm?412:346)
    ctx.rotate(angle)
    const length=palm?375:255
    ctx.strokeStyle=palm?'#95b440':'#618443'
    ctx.lineWidth=6
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-length);ctx.stroke()
    for(let i=1;i<19;i++)for(const side of [-1,1]){
      const t=i/19,y=-t*length
      const span=(palm?91:53)*side*(.48+.67*Math.sin(t*Math.PI))*(.82+.24*rand())
      const grad=ctx.createLinearGradient(0,y,span,y-42)
      grad.addColorStop(0,palm?'#386837':'#184936')
      grad.addColorStop(1,palm?'#bbc950':'#73a563')
      ctx.fillStyle=grad
      ctx.beginPath();ctx.moveTo(0,y)
      ctx.quadraticCurveTo(span*.58,y-25,span,y-37-19*rand())
      ctx.quadraticCurveTo(span*.45,y-3,0,y+(palm?22:12))
      ctx.fill()
    }
    ctx.restore()
  }
  const tex=new CanvasTexture(c)
  tex.colorSpace=SRGBColorSpace
  tex.anisotropy=4
  return pbrCache[key]=tex
}

// Shared 360° foliage focus centered on the character (never the swinging camera).
// Standalone scenes that never call setFoliageFocus fall back to cameraPosition.
const _foliageFocus = { pos: new Vector3(), active: false }
export function setFoliageFocus(x: number, y: number, z: number) {
  _foliageFocus.pos.set(x, y, z)
  _foliageFocus.active = true
}
export function clearFoliageFocus() {
  _foliageFocus.active = false
}

function makeWindFoliageMaterial(species:Species) {
  const map=species==='pine'||species==='palm'?fronds(species==='palm'):species==='sakura'?makePainterlySakuraTex():makePainterlyOakTex()
  const hues={pine:'#85be93',palm:'#c7e56d',sakura:'#ff9cb2',oak:'#a8cf48',autumn:'#ffad4d',magic:'#cf9aff'}
  const subsurfaceCol=hues[species]
  return new ShaderMaterial({
    transparent: false,
    side: DoubleSide,
    uniforms: {
      uMap: { value: map },
      uTint: {value: new Color(species==='autumn'?'#ff9340':species==='magic'?'#c594ff':'#ffffff')},
      uLight: {value:1},
      uTime: { value: 0 },
      uFocusPos: { value: new Vector3() },
      uSunDir: { value: new Vector3(-0.46, 0.36, -0.82).normalize() },
      uSunCol: { value: new Color('#ffe2b8') },
      uShadowCol: { value: new Color('#c4b4be') },
      uSubsurface: { value: new Color(subsurfaceCol) },
    },
    vertexShader: `
      uniform float uTime;
      uniform vec3 uFocusPos;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      #include <clipping_planes_pars_vertex>
      void main() {
        vUv = uv;
        vec4 instPos = instanceMatrix * vec4(position, 1.0);
        // Gentle layered evening breeze sway
        float phase = instPos.x * 0.55 + instPos.z * 0.45 + instPos.y * 0.35;
        float sway = sin(uTime * 1.4 + phase) * 0.095 + sin(uTime * 2.7 + phase * 1.6) * 0.032;
        instPos.x += sway * uv.y;
        instPos.z += sway * 0.6 * uv.y;
        vec4 centre=modelMatrix*instanceMatrix[3];
        // Keep a full 360° radius around the character position so instant 180° turns never pop or rerender.
        float dFocus=distance(uFocusPos,centre.xyz);
        float dCam=distance(cameraPosition,centre.xyz);
        float camClear=smoothstep(0.30,0.95,dCam);
        float amount=camClear*(1.0-smoothstep(72.0,118.0,dFocus));
        vec4 wp = mix(centre,modelMatrix * instPos,amount);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader: `
        #include <clipping_planes_pars_fragment>
        uniform sampler2D uMap;
      uniform vec3 uSunDir, uSunCol, uShadowCol, uSubsurface, uTint;
      uniform float uLight;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
          #include <clipping_planes_fragment>
          vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.42) discard;
        vec3 n = normalize(gl_FrontFacing ? vWorldNorm : -vWorldNorm);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Soft wrapped hemisphere + golden sun lighting in linear space
        float wrap = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
        float heightTint = clamp((vWorldPos.y - 3.6) / 3.4, 0.0, 1.0);
        vec3 lit = mix(uShadowCol * 0.86, uSunCol * 1.10, wrap * 0.62 + heightTint * 0.38);
        // Warm subsurface translucency when backlit by the setting sun
        float back = pow(clamp(dot(-viewDir, uSunDir), 0.0, 1.0), 3.0);
        vec3 pigment = mix(vec3(dot(tex.rgb,vec3(.3,.6,.1))),tex.rgb,min(uTint.r,min(uTint.g,uTint.b)));
        vec3 col = (pigment * uTint * lit + uSubsurface * back * 0.24)*uLight;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

/** Custom GLSL golden volumetric sunbeam shafts slicing across Pet Shelter Square! */
function GoldenSunbeams() {
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float edge = sin(vUv.x * 3.14159);
        float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.42, vUv.y);
        float shimmer = 0.85 + 0.15 * sin(vUv.x * 10.0 + uTime * 0.45);
        float alpha = pow(edge, 2.2) * vert * shimmer * 0.085;
        vec3 col = vec3(1.0, 0.72, 0.36);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }), [])
  const reduced = useVisit(s => s.reduced)
  useFrame(({ clock }) => { if (!reduced) mat.uniforms.uTime.value = clock.elapsedTime })
  useEffect(() => () => mat.dispose(), [mat])
  return <group>
    {[[-36, 7.5, -2, -0.35], [-26, 8.2, -3, -0.35], [-17, 7.2, 2, -0.35]].map(([x, y, z, rz], i) => (
      <mesh key={i} position={[x, y, z]} rotation={[0.12, 0.22, rz]} material={mat} renderOrder={2}>
        <planeGeometry args={[7.5, 19.0]} />
      </mesh>
    ))}
  </group>
}

/** 100% GPU-animated floating sakura petals & golden dust motes (zero JS per-particle frame loop!). */
function FloatingSakuraAndDust() {
  const geo = useMemo(() => {
    const count = 220
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    const r = seeded(3303)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -28 + (r() - 0.5) * 34
      pos[i * 3 + 1] = 0.6 + r() * 9.5
      pos[i * 3 + 2] = 6 + (r() - 0.5) * 28
      seed[i] = r() * 6.283
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 1))
    return g
  }, [])
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vIsPetal;
      void main() {
        vec3 p = position;
        float t = uTime * 0.48 + aSeed;
        p.x += sin(t * 1.1) * 1.6 + mod(uTime * 0.42 + aSeed * 2.0, 12.0) - 6.0;
        p.y = mod(p.y - uTime * (0.28 + fract(aSeed) * 0.22), 9.5) + 0.3;
        p.z += cos(t * 0.85) * 1.3;
        vIsPetal = step(0.45, fract(aSeed * 3.7));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((vIsPetal > 0.5 ? 28.0 : 14.0) / max(-mv.z, 1.0), 1.5, 16.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vIsPetal;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        if (vIsPetal > 0.5) {
          // Soft blush petal silhouette
          float edge = smoothstep(0.5, 0.24, d);
          gl_FragColor = vec4(1.0, 0.56, 0.68, edge * 0.88);
        } else {
          // Golden glowing pollen mote
          float glow = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(1.0, 0.78, 0.34, glow * 0.62);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }), [])
  const reduced = useVisit(s => s.reduced)
  useFrame(({ clock }) => { if (!reduced) mat.uniforms.uTime.value = clock.elapsedTime })
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />
}

/** Upgrade Pet Shelter Square GLB materials with full limewash/terracotta/wood PBR + warm Fresnel glass! */
export function upgradeCityMaterial(mat: MeshStandardMaterial) {
  const key = (mat.name || '').toLowerCase()
  if (mat.map) mat.map.anisotropy = 4
  if (key.includes('brick_')) {
    const b = getKilnBrickPbr()
    mat.map = b.map
    mat.normalMap = b.normalMap
    mat.roughnessMap = b.roughnessMap
    mat.normalScale = new Vector2(0.48, 0.48)
    mat.roughness = 0.88
  } else if (key.includes('marble_')) {
    const mb = getHonedMarblePbr()
    mat.map = mb.map
    mat.normalMap = mb.normalMap
    mat.roughnessMap = mb.roughnessMap
    mat.normalScale = new Vector2(0.12, 0.12)
    mat.roughness = 0.22
  } else if (key.includes('stone_limestone') || key.includes('stone_sandstone')) {
    const lm = getHonedLimestonePbr()
    mat.map ??= lm.map
    mat.normalMap = lm.normalMap
    mat.roughnessMap = lm.roughnessMap
    mat.normalScale = new Vector2(0.24, 0.24)
    mat.roughness = 0.80
  } else if (/lighthouse(cream|coral|stone)/.test(key) || key.includes('stucco') || /concrete_|granite|rock_|roof_thatch/.test(key)) {
    const s = getLimewashStucco()
    mat.map ??= s.map
    mat.normalMap = s.normalMap
    mat.roughnessMap = s.roughnessMap
    mat.normalScale = new Vector2(0.22, 0.22)
    mat.roughness = 0.86
    if (key.includes('stucco_cream')) mat.color.multiply(new Color('#f5ede0'))
    else if (key.includes('stucco_peach')) mat.color.lerp(new Color('#e4dacb'), 0.46)
  } else if (key.includes('foliage') || key.startsWith('de_sakura')) {
    const s = getLimewashStucco()
    mat.normalMap = s.normalMap
    mat.map ??= leafUnderlay(key.includes('sakura'))
    mat.normalScale = new Vector2(0.32, 0.32)
    mat.roughness = 0.90
  } else if (key.includes('lighthouseteal') || key.includes('roof_')) {
    const t = getTerracottaPbr()
    if (key.includes('terracotta')) {
      mat.map = t.map
      mat.color.set('#ffffff')
    }
    mat.normalMap = t.normalMap
    mat.roughnessMap = t.roughnessMap
    mat.normalScale = new Vector2(0.75, 0.75)
    mat.roughness = 0.54
  } else if (key.includes('bark_') && !key.includes('palm')) {
    const bark=barkGrain()
    mat.map=bark.map
    mat.normalMap=bark.normal
    mat.normalScale.setScalar(.42)
    mat.roughness=.86
  } else if (key.includes('lighthousewood') || key.includes('wood_') || key.includes('bark_') || key.includes('bamboo')) {
    const w = getRichWoodPbr()
    if (!mat.map && !key.includes('painted')) {
      mat.map = w.map
      mat.color.multiplyScalar(1.26)
    }
    mat.normalMap = w.normalMap
    mat.roughnessMap = w.roughnessMap
    mat.normalScale = new Vector2(0.42, 0.42)
    mat.roughness = 0.58
  } else if (key.includes('metal_brass') || key.includes('metal_gold') || key.includes('metal_copper') || key.includes('rose_gold')) {
    mat.roughness = 0.22
    mat.envMapIntensity = 1.65
  } else if (key.includes('metal_')) {
    mat.roughness = 0.30
    mat.envMapIntensity = 1.35
  } else if (key.includes('glass_warm_glow')) {
    mat.color = new Color('#ffda8c')
    mat.emissive = new Color('#ffa234')
    mat.emissiveIntensity = 2.25
    mat.roughness = 0.14
    mat.metalness = 0.12
  } else if (key.includes('glass_')) {
    mat.roughness = .17
    mat.envMapIntensity = 1.18
    mat.metalness = .09
  } else if (key.includes('lighthousebeacon') || key.includes('emissive_lantern') || key.includes('paper_lantern') || key.includes('emissive_string_bulb')) {
    mat.color = new Color('#fff3c4')
    mat.emissive = new Color('#ffc255')
    mat.emissiveIntensity = 2.4
  } else if (key.includes('de_sign_')) {
    mat.emissiveIntensity = 0.03
  }
  mat.needsUpdate = true
}

// Matrices are uploaded once per species. Only time and illumination change per frame.
export function CanopyLayer({root,crowns,light=1,clearance}:{root?:Object3D;crowns?:Crown[];light?:number;clearance?:Plane}){
  const reduced=useVisit(s=>s.reduced)
  const trees=useMemo(()=>{
    const groups=root?modelCrowns(root):plantedCrowns(crowns??[])
    return Array.from(groups,([species,items])=>{
      const mesh=new InstancedMesh(new PlaneGeometry(1,1),makeWindFoliageMaterial(species),items.length)
      if(clearance){
        mesh.material.clipping=true
        mesh.material.clippingPlanes=[clearance]
      }
      mesh.name='Leaves_'+species
      mesh.frustumCulled=false
      items.forEach((m,i)=>mesh.setMatrixAt(i,m))
      mesh.computeBoundingSphere()
      return mesh
    })
  },[root,crowns,clearance])
  useEffect(()=>{
    if(!root)return
    const palette=new Set<string>()
    root.traverse(o=>{
      if(o instanceof Mesh&&o.material instanceof MeshStandardMaterial)palette.add(o.material.name)
    })
    const accent=palette.has('DE_foliage_magic')?'magic':
      palette.has('DE_foliage_pine')&&!palette.has('DE_foliage_oak_b')?'pine':undefined
    return registerStaticFilter(
      root,
      'canopyLayer',
      (_name,_mx,my,_mz,area,matName)=>{
        const species=accent&&matName==='DE_foliage_oak_c'?accent:foliageKind(matName)
        if(!species)return false
        return area>=.009&&my>=foliageMinY(species)
      },
      undefined,
      true,
    )
  },[root])
  useFrame(({clock,camera})=>{
    for(const tree of trees){
      tree.material.uniforms.uTime.value=reduced?0:clock.elapsedTime
      tree.material.uniforms.uLight.value=light
      tree.material.uniforms.uFocusPos.value.copy(_foliageFocus.active?_foliageFocus.pos:camera.position)
    }
  })
  useEffect(()=>()=>{for(const tree of trees){
    tree.dispose()
    tree.geometry.dispose()
    tree.material.dispose()
  }},[trees])
  return <>{trees.map(tree=><primitive key={tree.uuid} object={tree}/>)}</>
}

export function WarmEntrances({id,glow=.72,fixedLights=false}:{id:string;glow?:number;fixedLights?:boolean}){
  const reduced=useVisit(s=>s.reduced)
  const lamps=useMemo(()=>{
    const points:[number,number,number][]=[]
    const base=id==='d05_coastal'?.5:id==='d12_fantasy'?3.8:0
    for(const v of venues){
      if(v.district[0]!==id||!v.width)continue
      for(const side of [-1,1]){
        const x=side*1.34,z=1.05,c=Math.cos(v.yaw),s=Math.sin(v.yaw)
        points.push([v.x+x*c+z*s,base+2.34,v.z-x*s+z*c])
      }
    }
    if(id==='d11_community')points.push([-29.78,2.5,-.78],[-26.22,2.5,-.78])
    return points
  },[id])
  const haloRefs = useRef<(Sprite | null)[]>([])
  const glowTex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 128
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
    g.addColorStop(0.0, 'rgba(255,244,196,0.95)')
    g.addColorStop(0.28, 'rgba(255,196,102,0.55)')
    g.addColorStop(1.0, 'rgba(255,140,60,0.0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128)
    const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace
    return tex
  }, [])
  const sconceMat = useMemo(() => new SpriteMaterial({
    map: glowTex, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.72
  }), [glowTex])

  useEffect(()=>{sconceMat.opacity=glow},[glow,sconceMat])
  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    haloRefs.current.forEach((sp, i) => {
      if (!sp) return
      const fl = 1.0 + Math.sin(t * 6.5 + i * 2.1) * 0.06 + Math.sin(t * 14.3 + i) * 0.025
      sp.scale.set(1.75 * fl, 1.75 * fl, 1)
    })
  })

  useEffect(()=>()=>{sconceMat.dispose();glowTex.dispose()},[sconceMat,glowTex])

  return <>
    {lamps.map(([x, y, z], i) => (
      <sprite key={'sc' + i} ref={el => { haloRefs.current[i] = el }} position={[x, y, z]} scale={[1.75, 1.75, 1]} material={sconceMat} />
    ))}
    {id==='d11_community'&&<>
    {glow<.7&&<GoldenSunbeams />}
    <FloatingSakuraAndDust />
    {!fixedLights&&<pointLight position={[-28, 2.6, 0.2]} color="#ffc87d" intensity={6.0} distance={9.5} decay={1.6} />}
    </>}
  </>
}

