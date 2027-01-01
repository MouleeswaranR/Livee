import {
  CanvasTexture, RepeatWrapping, SRGBColorSpace, NoColorSpace,
  MeshPhysicalMaterial, MeshStandardMaterial, DoubleSide, Color, type Mesh
} from 'three'

export type PbrSet = {
  map: CanvasTexture
  normalMap: CanvasTexture
  roughnessMap: CanvasTexture
}

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123
  return n - Math.floor(n)
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  return [c, c.getContext('2d')!]
}

function finalizeTex(c: HTMLCanvasElement, repeatX: number, repeatY: number, srgb: boolean): CanvasTexture {
  const tex = new CanvasTexture(c)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function heightToNormal(height: Float32Array, size: number, strength: number, rx: number, ry: number): CanvasTexture {
  const [c, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const d = img.data
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      let nx = -dx, ny = -dy, nz = 1
      const inv = 1 / Math.hypot(nx, ny, nz)
      nx *= inv; ny *= inv; nz *= inv
      const idx = (y * size + x) * 4
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255)
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      d[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return finalizeTex(c, rx, ry, false)
}

function buildNoiseSet(
  size: number,
  seed: number,
  baseRgb: [number, number, number],
  varRgb: [number, number, number],
  roughBase: number,
  roughVar: number,
  strength: number,
  repeat: [number, number],
  pattern: 'plaster' | 'flagstone' | 'wood' | 'snow' | 'tile' | 'tatami' | 'rock' | 'moss' | 'gravel' | 'fabric'
): PbrSet {
  const [ac, actx] = makeCanvas(size)
  const [rc, rctx] = makeCanvas(size)
  const aImg = actx.createImageData(size, size)
  const rImg = rctx.createImageData(size, size)
  const h = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      let n = 0
      if (pattern === 'plaster') {
        const w1 = Math.sin(u * 18.8 + Math.cos(v * 12.5) * 1.4) * 0.5 + 0.5
        const w2 = Math.cos(v * 25.1 + u * 6.28) * 0.5 + 0.5
        const grain = hash2(x, y, seed) * 0.45 + hash2(x >> 1, y >> 1, seed + 5) * 0.35 + (w1 * 0.6 + w2 * 0.4) * 0.2
        n = grain
      } else if (pattern === 'flagstone') {
        const gx = u * 4
        const row = Math.floor(v * 4)
        const fx = (gx + (row % 2) * 0.5) % 1
        const fy = (v * 4) % 1
        const edge = Math.min(fx, 1 - fx, fy, 1 - fy)
        const mortar = edge < 0.055 ? 0 : Math.min(1, (edge - 0.055) / 0.04)
        n = mortar * (0.72 + hash2(Math.floor(gx + (row % 2) * 0.5), row, seed) * 0.18 + hash2(x, y, seed + 9) * 0.1)
      } else if (pattern === 'wood') {
        const plank = Math.floor(v * 6)
        const py = (v * 6) % 1
        const seam = py < 0.045 || py > 0.955 ? 0.15 : 1.0
        const grain = Math.sin((u * 4 + hash2(plank, 3, seed) * 6) * 3.14 + Math.sin(v * 48) * 0.6) * 0.5 + 0.5
        n = seam * (0.45 + grain * 0.35 + hash2(x >> 2, y, seed + 2) * 0.2)
      } else if (pattern === 'snow') {
        const drift = Math.sin(u * 12.56 + Math.sin(v * 6.28) * 1.6) * 0.5 + 0.5
        const sparkle = hash2(x, y, seed + 13) > 0.992 ? 1.0 : 0.0
        n = drift * 0.6 + hash2(x >> 1, y >> 1, seed) * 0.3 + sparkle * 0.1
      } else if (pattern === 'tile') {
        const col = Math.sin(u * 25.13) * 0.5 + 0.5
        const row = (v * 6) % 1
        const lip = row < 0.12 ? 0.2 : 1.0
        n = col * 0.65 * lip + 0.25 + hash2(x, y, seed) * 0.1
      } else if (pattern === 'tatami') {
        const weave = (x % 3 === 0 ? 0.8 : 1.0) * (Math.sin(v * 90) * 0.15 + 0.85)
        const border = v < 0.05 || v > 0.95 ? 0.18 : 1.0
        n = weave * border * (0.85 + hash2(x, y, seed) * 0.15)
      } else if (pattern === 'rock') {
        const strata = Math.sin(v * 31.4 + Math.sin(u * 12.56) * 1.5) * 0.5 + 0.5
        n = strata * 0.55 + hash2(x >> 1, y >> 1, seed) * 0.3 + hash2(x, y, seed + 11) * 0.15
      } else if (pattern === 'moss') {
        const tuft = Math.sin(u * 20) * Math.cos(v * 20) * 0.25 + 0.5
        n = tuft * 0.5 + hash2(x >> 1, y >> 1, seed) * 0.3 + hash2(x, y, seed + 7) * 0.2
      } else if (pattern === 'gravel') {
        const rake = Math.sin(v * 62.8) * 0.35 + 0.5
        n = rake * 0.6 + hash2(x, y, seed) * 0.4
      } else {
        // Woven awning / linen fabric
        const wx = Math.sin(u * 180) * 0.5 + 0.5
        const wy = Math.sin(v * 180) * 0.5 + 0.5
        n = (wx * 0.5 + wy * 0.5) * 0.65 + hash2(x, y, seed) * 0.15 + 0.2
      }
      h[y * size + x] = n
      const idx = (y * size + x) * 4
      const t = n - 0.5
      aImg.data[idx] = Math.max(0, Math.min(255, Math.round(baseRgb[0] + t * varRgb[0])))
      aImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRgb[1] + t * varRgb[1])))
      aImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRgb[2] + t * varRgb[2])))
      aImg.data[idx + 3] = 255
      const rv = Math.max(0, Math.min(255, Math.round((roughBase - t * roughVar) * 255)))
      rImg.data[idx] = rv; rImg.data[idx + 1] = rv; rImg.data[idx + 2] = rv; rImg.data[idx + 3] = 255
    }
  }
  actx.putImageData(aImg, 0, 0)
  rctx.putImageData(rImg, 0, 0)
  return {
    map: finalizeTex(ac, repeat[0], repeat[1], true),
    normalMap: heightToNormal(h, size, strength, repeat[0], repeat[1]),
    roughnessMap: finalizeTex(rc, repeat[0], repeat[1], false)
  }
}

export function buildStripedAwningTexture(size = 512, stripeA = '#1c4d96', stripeB = '#f7f1e3'): CanvasTexture {
  const [c, ctx] = makeCanvas(size)
  const stripes = 8
  const sw = size / stripes
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB
    ctx.fillRect(i * sw, 0, sw, size)
  }
  // Fine linen weave
  ctx.fillStyle = 'rgba(0,0,0,0.06)'
  for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  for (let x = 0; x < size; x += 6) ctx.fillRect(x, 0, 1, size)
  // Gold hem piping along bottom
  ctx.fillStyle = '#d4a64a'
  ctx.fillRect(0, size - 22, size, 8)
  ctx.fillRect(0, size - 8, size, 8)
  return finalizeTex(c, 1, 1, true)
}

export function buildSignTexture(title: string, subtitle: string, bg: string, fg: string, accent: string, w = 1024, h = 512): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(8, Math.round(h * 0.025))
  const pad = Math.round(h * 0.06)
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2)
  ctx.fillStyle = fg
  ctx.font = `bold ${Math.round(h * 0.24)}px Georgia, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, w / 2, h * 0.43)
  ctx.fillStyle = accent
  ctx.font = `bold ${Math.round(h * 0.11)}px sans-serif`
  ctx.fillText(subtitle, w / 2, h * 0.68)
  const tex = finalizeTex(c, 1, 1, true)
  tex.flipY = false
  return tex
}

export type DestinationPbrBank = {
  sets: Record<string, PbrSet>
  awning: CanvasTexture
  sign: CanvasTexture
  dispose: () => void
}

export function createDestinationPbr(theme: 'sunset_aegean' | 'arctic_aurora' | 'kyoto_dusk', size = 256): DestinationPbrBank {
  const sets: Record<string, PbrSet> =
    theme === 'sunset_aegean'
      ? {
        stucco: buildNoiseSet(size, 1, [242, 238, 229], [28, 26, 24], 0.84, 0.14, 1.8, [2.5, 2.5], 'plaster'),
        flagstone: buildNoiseSet(size, 2, [218, 208, 195], [44, 40, 38], 0.82, 0.2, 3.6, [4, 4], 'flagstone'),
        rock: buildNoiseSet(size, 3, [82, 56, 48], [46, 34, 28], 0.94, 0.1, 4.2, [3, 3], 'rock'),
        wood: buildNoiseSet(size, 4, [132, 98, 70], [48, 36, 28], 0.72, 0.22, 2.8, [2, 2], 'wood'),
        fabric: buildNoiseSet(size, 5, [245, 240, 230], [18, 18, 16], 0.92, 0.08, 1.4, [3, 3], 'fabric')
      }
      : theme === 'arctic_aurora'
        ? {
          snow: buildNoiseSet(size, 11, [224, 236, 246], [28, 24, 20], 0.74, 0.35, 2.2, [6, 6], 'snow'),
          kelo: buildNoiseSet(size, 12, [118, 114, 110], [42, 38, 34], 0.88, 0.16, 4.0, [2, 2], 'wood'),
          wood: buildNoiseSet(size, 13, [146, 98, 58], [52, 36, 24], 0.62, 0.24, 3.0, [3, 3], 'wood'),
          stone: buildNoiseSet(size, 14, [96, 100, 106], [42, 42, 40], 0.9, 0.16, 4.2, [2, 2], 'flagstone'),
          fabric: buildNoiseSet(size, 15, [238, 228, 212], [28, 24, 20], 0.92, 0.08, 1.5, [2, 2], 'fabric')
        }
        : {
          gravel: buildNoiseSet(size, 21, [190, 184, 174], [34, 32, 30], 0.94, 0.1, 3.2, [5, 5], 'gravel'),
          moss: buildNoiseSet(size, 22, [74, 118, 60], [38, 44, 28], 0.92, 0.12, 3.4, [5, 5], 'moss'),
          hinoki: buildNoiseSet(size, 23, [104, 62, 38], [40, 26, 18], 0.62, 0.2, 2.8, [2.5, 2.5], 'wood'),
          roof: buildNoiseSet(size, 24, [42, 48, 60], [28, 28, 34], 0.44, 0.22, 4.4, [4, 2.5], 'tile'),
          tatami: buildNoiseSet(size, 25, [184, 174, 116], [38, 34, 28], 0.88, 0.1, 2.6, [3, 3], 'tatami'),
          stone: buildNoiseSet(size, 26, [130, 128, 124], [46, 46, 42], 0.88, 0.14, 3.6, [2, 2], 'rock')
        }

  const awning =
    theme === 'sunset_aegean'
      ? buildStripedAwningTexture(512, '#1c4d96', '#faf5ea')
      : theme === 'kyoto_dusk'
        ? buildStripedAwningTexture(512, '#223354', '#2d4570')
        : buildStripedAwningTexture(512, '#6b2c2a', '#efe2cd')

  const sign =
    theme === 'sunset_aegean'
      ? buildSignTexture('Oia Terrace', 'SANTORINI · CALDERA', '#133163', '#fff8eb', '#e5b961')
      : theme === 'arctic_aurora'
        ? buildSignTexture('Aurora Lodge', 'KAKSLAUTTANEN · FINLAND', '#1b2738', '#fff5dc', '#72ecc0')
        : buildSignTexture('Sakura Tea', 'ARASHIYAMA · KYOTO', '#1b2640', '#fff4ea', '#f0a6ba')

  return {
    sets,
    awning,
    sign,
    dispose: () => {
      for (const s of Object.values(sets)) {
        s.map.dispose(); s.normalMap.dispose(); s.roughnessMap.dispose()
      }
      awning.dispose()
      sign.dispose()
    }
  }
}

/** Upgrade GLB materials to textured PBR + clear MeshPhysicalMaterial glazing + HDR emissive filaments (Bloom Café recipe). */
export function applyDestinationPbr(
  mesh: Mesh,
  orig: MeshStandardMaterial,
  bank: DestinationPbrBank,
  ultra: boolean
): MeshStandardMaterial {
  const key = (orig.name || '').toLowerCase()
  const meshName = (mesh.name || '').toLowerCase()
  let m: MeshStandardMaterial = orig.clone()

  const wire = (set: PbrSet | undefined, nScale: number, rough?: number, useColorMap = true, tint?: string) => {
    if (!set) return
    if (useColorMap) {
      m.map = set.map
      m.color.set(tint || '#ffffff')
    } else if (tint) {
      m.color.set(tint)
    }
    m.normalMap = set.normalMap
    m.roughnessMap = set.roughnessMap
    m.normalScale.set(nScale, nScale)
    if (rough !== undefined) m.roughness = rough
  }

  // Real clear glass glazing matching UltraBloom (clearcoat 1.0, sky reflections, shadow-free!)
  if (key.includes('thermalglass') || key.includes('glasspane') || key.includes('windowglass') || (meshName.includes('igloo') && meshName.includes('glass'))) {
    const isIgloo = key.includes('thermalglass')
    m = new MeshPhysicalMaterial({
      color: new Color(isIgloo ? '#ffdfa8' : '#ffe8c2'),
      emissive: new Color(isIgloo ? '#ffb050' : '#ffb862'),
      emissiveIntensity: isIgloo ? (ultra ? 0.22 : 0.16) : (ultra ? 0.55 : 0.35),
      roughness: isIgloo ? 0.05 : 0.06,
      metalness: 0.08,
      transparent: true,
      opacity: isIgloo ? (ultra ? 0.24 : 0.32) : (ultra ? 0.62 : 0.72),
      depthWrite: isIgloo ? false : true,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.5,
      envMapIntensity: ultra ? 2.1 : 1.4,
      side: DoubleSide
    })
    mesh.castShadow = false
    return m
  }

  // Santorini surfaces — keep Blender's curated hues faithful; NEVER multiply dark albedo * dark map!
  if (key.includes('san_limewashwarm')) wire(bank.sets.stucco, ultra ? 0.36 : 0.24, 0.85, false, '#f2e6d8')
  else if (key.includes('san_limewash')) wire(bank.sets.stucco, ultra ? 0.38 : 0.24, 0.84, false, '#f7f4ed')
  else if (key.includes('san_flagstone')) wire(bank.sets.flagstone, ultra ? 0.44 : 0.28, 0.80, true, '#f7efe3')
  else if (key.includes('san_grout')) wire(bank.sets.stucco, ultra ? 0.22 : 0.14, 0.90, false, '#cfc4b6')
  else if (key.includes('san_volcanic')) wire(bank.sets.rock, ultra ? 0.68 : 0.46, 0.94, true, '#c99b86')
  else if (key.includes('san_cliffochre')) wire(bank.sets.rock, ultra ? 0.62 : 0.42, 0.92, true, '#ebb08a')
  else if (key.includes('san_driftwood')) wire(bank.sets.wood, ultra ? 0.40 : 0.26, 0.74, true, '#d9c0a3')
  else if (key.includes('san_shutterblue')) wire(bank.sets.wood, ultra ? 0.30 : 0.20, 0.46, false, '#1b64bf')
  else if (key.includes('san_terracotta')) wire(bank.sets.stucco, ultra ? 0.32 : 0.22, 0.76, false, '#c96f4d')
  else if (key.includes('san_linen') || key.includes('san_awning')) {
    m.map = bank.awning; m.color.set('#ffffff'); m.roughness = 0.88; m.side = DoubleSide
  } else if (key.includes('san_cobaltdome')) {
    m.normalMap = bank.sets.stucco?.normalMap || null; m.normalScale.set(0.16, 0.16)
    m.color.set('#144ec4'); m.roughness = 0.24; m.metalness = 0.08; m.envMapIntensity = ultra ? 1.85 : 1.3
  } else if (key.includes('san_marble')) {
    m.color.set('#fbfbfd'); m.roughness = 0.14; m.metalness = 0.04; m.envMapIntensity = ultra ? 1.7 : 1.25
  } else if (key.includes('san_sign')) {
    m.map = bank.sign; m.emissiveMap = bank.sign; m.emissive.set('#fff0c8'); m.emissiveIntensity = ultra ? 0.52 : 0.32; m.color.set('#ffffff')
  }

  // Lapland surfaces
  else if (key.includes('aur_snowdrift')) wire(bank.sets.snow, ultra ? 0.42 : 0.26, 0.76, false, '#cfe2f2')
  else if (key.includes('aur_snow')) wire(bank.sets.snow, ultra ? 0.42 : 0.26, 0.70, false, '#e4f0fa')
  else if (key.includes('aur_kelo')) wire(bank.sets.kelo, ultra ? 0.58 : 0.38, 0.86, true, '#e8e4df')
  else if (key.includes('aur_warmcedar')) wire(bank.sets.wood, ultra ? 0.44 : 0.28, 0.60, true, '#f0d8be')
  else if (key.includes('aur_darktimber')) wire(bank.sets.wood, ultra ? 0.42 : 0.28, 0.74, false, '#4c3222')
  else if (key.includes('aur_stone')) wire(bank.sets.stone, ultra ? 0.58 : 0.38, 0.90, true, '#e0e3e8')
  else if (key.includes('aur_duvet')) wire(bank.sets.fabric, ultra ? 0.30 : 0.20, 0.92, false, '#f5ecdf')
  else if (key.includes('aur_sign')) {
    m.map = bank.sign; m.emissiveMap = bank.sign; m.emissive.set('#dffef3'); m.emissiveIntensity = ultra ? 0.58 : 0.36; m.color.set('#ffffff')
  }

  // Kyoto surfaces
  else if (key.includes('kyo_gravel')) wire(bank.sets.gravel, ultra ? 0.44 : 0.28, 0.94, true, '#f2eee8')
  else if (key.includes('kyo_moss')) wire(bank.sets.moss, ultra ? 0.52 : 0.34, 0.92, false, '#467d39')
  else if (key.includes('kyo_hinokidark')) wire(bank.sets.hinoki, ultra ? 0.42 : 0.28, 0.66, false, '#472a1c')
  else if (key.includes('kyo_hinoki')) wire(bank.sets.hinoki, ultra ? 0.42 : 0.28, 0.56, true, '#f0d8c0')
  else if (key.includes('kyo_kawara')) wire(bank.sets.roof, ultra ? 0.66 : 0.44, 0.40, false, '#282f3f')
  else if (key.includes('kyo_tatami')) wire(bank.sets.tatami, ultra ? 0.40 : 0.26, 0.86, true, '#f7f2df')
  else if (key.includes('kyo_wetrock')) {
    wire(bank.sets.stone, ultra ? 0.62 : 0.42, 0.24, false, '#4c5250')
    m.metalness = 0.08
    m.envMapIntensity = ultra ? 1.8 : 1.3
  }
  else if (key.includes('kyo_stone')) wire(bank.sets.stone, ultra ? 0.48 : 0.32, 0.86, false, '#8b8a86')
  else if (key.includes('kyo_plaster')) wire(bank.sets.stone, ultra ? 0.34 : 0.22, 0.86, false, '#ebe6dc')
  else if (key.includes('kyo_noren')) {
    m.map = bank.awning; m.color.set('#dfe8ff'); m.roughness = 0.88; m.side = DoubleSide
  } else if (key.includes('kyo_sign')) {
    m.map = bank.sign; m.emissiveMap = bank.sign; m.emissive.set('#ffeef2'); m.emissiveIntensity = ultra ? 0.54 : 0.34; m.color.set('#ffffff')
  }

  // Brass & Metals (Bloom Café specular polish)
  if (key.includes('brass')) {
    m.roughness = 0.20; m.metalness = 0.92; m.envMapIntensity = ultra ? 1.95 : 1.35
  }

  // HDR emissive bulbs, fire embers & lanterns in Ultra (toneMapped: false)
  if (key.includes('lantern') || key.includes('lampcore') || key.includes('ember') || key.includes('amberglow') || key.includes('windowglow') || key.includes('shojiglow')) {
    m.emissiveIntensity = ultra
      ? (key.includes('ember') || key.includes('lampcore') ? 3.2 : key.includes('lantern') ? 2.6 : 1.75)
      : (key.includes('ember') || key.includes('lampcore') ? 1.8 : 1.2)
    if (ultra) m.toneMapped = false
  }

  return m
}
