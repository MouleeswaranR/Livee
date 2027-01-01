import {test} from 'node:test'
import assert from 'node:assert/strict'
import {areas,areaOf,cameraLimit,defaultKeys,readBindings,readSafe,rebind,zoomLevel} from '../web/desktopWalk.ts'
import {districts,streetMove} from '../shared/streets.ts'
import {nearbyDistricts} from '../web/walkQuality.ts'

test('binding swaps preserve every command, reject malformed saves and limit zoom',()=>{
  const next=rebind(defaultKeys,'up','q')
  assert.equal(next.sit,'w')
  assert.equal(next.up,'q')
  assert.deepEqual(readBindings(JSON.stringify(next)),next)
  assert.deepEqual(readBindings(JSON.stringify({...next,left:'q'})),defaultKeys)
  assert.equal(rebind(next,'up','Escape'),next)
  assert.deepEqual([zoomLevel(-2),zoomLevel(3),zoomLevel(NaN)],[.64,1.45,1])
})

test('every public edge stages the next district before crossing and releases the old instance',()=>{
  assert.equal(areas.length,12)
  let count=0
  for(const d of districts){
    const area=areaOf(d)
    assert.ok(area.scenery.every(s=>/^\/models\/(districts|experiences)\//.test(s)))
    assert.ok(area.collisions.includes('street'))
    for(const n of area.neighbours){
      count++
      for(const low of [false,true]){
        const before={x:d[1]+(n[1]-d[1])*.45,z:d[2]+(n[2]-d[2])*.45}
        const loaded=nearbyDistricts(districts,d,before,low,[d])
        assert.deepEqual(new Set(loaded),new Set([d,n]))
        const after=nearbyDistricts(districts,n,{x:n[1],z:n[2]},low,loaded)
        assert.deepEqual(after,[n])
      }
    }
  }
  assert.equal(count,34)
})

test('camera sweeps both awnings and stops short of a wall or canopy',()=>{
  const d=districts[0]
  const west=streetMove(d,{x:-.35,z:1},0,-5,[])
  assert.ok(west.z>=-2.48&&west.z< -2.2)
  assert.ok(cameraLimit(d,west,Math.PI,6.6,[],[],false)<1)
  const patioStop=streetMove(d,{x:6.36,z:1},0,-5,[])
  assert.ok(patioStop.z>=-1.28&&patioStop.z< -0.95)
  assert.ok(streetMove(d,{x:3.75,z:0},0,-4,[]).z>=-1.85)
  assert.equal(streetMove(d,{x:2,z:1},0,-6,[]).z,-5)
  for(const x of [-1,5]){
    const dist=cameraLimit(d,{x,z:1},Math.PI,6.6,[],[],false)
    assert.ok(dist>2&&dist<3.13)
  }
  const p={x:2,z:3}
  assert.equal(cameraLimit(d,p,0,6.6,[],[],false),6.6)
  assert.ok(cameraLimit(d,p,0,6.6,[[2,7,3,.2]],[],false)<3.6)
  assert.ok(cameraLimit(d,p,0,6.6,[],[{x:2,z:8}],false)<4)
})

test('safe return rejects stale positions, changed collision, non-numeric and private coordinates',()=>{
  const p={id:'d01_central',x:0,z:5.4,yaw:0}
  assert.deepEqual(readSafe(JSON.stringify(p),[]),p)
  assert.equal(readSafe(JSON.stringify(p),[[0,5,2,2]]),undefined)
  // A stale entrance at a patio table must fall back to plaza spawn.
  assert.equal(readSafe(JSON.stringify({...p,x:-1,z:1}),[]),undefined)
  for(const invalid of [{id:'private'},{x:310},{yaw:'0'},{z:null},{z:-4},{x:2,z:-7}]){
    assert.equal(readSafe(JSON.stringify({...p,...invalid}),[]),undefined)
  }
})

