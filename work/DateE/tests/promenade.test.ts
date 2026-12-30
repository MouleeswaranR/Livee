import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Euler,Mesh,Quaternion} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {footpath,venues} from '../shared/promenade.ts'
import {districtAt,districts,streetMove,type Block} from '../shared/streets.ts'

test('all venue approaches connect both ways with the shipped collision model',async()=>{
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
  assert.equal(new Set(venues.map(v=>v.name)).size,venues.length)
  assert.equal(new Set(venues.map(v=>v.district)).size,districts.length)
  for(const a of venues)for(const b of venues){
    if(a===b)continue
    const label=a.name+' to '+b.name
    let pos=a.point
    for(const next of footpath(pos,b.point,blocks)){
      const steps=Math.ceil(Math.hypot(next.x-pos.x,next.z-pos.z))
      const dx=(next.x-pos.x)/steps,dz=(next.z-pos.z)/steps
      for(let i=0;i<steps;i++)pos=streetMove(districtAt(pos),pos,dx,dz,blocks)
      assert.ok(Math.hypot(next.x-pos.x,next.z-pos.z)<.001,label+' near '+JSON.stringify(pos))
    }
    assert.ok(Math.hypot(b.point.x-pos.x,b.point.z-pos.z)<.001,label)
  }
})
