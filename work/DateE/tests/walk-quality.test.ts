import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {nearbyDistricts,frameBudget} from '../web/walkQuality.ts'
import {cityAsset,unpackCityModel} from '../web/cityAssets.ts'
import {districts} from '../shared/streets.ts'

test('Community walk stages the approaching district without loading Central or flapping at the edge',()=>{
  const community=districts[10],nature=districts[3]
  const at=(x:number,z:number,low=false,previous=[community] as (typeof districts[number])[])=>nearbyDistricts(districts,community,{x,z},low,previous)
  for(const low of [true,false]){
    for(const [x,z] of [[-28,-102],[-20,-93],[28,-109]])assert.deepEqual(at(x,z,low),[community])
    assert.ok(at(53,-102,low).includes(nature))
    assert.ok(at(51,-61,low).includes(nature))
  }
  assert.deepEqual(at(33,-112),[community])
  const entering=at(36,-112)
  assert.ok(entering.includes(nature))
  assert.ok(at(33,-112,false,entering).includes(nature))
  assert.deepEqual(at(21,-112,false,entering),[community])
  assert.deepEqual(at(36,-112,true),[community])
  assert.ok(nearbyDistricts(districts,nature,{x:57,z:-55},true,[]).includes(nature))
})

test('slow frames lower the resolution only after sustained load, with slower recovery',()=>{
  const sample=frameBudget()
  let reduced=false
  for(let i=0;i<3;i++)reduced=sample(2,reduced)
  for(let i=0;i<42;i++)reduced=sample(.05,reduced)
  assert.equal(reduced,false)
  for(let i=0;i<24;i++)reduced=sample(.05,reduced)
  assert.equal(reduced,true)
  for(let i=0;i<200;i++)reduced=sample(1/60,reduced)
  assert.equal(reduced,true)
  for(let i=0;i<600;i++)reduced=sample(1/60,reduced)
  assert.equal(reduced,false)
})

test('compressed district round trips losslessly and invalid bundles trigger fallback',async()=>{
  const path='/models/districts/d11_community.glb'
  assert.equal(cityAsset(path),path)
  const glb=readFileSync('web/public'+path)
  const result=await unpackCityModel(new Response(gzipSync(glb)))
  assert.ok(glb.equals(new Uint8Array(result)))
  await assert.rejects(unpackCityModel(new Response(null,{status:404})))
  await assert.rejects(unpackCityModel(new Response(gzipSync('not a district'))))
})
