import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { districts } from '../../shared/streets.ts'
import { venues } from '../../shared/promenade.ts'
import { props, terraces, streetTrees } from '../../shared/scenery.ts'
import { buildings } from '../../shared/city.ts'
import { plaza } from '../../shared/scene.ts'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const read=path=>readFileSync(path,'utf8')
const publicDir='web/public'
const manifests=publicDir+'/world/manifests/'
const models=[publicDir,'desktop-assets'].flatMap(folder=>readdirSync(folder+'/models',{recursive:true}).filter(f=>f.endsWith('.glb')).sort().map(path=>{
  const file='/models/'+path.replaceAll('\\','/')
  const bytes=readFileSync(folder+file)
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
  const references=json.nodes.filter(n=>/COL_|collis|door|seat|entrance|spawn|bench|anchor|chair/i.test(n.name)||file.includes('collisions'))
  return {file,folder,sha256:createHash('sha256').update(bytes).digest('hex'),references}
}))
assert.equal(new Set(models.map(m=>m.file)).size,models.length,'Duplicate runtime model path')
const map=districts.map(([id,x,z,dx,dz],i)=>{
  const manifest=JSON.parse(read(manifests+id+'_manifest.json'))
  assert.equal(manifest.districtId,id)
  return {id,origin:[x,z],spawn:[x+dx,z+dz],manifest,
    landmarks:venues.filter(v=>v.district[0]===id),localPropColliders:props[i],
    trees:streetTrees.filter(t=>t.district===i),terraces:terraces.filter(t=>t.district===i)}
})
assert.equal(map.length,12)
const references={}
for(const folder of ['server','web','shared']){
  for(const file of readdirSync(folder).filter(f=>/\.tsx?$/.test(f))){
    const path=folder+'/'+file
    const lines=read(path).split('\n').flatMap((s,i)=>/storage|collection|checkpoint|localStorage|sessionStorage|\b(put|key|get|list)\(|_v\d+|seat|\.door\b|spawn/i.test(s)?[[i+1,s.trim()]]:[])
    if(lines.length)references[path]=lines
  }
}
const result={cafe:JSON.parse(read(publicDir+'/world/interactions/bloom_cafe_anchors.json')),master:JSON.parse(read(manifests+'city_master_manifest.json')),map,models,buildings,
  plaza:plaza(),collisionSource:read('shared/streets.ts'),references}
const data=JSON.stringify(result,null,2)
const version=createHash('sha256').update(data).digest('hex').slice(0,12)
mkdirSync('.local/inventory',{recursive:true})
writeFileSync('.local/inventory/'+version+'.json',data)
console.log({version,models:models.length,landmarks:venues.length,anchors:map.flatMap(m=>m.manifest.anchors||[]).length,colliders:props.flat().length})
