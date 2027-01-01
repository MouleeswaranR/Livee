import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {getWorldDoors,isInsideBuildingVolume,localToWorldXZ} from '../shared/worldManifest.ts'
import {getStaticWorld} from '../shared/streets.ts'
import {isWorldClear,resolveWorldMove} from '../shared/worldCollision.ts'
import {bindWorldDoors,clearDoorOverrides,getDynamicDoorBlocks,stepWorldDoors,toggleDoorsForBuilding} from '../web/shopDoors.ts'

test('exported shop door pivots match the collision manifest',async()=>{
  for(const path of [
    'web/public/models/districts/plaza_neighbors_low.glb',
    'web/public/models/districts/plaza_neighbors_full.glb',
  ]){
    const bytes=readFileSync(path)
    const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
    const handles=bindWorldDoors(scene)
    assert.equal(handles.length,getWorldDoors().length,path)
    assert.equal(new Set(handles.map(h=>h.spec.id)).size,handles.length)
    for(const {obj,spec} of handles){
      const hinge=obj.getWorldPosition(new Vector3())
      assert.ok(Math.hypot(hinge.x-spec.worldHingeX,hinge.z-spec.worldHingeZ)<.001,path+' '+spec.id)
    }
  }
})

test('shop door colliders follow the live hinge, manual override and occupied threshold',t=>{
  clearDoorOverrides()
  t.after(clearDoorOverrides)
  const root=new Group()
  for(const door of getWorldDoors()){
    const node=new Group()
    node.name='NB_Door_'+door.id
    root.add(node)
  }
  const handles=bindWorldDoors(root)
  assert.equal(handles.length,4)
  for(const {spec} of handles.filter(h=>h.spec.swingDir===1)){
    const {originX,originZ,yaw,hingeZ,buildingId}=spec
    const at=(z:number)=>localToWorldXZ(0,hingeZ+z,originX,originZ,yaw)
    const start=at(1.15),end=at(-1.1)
    const walk=()=>{
      const p=resolveWorldMove(getStaticWorld(),start.x,start.z,end.x-start.x,end.z-start.z,
        {y:0,extraBlocks:getDynamicDoorBlocks()})
      return Math.hypot(p.x-end.x,p.z-end.z)
    }
    stepWorldDoors(handles,start,.05,true)
    assert.ok(walk()<.05,'open doorway '+buildingId)
    assert.equal(toggleDoorsForBuilding(buildingId,at(0)),true)
    stepWorldDoors(handles,at(0),.05,true)
    assert.ok(walk()<.05,'cannot close on occupant')
    assert.equal(toggleDoorsForBuilding(buildingId,start),false)
    stepWorldDoors(handles,start,.05,true)
    assert.ok(walk()>1,'closed leaf must block '+buildingId)
    assert.equal(toggleDoorsForBuilding(buildingId,start),true)
    stepWorldDoors(handles,start,.05,true)
    assert.ok(walk()<.05,'reopening clears path')
  }
  assert.deepEqual(getDynamicDoorBlocks(4),[])
})

// Same floor plan coordinates, different vertical spans. The edge of the
// upstairs study desk crosses the centre aisle at ground level.
test('Folio study desk only blocks its own floor',()=>{
  const w=getStaticWorld()
  const aisle=localToWorldXZ(0,1.9,16.5,-15,.18)
  assert.equal(isWorldClear(w,aisle.x,aisle.z,{y:.23}),true)
  assert.equal(isWorldClear(w,aisle.x,aisle.z,{y:4.18}),false)
})

test('isInsideBuildingVolume prunes encroaching tree sprigs without touching open plaza',()=>{
  // Center of Rose Bakery upper floor & Folio & Tea must report true
  assert.equal(isInsideBuildingVolume(-14.5,5.5,-16.0,0.9),true)
  assert.equal(isInsideBuildingVolume(16.5,5.5,-15.0,0.9),true)
  // Oak crown point that used to poke through Rose Bakery east front corner
  const corner=localToWorldXZ(4.8,3.9,-14.5,-16.0,-0.22)
  assert.equal(isInsideBuildingVolume(corner.x,5.2,corner.z,0.9),true)
  // Open plaza center stays clear
  assert.equal(isInsideBuildingVolume(0,4.5,2.0,0.9),false)
  // Every hero oak sprig remaining after pruning stays strictly outside Rose Bakery walls
  const oak=JSON.parse(readFileSync('web/public/models/vegetation/hero_oak_sprigs.json','utf8')) as {sprigs:number[][]}
  const c=Math.cos(0.4),s=Math.sin(0.4),sc=1.02
  let pruned=0,keptInside=0
  for(const sp of oak.sprigs){
    const wx=-10.2+(sp[0]*c+sp[2]*s)*sc
    const wy=sp[1]*sc
    const wz=-8.8+(-sp[0]*s+sp[2]*c)*sc
    if(isInsideBuildingVolume(wx,wy,wz,0.9))pruned++
    else if(isInsideBuildingVolume(wx,wy,wz,0.0))keptInside++
  }
  assert.ok(pruned>=40,'expected encroaching oak sprigs to be pruned')
  assert.equal(keptInside,0,'no kept sprig may sit inside any building volume')
})
