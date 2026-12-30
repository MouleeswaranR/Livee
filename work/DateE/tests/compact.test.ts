import {test} from 'node:test'
import assert from 'node:assert/strict'
import {districts,streetMove,districtAt} from '../shared/streets.ts'
import {streetTrees,terraces} from '../shared/scenery.ts'
import {createHeading} from '../web/camera.ts'

test('held turns do not spin, and forward preserves a completed turn',()=>{
  for(const dir of [-1,1]){
    const heading=createHeading()
    for(let i=0;i<100;i++)assert.equal(heading(dir,0,0),-dir*Math.PI/2)
    assert.equal(heading(0,1,0),-dir*Math.PI/2)
    heading(0,0,0)
    assert.equal(heading(0,1,0),-dir*Math.PI/2)
    assert.equal(heading(0,1,.8),.8)
  }
})
test('street furniture, forest trunks, and townhouses reject swept movement',()=>{
  const community=districts[10]
  for(const [x,z] of [[-23.35,7.3],[-23.35,3.1],[-30.9,.32],[-21.1,3.7],[-28+9,1],[-25,21]]){
    const target=community[2]+z
    assert.ok(streetMove(community,{x,z:target+2.5},0,-4,[]).z>target)
  }
  for(const {district,x,z} of [...streetTrees,...terraces]){
    const d=districts[district],p={x:d[1]+x,z:d[2]+z}
    assert.deepEqual(streetMove(d,p,.01,.01,[]),p)
  }
  const d=districts[0]
  assert.ok(streetMove(d,{x:-8.8,z:6},0,-6,[]).z>2.5)
})
test('every district has an adjacent street and no change in pace across an open seam',()=>{
  for(const d of districts)assert.ok(districts.some(o=>o!==d&&Math.hypot(o[1]-d[1],o[2]-d[2])===112))
  let p={x:-49,z:2}
  for(let j=0;j<100;j++){
    const next=streetMove(districtAt(p),p,-.2,0,[])
    assert.ok(Math.abs(next.x-p.x+.2)<1e-8)
    p=next
  }
  assert.equal(districtAt(p),districts[1])
})
