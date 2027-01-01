import assert from 'node:assert/strict'
import test from 'node:test'
import {Euler,Vector3} from 'three'
import sharp from 'sharp'
import {defaults,environmentRotation,lamps,lampDecay,lampPower,lighting,localWeight,poolSize,probe,readEffects,resolveEffects,shadowAnchor} from '../web/ultraLight.ts'
import type {Daylight} from '../web/daylight.ts'

test('only supported booleans override the default dry street',()=>{
  assert.deepEqual(readEffects('oops'),defaults)
  assert.deepEqual(readEffects('null'),defaults)
  assert.deepEqual(readEffects('{"ssr":"on","city":"oops","bloom":false}'),{...defaults,bloom:false})
  const wet={...defaults,ssr:true,wet:true,skin:true}
  assert.equal(resolveEffects(wet,true).ssr,true)
  assert.equal(resolveEffects({...wet,wet:false},true).ssr,false)
  assert.deepEqual(resolveEffects(wet,false),{wet:false,ssr:false,bloom:false,fog:true,shafts:true,skin:true})
  assert.ok(Object.values(resolveEffects({...wet,enabled:false},true)).every(v=>!v))
})

test('the reflected key and snapped shadow camera agree with each celestial direction',()=>{
  assert.equal(Object.keys(lighting).length,4)
  for(const time of Object.keys(lighting) as Daylight[]){
    const sky=lighting[time]
    assert.ok(sky.fog[0]<sky.fog[1])
    const e=environmentRotation(time)
    const n=new Vector3(...sky.direction).normalize()
    assert.ok(n.clone().applyEuler(new Euler(-e.x,-e.y,-e.z)).distanceTo(probe)<1e-6)
    const snap=shadowAnchor(time),p=new Vector3(9.75,0,-14.5)
    const anchor=snap(p.clone())
    assert.ok(anchor.distanceTo(p)<52/2048)
    assert.ok(snap(anchor.clone()).distanceTo(anchor)<1e-9)
    assert.ok(Math.abs(p.dot(n)-anchor.dot(n))<1e-9)
  }
  assert.ok(lighting.Night.power<lighting.Noon.power)
  assert.ok(lighting.Night.warmth>lighting.Noon.warmth)
})

test('light budget keeps the patio candles and upper floor fixtures local',()=>{
  assert.equal(poolSize,4)
  for(const [i] of lamps.entries()){
    assert.ok(lampPower(i,'Night')>lampPower(i,'Noon'))
    assert.ok(lampPower(i,'Noon')>0)
  }
  const street=lamps.findIndex(([x,,z])=>x===-3.8&&z===6.8)
  const output=lampPower(street,'Night')
  assert.ok(output/Math.pow(1,lampDecay(street))<5)
  assert.ok(output/Math.pow(5,lampDecay(street))>1)
  for(const p of [{x:-1.95,y:0,z:1.15},{x:5.1,y:0,z:1.2},{x:1.5,y:4.38,z:-6.4}]){
    const nearest=lamps.map((l,i)=>({l,w:localWeight(i,p)})).sort((a,b)=>b.w-a.w)
    assert.ok(nearest[0].w>.85)
    assert.equal(nearest[0].l[0],p.x)
  }
  assert.ok(lamps.every((_,i)=>localWeight(i,{x:50,y:0,z:50})===0))
})

test('indirect map has distinct warm floors inside each shop and no daytime imprint on the street',async()=>{
  const {data,info}=await sharp('desktop-assets/models/arcade/indirect.png').raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[384,384,3])
  function at(x:number,z:number,floor:number){
    const i=3*((Math.floor(-z*8)+192*(1-floor))*384+Math.floor((24+x)*8))
    return [...data.subarray(i,i+3)]
  }
  for(const [x,z] of [[2,-10],[-14.5,-16],[16.5,-15]]){
    for(const floor of [0,1]){
      const [r,g,b]=at(x,z,floor)
      assert.ok(r>g&&g>b&&b>0)
      assert.deepEqual(at(0,-1,floor),[0,0,0])
    }
    assert.notDeepEqual(at(x,z,0),at(x,z,1))
  }
})

