import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Euler,Mesh,Quaternion} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {venues} from '../shared/promenade.ts'
import {districtAt,districts,streetMove,type Block} from '../shared/streets.ts'

import {edges,hubs,publicRoute,hubVenue,guidedWalk} from '../shared/corridors.ts'
import {patio,ramps} from '../shared/fixtures.ts'
import {floorAt} from '../shared/streets.ts'

test('public ramps have continuous tread heights and unobstructed centre lines',()=>{
  for(const ramp of ramps){
    const {i,x,z,end,startY,endY}=ramp
    const d=districts[i]
    const start={x:d[1]+x,z:d[2]+z}
    assert.ok(Math.abs(streetMove(d,start,0,end-z,[]).z-(d[2]+end))<.001,d[0])
    for(let step=0;step<=20;step++){
      const t=step/20
      assert.ok(Math.abs(floorAt(d[0],x,z+(end-z)*t)-(startY+(endY-startY)*t))<.001)
    }
  }
})

test('the Community sign leaves the existing westbound promenade clear',()=>{
  const d=districts[10]
  const pos={x:d[1]+d[3],z:d[2]+d[4]}
  assert.equal(streetMove(d,pos,-7.25,0,[]).x,pos.x-7.25)
})

test('17 public corridors, all ordered hub pairs and every single-link detour',async()=>{
  const bytes=readFileSync('web/public/models/districts/d01_central_collisions.glb')
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  scene.updateMatrixWorld()
  const blocks:Block[]=[]
  scene.traverse(o=>{
    if(!(o instanceof Mesh)||!o.name.startsWith('COL_'))return
    o.geometry.computeBoundingBox()
    const {min,max}=o.geometry.boundingBox!
    const c=o.localToWorld(min.clone().lerp(max,.5))
    const angle=new Euler().setFromQuaternion(o.getWorldQuaternion(new Quaternion()),'YXZ').y
    blocks.push([c.x,c.z,(max.x-min.x)*o.scale.x,(max.z-min.z)*o.scale.z,angle])
  })
  assert.ok(blocks.length>0)
  assert.equal(edges.length,17)
  assert.equal(hubs.length,12)
  for(const edge of edges){
    const detour=publicRoute(edge.from,edge.to,edge)
    assert.ok(detour.length>=3)
    assert.equal(detour.at(-1),edge.to)
  }
  let count=0,direct=0
  for(const [from] of hubs)for(const [to] of hubs){
    if(from===to)continue
    const route=publicRoute(from,to)
    assert.equal(route.at(-1),to)
    if(route.length===2)direct++
    let pos=hubVenue(from).point
    const end=hubVenue(to).point
    for(const step of guidedWalk(pos,end,blocks,route.slice(1,-1))){
      const n=Math.ceil(Math.hypot(step.x-pos.x,step.z-pos.z)/.5)
      for(let i=n;i>0;i--)pos=streetMove(districtAt(pos),pos,(step.x-pos.x)/i,(step.z-pos.z)/i,blocks)
      assert.ok(Math.hypot(pos.x-step.x,pos.z-step.z)<.001,from+' to '+to)
    }
    assert.deepEqual(pos,end)
    count++
  }
  assert.equal(count,132)
  assert.equal(direct,34)
  for(const [x,z] of patio)assert.ok(streetMove(districts[0],{x,z:z+2},0,-2,blocks).z>z+1)
  assert.equal(venues.length,52)
})
