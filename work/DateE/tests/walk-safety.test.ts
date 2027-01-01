import {test} from 'node:test'
import assert from 'node:assert/strict'
import {districts,streetMove} from '../shared/streets.ts'
import {cameraLimit,districtIndex,readSafe,sceneryFiles} from '../web/walkSafety.ts'

test('district previews resolve the same site after district data is reloaded',()=>{
  for(const [index,d] of districts.entries()){
    assert.equal(districtIndex(structuredClone(d)),index)
  }
})

test('Bloom window boxes, patio set, and menu stop movement without closing the entrance',()=>{
  const d=districts[0]
  const west=streetMove(d,{x:-.35,z:1},0,-5,[])
  assert.ok(west.z>=-2.48&&west.z< -2.2)
  assert.ok(cameraLimit(d,west,Math.PI,6.6,[],[],false)<.72)
  const patioStop=streetMove(d,{x:6.36,z:1},0,-5,[])
  assert.ok(patioStop.z>=-1.28&&patioStop.z< -0.95)
  const limit=cameraLimit(d,{x:-.35,z:1},Math.PI,6.6,[],[],false)
  assert.ok(limit>2&&limit<3.13)
  assert.ok(streetMove(d,{x:3.75,z:0},0,-4,[]).z>=-1.85)
  assert.equal(streetMove(d,{x:2,z:1},0,-6,[]).z,-5)
})

test('camera clears walls and canopies without shortening a clear shot',()=>{
  const d=districts[0],p={x:2,z:3}
  assert.equal(cameraLimit(d,p,0,6.6,[],[],false),6.6)
  assert.ok(cameraLimit(d,p,0,6.6,[[2,7,3,.2]],[],false)<3.6)
  assert.ok(cameraLimit(d,p,0,6.6,[],[{x:2,z:8}],false)<4)
})

test('return accepts public walkable positions only, including after geometry changes',()=>{
  const p={id:'d01_central',x:0,z:5.4,yaw:0}
  assert.deepEqual(readSafe(JSON.stringify(p),[]),p)
  assert.equal(readSafe(JSON.stringify(p),[[0,5,2,2]]),undefined)
  for(const invalid of [{id:'private'},{x:310},{yaw:'0'},{z:null},{z:-4},{x:2,z:-7},{x:0,z:-3.15}]){
    assert.equal(readSafe(JSON.stringify({...p,...invalid}),[]),undefined)
  }
  assert.equal(readSafe('broken',[]),undefined)
  assert.equal(sceneryFiles(districts[11]).length,3)
  for(const d of districts)for(const file of sceneryFiles(d))assert.match(file,/^\/models\/(districts|experiences)\//)
})
