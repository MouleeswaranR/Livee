import test from 'node:test'
import assert from 'node:assert/strict'
import {unitAddress,buildings,cityId,clean,avatarOptions,dateOptions,encodeDate,decodeDate} from '../shared/city.ts'
test('single city, exactly 200 distinct homes per standard building',()=>{
  assert.ok(Object.values(buildings).every(b=>b.city===cityId))
  const ids=Array.from({length:buildings.terrace.capacity},(_,i)=>unitAddress(i+1))
  assert.equal(new Set(ids).size,200)
  assert.equal(ids[0],'sunbeam/terrace/001')
  assert.equal(ids[199],'sunbeam/terrace/200')
  for(const n of [1.5,0,201,NaN,Infinity])assert.throws(()=>unitAddress(n))
})
test('public postcard round trips all choices and nothing else',()=>{
  let count=0
  for(let v=0;v<4;v++)for(let w=0;w<3;w++)for(let t=0;t<3;t++)for(let a=0;a<4;a++)for(let m=0;m<4;m++){
    const plan={Venue:v,Weather:w,Time:t,Activity:a,Mood:m}
    const input={...plan,photo:'private.jpg',message:'secret',id:'private',intent:'private'}
    assert.deepEqual(decodeDate(encodeDate(input)),plan)
    count++
  }
  assert.equal(count,576)
  for(const code of ['','0','10000x','10900','40000','00000?secret','__proto__'])assert.equal(decodeDate(code),null)
})
test('untrusted draft data cannot add fields or out-of-range values',()=>{
  assert.deepEqual(clean(avatarOptions,{Face:99,Outfit:-3,Accessory:1.5,message:'secret'}),clean(avatarOptions,null))
  assert.equal(encodeDate(clean(dateOptions,{Venue:'1'})),'00000')
})
