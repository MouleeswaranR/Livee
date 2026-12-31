import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial} from 'three'
import {clearPlazaDistance,followDistance,plazaTrunks} from '../web/plazaCamera.ts'
import {plaza} from '../shared/scene.ts'

test('the camera sweeps behind the player and restores distance after a turn',()=>{
  const scene=plaza()
  const tree={x:-8.8,z:4}
  const point={x:-8.55,z:1.5}
  const blocked=clearPlazaDistance(scene,[tree],point,0,5.8,3.3)
  assert.ok(blocked>1&&blocked<2)
  assert.equal(followDistance(5.8,blocked,.016,false),blocked)
  const open=clearPlazaDistance(scene,[tree],point,Math.PI,5.8,3.3)
  assert.equal(open,5.8)
  const restoring=followDistance(blocked,open,.016,false)
  assert.ok(restoring>blocked&&restoring<open)
  assert.equal(followDistance(blocked,open,.016,true),open)
  assert.equal(clearPlazaDistance(scene,[tree],scene.spawn,0,5.8,3.3),5.8)
  assert.ok(clearPlazaDistance(scene,[],{x:0,z:-1},Math.PI,5.8,3.3)<3)
})

test('tree bases follow the actual Blender transforms and the seeded plaza offset',()=>{
  const root=new Group()
  const bark=new MeshStandardMaterial()
  bark.name='DE_bark_oak'
  for(const x of [-9,10]){
    const trunk=new Mesh(new BoxGeometry(.4,4,.4),bark)
    trunk.position.set(x,2,4)
    root.add(trunk)
  }
  root.add(new Mesh(new BoxGeometry(5,1,4)))
  assert.deepEqual(plazaTrunks(root,.5),[{x:-8.5,z:4},{x:10.5,z:4}])
})
