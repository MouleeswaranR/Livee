import {cityAsset} from './cityAssets.ts'
import {
  Box3, Color, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace,
  Texture, TextureLoader, Vector2, Vector3
} from 'three'
import { getPavingTextures } from './sandstone.ts'
import { controls } from './controls.ts'

export type FloorId = 'pavement_05' | 'stone_tiles_02' | 'cobblestone_floor_001'

// Real-world Poly Haven tile sizes (meters) so repeating density matches avatar scale.
export const floorTileMeters: Record<FloorId, number> = {
  pavement_05: 3.45,
  stone_tiles_02: 2.0,
  cobblestone_floor_001: 2.4
}

type TextureSet = { map: Texture; normalMap: Texture; roughnessMap: Texture }

const loader = new TextureLoader()
const baseCache: Partial<Record<FloorId, TextureSet>> = {}
const pendingClones = new WeakMap<Texture, Texture[]>()

function configure(tex: Texture, color: boolean) {
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.anisotropy = 4
  if (color) tex.colorSpace = SRGBColorSpace
  return tex
}

function loadMap(url: string, color: boolean) {
  const tex = loader.load(cityAsset(url), () => {
    const clones = pendingClones.get(tex)
    if (clones) {
      for (const c of clones) c.needsUpdate = true
      pendingClones.delete(tex)
    }
    controls.redraw()
  })
  return configure(tex, color)
}

/** Lazily load a local CC0 Poly Haven floor texture set (1k JPGs under /textures/floors/). */
export function getFloorBase(id: FloorId): TextureSet {
  const cached = baseCache[id]
  if (cached) return cached
  const set: TextureSet = {
    map: loadMap(`/textures/floors/${id}_diff_1k.jpg`, true),
    normalMap: loadMap(`/textures/floors/${id}_nor_gl_1k.jpg`, false),
    roughnessMap: loadMap(`/textures/floors/${id}_rough_1k.jpg`, false)
  }
  baseCache[id] = set
  return set
}

/** Return cloned textures with explicit world-space repeat factors for a given floor span (meters). */
export function getFloorMaps(id: FloorId, widthMeters: number, depthMeters: number): TextureSet {
  const base = getFloorBase(id)
  const tile = floorTileMeters[id]
  const rx = Math.max(1, widthMeters / tile)
  const ry = Math.max(1, depthMeters / tile)
  const cloneTex = (t: Texture) => {
    // Texture.clone() schedules an upload even when the loader has no pixels.
    // Share the source but keep the repeat transform local to each surface.
    const c = configure(new Texture(), t.colorSpace===SRGBColorSpace)
    c.source = t.source
    c.repeat.set(rx, ry)
    if (t.image) {
      c.needsUpdate = true
    } else {
      const list = pendingClones.get(t) || []
      list.push(c)
      pendingClones.set(t, list)
    }
    return c
  }
  return {
    map: cloneTex(base.map),
    normalMap: cloneTex(base.normalMap),
    roughnessMap: cloneTex(base.roughnessMap)
  }
}

export function createFloorMaterial(
  id: FloorId,
  widthMeters: number,
  depthMeters: number,
  options?: { tint?: string; normalStrength?: number; roughness?: number }
) {
  const maps = getFloorMaps(id, widthMeters, depthMeters)
  const n = options?.normalStrength ?? 0.85
  return new MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new Vector2(n, n),
    roughnessMap: maps.roughnessMap,
    roughness: options?.roughness ?? 0.9,
    metalness: 0.02,
    color: new Color(options?.tint ?? '#ffffff')
  })
}

/** Assign crisp world-space planar UVs (x/tile, z/tile) to a flat horizontal mesh copy. */
function applyPlanarFloorUvs(mesh: Mesh, tileMeters: number) {
  const geo = mesh.geometry
  const pos = geo.getAttribute('position')
  if (!pos) return
  mesh.updateWorldMatrix(true, false)
  const box = new Box3().setFromObject(mesh)
  // Only reproject flat/horizontal ground slabs so vertical walls/curbs stay intact.
  const height = box.max.y - box.min.y
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z)
  if (height > 1.2 || span < 1.0) return
  const cloned = geo.clone()
  const uv = cloned.getAttribute('uv')
  if (uv) {
    const v = new Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
      uv.setXY(i, v.x / tileMeters, v.z / tileMeters)
    }
    uv.needsUpdate = true
    mesh.geometry = cloned
  }
}

// Four 60 cm stones per repeat. Share the maps across every central slab.
let sandstone:TextureSet|undefined
function plazaMaps(){
  return sandstone ??= getPavingTextures(1,1)
}

// Match the world-space UVs on the raised kerb and the café threshold.
export function centralPaving(){
  return new MeshStandardMaterial({...plazaMaps(), color:'#dfcbb9',
    roughness:.96, normalScale:new Vector2(.56,.56)})
}
/** Map named Blender GLTF floor materials to the appropriate local Poly Haven CC0 floor set. */
export function applyGltfFloorMesh(mesh: Mesh, mat: MeshStandardMaterial, worldHint?: string) {
  const key = (mat.name || '').toLowerCase()
  const isCobble =
    key.includes('plaza_cobble') ||
    key.includes('cobble_a') ||
    key.includes('cobble_b') ||
    key.includes('cobble_border')
  const isPave =
    key.includes('asphalt_road') ||
    key.includes('pavement') ||
    key.includes('sidewalk')
  const isInteriorTile =
    key.includes('wood_floor_warm') &&
    (worldHint === 'cafe' || worldHint === 'apartment' || worldHint === 'd01_central')

  let floorId: FloorId | null = null
  let tint = '#ffffff'
  let normalStrength = 0.85
  let roughness = 0.9

  if (isCobble) {
    floorId = 'cobblestone_floor_001'
    tint = key.includes('border') ? '#e8c4a6' : '#f7e5d6'
    normalStrength = 0.92
  } else if (isPave) {
    floorId = 'pavement_05'
    tint = key.includes('asphalt') ? '#8d8790' : '#f2e8de'
    normalStrength = 0.82
  } else if (isInteriorTile) {
    floorId = 'stone_tiles_02'
    tint = worldHint === 'apartment' ? '#f6e7d4' : '#f3dfc9'
    normalStrength = 0.62
    roughness = 0.78
  }

  if (!floorId) return false
  const plazaStone = isCobble && worldHint==='d01_central'
  const base = plazaStone ? plazaMaps() : getFloorBase(floorId)
  if(plazaStone){ tint='#e9d9c9'; normalStrength=.56 }
  mat.map = base.map
  mat.normalMap = base.normalMap
  mat.roughnessMap = base.roughnessMap
  mat.normalScale = new Vector2(normalStrength, normalStrength)
  mat.roughness = roughness
  mat.metalness = 0.02
  mat.color = new Color(tint)
  mat.needsUpdate = true
  applyPlanarFloorUvs(mesh, floorTileMeters[floorId])
  return true
}

/** Pick the appropriate floor texture for a district's walkable street/square pad. */
export function floorForDistrict(id: string): { id: FloorId; tint: string } {
  switch (id) {
    case 'd01_central':
    case 'd04_nature':
    case 'd08_creative':
    case 'd11_community':
      return { id: 'cobblestone_floor_001', tint: id === 'd04_nature' ? '#e3dfd3' : '#f7e5d6' }
    case 'd05_coastal':
    case 'd09_romantic':
    case 'd10_adventure':
    case 'd12_fantasy':
      return { id: 'stone_tiles_02', tint: id === 'd10_adventure' ? '#ecf2f8' : '#f7eee2' }
    default:
      return { id: 'pavement_05', tint: '#f4ece3' }
  }
}

export function isSharedFloorTexture(tex: Texture | null | undefined) {
  if (!tex) return false
  if (sandstone && Object.values(sandstone).includes(tex)) return true
  for (const s of Object.values(baseCache)) {
    if (s && (s.map === tex || s.normalMap === tex || s.roughnessMap === tex)) return true
  }
  return false
}

export function disposeFloorMaterial(mat: MeshStandardMaterial) {
  if (mat.map && !isSharedFloorTexture(mat.map)) mat.map.dispose()
  if (mat.normalMap && !isSharedFloorTexture(mat.normalMap)) mat.normalMap.dispose()
  if (mat.roughnessMap && !isSharedFloorTexture(mat.roughnessMap)) mat.roughnessMap.dispose()
  mat.dispose()
}
