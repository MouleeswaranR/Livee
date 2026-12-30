/**
 * DateE glTF 2.0 / GLB & World Manifest Validation Pipeline
 *
 * Checks every exported GLB under web/public/models and every JSON manifest
 * under web/public/world for:
 * - Valid glTF 2.0 binary header ("glTF", version 2, exact byte length)
 * - JSON chunk parseability (mesh/node/material/accessor counts)
 * - Triangle counts estimated from index/position accessors
 * - File size budgets vs browser performance targets (< 10 MB initial scene)
 * - Anchor ID uniqueness and coordinate finiteness
 */

import fs from 'node:fs'
import path from 'node:path'

const REPO = path.resolve(import.meta.dirname, '..', '..')
const MODELS_DIR = path.join(REPO, 'web', 'public', 'models')
const WORLD_DIR = path.join(REPO, 'web', 'public', 'world')
const OUT_REPORT = path.join(REPO, 'docs', 'asset_validation_report.json')

function walk(dir, ext) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full, ext))
    else if (entry.name.endsWith(ext)) out.push(full)
  }
  return out
}

function inspectGlb(filepath) {
  const buf = fs.readFileSync(filepath)
  if (buf.length < 20) throw new Error('GLB too small')
  const magic = buf.readUInt32LE(0)
  const version = buf.readUInt32LE(4)
  const totalLen = buf.readUInt32LE(8)
  if (magic !== 0x46546c67) throw new Error(`Invalid magic: 0x${magic.toString(16)}`)
  if (version !== 2) throw new Error(`Unsupported glTF version: ${version}`)
  if (totalLen !== buf.length) throw new Error(`Length mismatch: header=${totalLen} file=${buf.length}`)
  const jsonLen = buf.readUInt32LE(12)
  const jsonType = buf.readUInt32LE(16)
  if (jsonType !== 0x4e4f534a) throw new Error('First chunk is not JSON')
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen))

  let triangles = 0
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const mode = prim.mode ?? 4
      if (mode !== 4) continue
      if (prim.indices !== undefined) {
        triangles += Math.floor((gltf.accessors[prim.indices]?.count || 0) / 3)
      } else if (prim.attributes?.POSITION !== undefined) {
        triangles += Math.floor((gltf.accessors[prim.attributes.POSITION]?.count || 0) / 3)
      }
    }
  }
  const hasNormals = (gltf.meshes || []).every(m => (m.primitives || []).every(p => p.attributes?.NORMAL !== undefined))
  const hasUvs = (gltf.meshes || []).every(m => (m.primitives || []).every(p => p.attributes?.TEXCOORD_0 !== undefined || p.attributes?.COLOR_0 !== undefined))
  const extrasCount = (gltf.nodes || []).filter(n => n.extras && Object.keys(n.extras).length > 0).length
  return {
    relPath: '/' + path.relative(path.join(REPO, 'web', 'public'), filepath).replaceAll('\\', '/'),
    bytes: buf.length,
    kb: Math.round(buf.length / 102.4) / 10,
    meshes: (gltf.meshes || []).length,
    nodes: (gltf.nodes || []).length,
    materials: (gltf.materials || []).length,
    textures: (gltf.textures || []).length,
    animations: (gltf.animations || []).length,
    skins: (gltf.skins || []).length,
    triangles,
    hasNormals,
    hasUvs,
    extrasCount,
  }
}

function main() {
  const glbFiles = walk(MODELS_DIR, '.glb').sort()
  const jsonFiles = walk(WORLD_DIR, '.json').sort()
  const errors = []
  const assets = []
  let totalBytes = 0
  let totalTriangles = 0

  for (const f of glbFiles) {
    try {
      const info = inspectGlb(f)
      assets.push(info)
      totalBytes += info.bytes
      totalTriangles += info.triangles
      if (!info.hasNormals) errors.push(`Missing normals: ${info.relPath}`)
      if (info.bytes > 10 * 1024 * 1024) errors.push(`Exceeds 10 MB single-asset budget: ${info.relPath} (${info.kb} KB)`)
    } catch (e) {
      errors.push(`GLB invalid ${path.basename(f)}: ${e.message}`)
    }
  }

  const manifests = []
  for (const f of jsonFiles) {
    try {
      const data = JSON.parse(fs.readFileSync(f, 'utf8'))
      const rel = '/' + path.relative(path.join(REPO, 'web', 'public'), f).replaceAll('\\', '/')
      if (Array.isArray(data.anchors)) {
        const ids = new Set()
        for (const a of data.anchors) {
          if (ids.has(a.id)) errors.push(`Duplicate anchor ID ${a.id} in ${rel}`)
          ids.add(a.id)
          if (!Array.isArray(a.gltfPos) || a.gltfPos.some(v => !Number.isFinite(v))) {
            errors.push(`Non-finite gltfPos for anchor ${a.id} in ${rel}`)
          }
        }
      }
      manifests.push({ relPath: rel, bytes: fs.statSync(f).size, valid: true })
    } catch (e) {
      errors.push(`JSON invalid ${path.basename(f)}: ${e.message}`)
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    glbCount: assets.length,
    manifestCount: manifests.length,
    totalBytes,
    totalMB: Math.round(totalBytes / 10485.76) / 100,
    totalTriangles,
    errors,
    assets,
    manifests,
  }
  fs.mkdirSync(path.dirname(OUT_REPORT), { recursive: true })
  fs.writeFileSync(OUT_REPORT, JSON.stringify(report, null, 2))
  console.log(`VALIDATED ${assets.length} GLBs (${report.totalMB} MB, ${totalTriangles} tris) & ${manifests.length} manifests | errors=${errors.length}`)
  if (!errors.length) {
    const number = n => n.toLocaleString('en-US')
    const catalog = [
      '# DateE Asset Catalog', '',
      'Generated by `node scripts/asset-pipeline/validate_assets.mjs` from the same data as `docs/asset_validation_report.json`.', '',
      `${assets.length} GLBs · ${manifests.length} JSON manifests · ${report.totalMB} MiB · ${number(totalTriangles)} stored triangles`, '',
      '| Asset path | KiB | Triangles | Nodes | Materials | Textures | Skins | Extras |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...assets.map(a => '| ' + [a.relPath, a.kb, number(a.triangles), a.nodes, a.materials, a.textures, a.skins, a.extrasCount].join(' | ') + ' |')
    ]
    fs.writeFileSync(path.join(REPO, 'docs', 'ASSET_CATALOG.md'), catalog.join('\n') + '\n')
  }
  if (errors.length) {
    for (const err of errors) console.error('  ERROR:', err)
    process.exitCode = 1
  }
}

main()
