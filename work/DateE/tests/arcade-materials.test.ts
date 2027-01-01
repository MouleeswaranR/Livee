import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {getWorldDoors} from '../shared/worldManifest.ts'
import {Mesh,Vector3,MeshStandardMaterial,NoColorSpace,RepeatWrapping,SRGBColorSpace,Texture} from 'three'
import {arcadeMaps,dressSurface,roomStyle,roofPanel} from '../web/UltraArcadeMaterials.ts'
import {shops} from '../web/arcadeKit.ts'
import {plaza} from '../shared/scene.ts'

test('Ultra neighbour hinges align with their live collision pivots',async()=>{
  const bytes=readFileSync('desktop-assets/models/districts/plaza_neighbors_ultra.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  for(const door of getWorldDoors()){
    const node=scene.getObjectByName('NB_Door_'+door.id)
    assert.ok(node,door.id)
    const p=node.getWorldPosition(new Vector3())
    assert.ok(Math.hypot(p.x-door.worldHingeX,p.z-door.worldHingeZ)<.001,door.id)
  }
})

test('Ultra maps are complete, metric, non-metallic and use the proper colour spaces',()=>{
  assert.equal(new Set(arcadeMaps).size,12)
  const textures=arcadeMaps.map(path=>{
    const bytes=readFileSync('desktop-assets'+path)
    assert.equal(bytes.toString('ascii',1,4),'PNG')
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20),bytes[24]],[512,512,8])
    return new Texture()
  })
  for(const [i,surface] of (['paving','plaster','tile','stucco'] as const).entries()){
    const material=new MeshStandardMaterial()
    dressSurface(material,surface,textures)
    const {map,normalMap,roughnessMap}=material
    assert.equal(map,textures[i*3])
    assert.equal(map!.colorSpace,SRGBColorSpace)
    assert.equal(material.metalness,0)
    assert.equal(material.aoMap,roughnessMap)
    assert.equal(material.metalnessMap,null)
    for(const data of [normalMap!,roughnessMap!]){
      assert.equal(data.colorSpace,NoColorSpace)
      assert.equal(data.flipY,false)
      assert.equal(data.wrapS,RepeatWrapping)
      assert.ok(data.repeat.equals(map!.repeat))
    }
    assert.ok(material.normalScale.y<0)
    if(surface==='paving')assert.ok(Math.abs(1/(15*map!.repeat.y)-1/3)<.001)
    if(surface==='tile')assert.ok(Math.abs(1/(12*map!.repeat.y)-.36)<.001)
  }
})

test('roof tile overlaps face downhill and meet across linked bays in every level',async()=>{
  for(const level of ['close','middle','distant']){
    const bytes=readFileSync('desktop-assets/models/arcade/'+level+'.glb')
    const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
    const roof=scene.children.find(o=>o.userData.part==='Roof') as Mesh
    const center=roofPanel(roof.geometry,false)
    const outer=roofPanel(roof.geometry,true)
    const {position,normal,uv}=center.attributes
    const slopes=new Set<number>()
    for(let i=0;i<position.count;i++){
      if(normal.getY(i)<.9||Math.abs(position.getZ(i))<.1)continue
      slopes.add(Math.sign(position.getZ(i)))
      assert.ok(Math.abs(uv.getY(i)-Math.abs(position.getZ(i)))<.001)
      assert.ok(Math.abs(outer.attributes.uv.getX(i)-uv.getX(i)-3.2)<.001)
    }
    assert.equal(slopes.size,2)
    assert.ok(roof.geometry.attributes.uv!==uv)
  }
})

test('arcade room lights, curtains and paired details follow the world seed',()=>{
  const seed=plaza().seed
  const rooms=(s:number)=>shops.flatMap(shop=>[-3.2,0,3.2].map(x=>roomStyle(s,shop.x+x,1)))
  assert.deepEqual(rooms(seed),rooms(seed))
  assert.notDeepEqual(rooms(seed),rooms(seed+1))
  for(const key of ['lit','curtain','flowers','shutters'] as const){
    assert.ok(new Set(rooms(seed).map(room=>room[key])).size>1,key)
  }
  for(const shop of shops){
    assert.equal(roomStyle(seed,shop.x,0).lit,true)
    assert.deepEqual(roomStyle(seed,shop.x-3.2,1),roomStyle(seed,shop.x-3.200000047,1))
  }
})
