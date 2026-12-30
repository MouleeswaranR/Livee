import test from 'node:test'
import assert from 'node:assert/strict'
import {plaza,move,walkable} from '../shared/scene.ts'
const scene=plaza()
test('repeatable seeded landmarks, unique anchors and valid interaction targets',()=>{
  assert.deepEqual(scene,plaza(418))
  assert.notEqual(scene.entrance.x,plaza(419).entrance.x)
  const all=[scene.spawn,scene.entrance,...scene.seats,...scene.obstacles,...scene.actions]
  assert.equal(new Set(all.map(x=>x.id)).size,all.length)
  assert.equal(scene.seats.length,2)
  assert.deepEqual(scene.actions.map(a=>a.target),[scene.entrance,...scene.seats].map(a=>a.id))
  assert.ok(walkable(scene,scene.spawn))
})
test('can enter and leave through doorway, slide and stay in bounds even on long frames',()=>{
  const door=move(scene,scene.spawn,scene.entrance.x,0)
  const inside=move(scene,door,0,-12)
  assert.ok(inside.z< -6)
  assert.ok(move(scene,inside,0,12).z>5)
  assert.ok(move(scene,scene.spawn,0,-12).z> -4)
  assert.ok(move(scene,{x:4,z:-5},0,8).z< -4)
  assert.ok(move(scene,{x:11.67,z:5},4,2).z>6)
  for(const [x,z] of [[20,0],[-20,0],[0,20],[0,-20]])assert.ok(walkable(scene,move(scene,door,x,z)))
})
test('reject malformed positions, scenery and perimeter violations',()=>{
  for(const p of [...scene.obstacles,{x:NaN,z:0},{x:Infinity,z:2},{x:0,z:-11}])assert.equal(walkable(scene,p),false)
})
