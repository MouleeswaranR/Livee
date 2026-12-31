import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace} from 'three'

function seeded(n: number) {
  let s = n >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Convert a grayscale heightfield canvas into a crisp Sobel tangent-space RGB normal map. */
function heightToNormal(srcCanvas: HTMLCanvasElement, strength = 2.4, repeatX = 1, repeatY = 1): CanvasTexture {
  const w = srcCanvas.width, h = srcCanvas.height
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!
  const src = sctx.getImageData(0, 0, w, h).data
  const dstCanvas = document.createElement('canvas')
  dstCanvas.width = w; dstCanvas.height = h
  const dctx = dstCanvas.getContext('2d')!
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
      const tl = src[(ym + xm) * 4], t = src[(ym + x) * 4], tr = src[(ym + xp) * 4]
      const l = src[(y0 + xm) * 4], r = src[(y0 + xp) * 4]
      const bl = src[(yp + xm) * 4], b = src[(yp + x) * 4], br = src[(yp + xp) * 4]
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * inv255
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * inv255
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      const i = (y0 + x) * 4
      od[i] = ((-dx * inv) * 0.5 + 0.5) * 255 + 0.5 | 0
      od[i + 1] = ((-dy * inv) * 0.5 + 0.5) * 255 + 0.5 | 0
      od[i + 2] = (inv * 0.5 + 0.5) * 255 + 0.5 | 0
      od[i + 3] = 255
    }
  }
  dctx.putImageData(out, 0, 0)
  const tex = new CanvasTexture(dstCanvas)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.anisotropy = 4
  return tex
}

let pavingCache: { map: CanvasTexture; normalMap: CanvasTexture; roughnessMap: CanvasTexture } | undefined

function withRepeat(tex: CanvasTexture, rx: number, ry: number): CanvasTexture {
  if (rx === 1 && ry === 1) return tex
  const copy = tex.clone()
  copy.repeat.set(rx, ry)
  copy.needsUpdate = true
  return copy
}

/** Painted European sandstone flagstone PBR set (256x256 cached albedo + Sobel normal + roughness). */
export function getPavingTextures(repeatX: number, repeatY: number) {
  if (pavingCache) {
    return {
      map: withRepeat(pavingCache.map, repeatX, repeatY),
      normalMap: withRepeat(pavingCache.normalMap, repeatX, repeatY),
      roughnessMap: withRepeat(pavingCache.roughnessMap, repeatX, repeatY),
    }
  }
  const S = 1024
  const P = 256
  const cColor = document.createElement('canvas')
  const cHeight = document.createElement('canvas')
  const cRough = document.createElement('canvas')
  cColor.width = cColor.height = cHeight.width = cHeight.height = cRough.width = cRough.height = P
  const ctxC = cColor.getContext('2d')!
  const ctxH = cHeight.getContext('2d')!
  const ctxR = cRough.getContext('2d')!
  ctxC.scale(P / S, P / S)
  ctxH.scale(P / S, P / S)
  ctxR.scale(P / S, P / S)

  // Delicate warm mortar bed (subtle recessed seam, never thick cartoon brown)
  ctxC.fillStyle = '#b48a6e'
  ctxC.fillRect(0, 0, S, S)
  ctxH.fillStyle = '#555555'
  ctxH.fillRect(0, 0, S, S)
  ctxR.fillStyle = '#f0f0f0'
  ctxR.fillRect(0, 0, S, S)

  // Seed each stone separately so the two halves at the wrap seam match.
  // Soft silky sandstone tones closely matching reference palette
  const tones = ['#ebd0b2', '#efd6ba', '#e5c6a5', '#f2dac1', '#e8cbb0', '#e0bfa0']
  const rows = 8, rh = S / rows
  const cols = 4, cw = S / cols

  for (let i = 0; i < rows; i++) {
    const shift = (i % 2) * (cw * 0.5)
    for (let j = -1; j <= cols; j++) {
      const r = seeded(777+i*cols+((j+cols)%cols))
      const u = j * cw + shift
      const v = i * rh
      const pad = 3 // tight razor-crisp hairline chamfer seam!
      const sw = cw - pad * 2
      const sh = rh - pad * 2
      const base = tones[Math.floor(r() * tones.length)]

      // Main stone with subtle vertical sunlit gradient
      const grad = ctxC.createLinearGradient(u, v + pad, u, v + sh)
      grad.addColorStop(0.0, '#f8e6ce')
      grad.addColorStop(0.18, base)
      grad.addColorStop(0.88, base)
      grad.addColorStop(1.0, '#d5ad8d')
      ctxC.fillStyle = grad
      ctxC.beginPath(); ctxC.roundRect(u + pad, v + pad, sw, sh, 10); ctxC.fill()

      // Fine painterly mineral speckles & subtle brushed stone streaks
      for (let k = 0; k < 28; k++) {
        ctxC.fillStyle = k % 2 ? 'rgba(255,248,228,0.12)' : 'rgba(130,86,62,0.08)'
        ctxC.beginPath()
        ctxC.ellipse(u + 14 + r() * (sw - 28), v + 12 + r() * (sh - 24), 4 + r() * 14, 2 + r() * 6, r() * 0.6, 0, Math.PI * 2)
        ctxC.fill()
      }
      // Subtle micro-chipped corner bevel highlight
      ctxC.strokeStyle = 'rgba(255,246,222,0.28)'
      ctxC.lineWidth = 2
      ctxC.beginPath(); ctxC.roundRect(u + pad + 1.5, v + pad + 1.5, sw - 3, sh - 3, 9); ctxC.stroke()

      // Smoothly beveled raised flagstone heightfield for crisp Sobel normal map
      const hv = 205 + Math.floor(r() * 34)
      ctxH.fillStyle = `rgb(${hv},${hv},${hv})`
      ctxH.beginPath(); ctxH.roundRect(u + pad + 2, v + pad + 2, sw - 4, sh - 4, 10); ctxH.fill()
      ctxH.strokeStyle = 'rgb(148,148,148)'
      ctxH.lineWidth = 4
      ctxH.beginPath(); ctxH.roundRect(u + pad + 1, v + pad + 1, sw - 2, sh - 2, 10); ctxH.stroke()

      // Soft roughness variation across stones so golden sun skims naturally
      const rv = 148 + Math.floor(r() * 58)
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`
      ctxR.beginPath(); ctxR.roundRect(u + pad, v + pad, sw, sh, 10); ctxR.fill()
    }
  }

  const map = new CanvasTexture(cColor)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = 4

  const normalMap = heightToNormal(cHeight, 1.55, 1, 1)
  const roughnessMap = new CanvasTexture(cRough)
  roughnessMap.wrapS = roughnessMap.wrapT = RepeatWrapping
  roughnessMap.minFilter = LinearMipmapLinearFilter
  roughnessMap.anisotropy = 4

  pavingCache = { map, normalMap, roughnessMap }
  return {
    map: withRepeat(map, repeatX, repeatY),
    normalMap: withRepeat(normalMap, repeatX, repeatY),
    roughnessMap: withRepeat(roughnessMap, repeatX, repeatY),
  }
}
