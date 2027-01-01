import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Mesh,Vector3,type Object3D} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {attachSeat,detailAt,shops,socket,swing} from '../web/arcadeKit.ts'
import {streetMove,districts} from '../shared/streets.ts'
import {DEFAULT_PLAYER_RADIUS} from '../shared/worldCollision.ts'
import {guidedWalk} from '../shared/corridors.ts'

async function load(tier:string){
  const bytes=readFileSync('desktop-assets/models/arcade/'+tier+'.glb')
  const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  return gltf.scene
}
const part=(root:Object3D,id:string)=>root.children.find(o=>o.userData.part===id)!
const world=(obj:Object3D)=>obj.getWorldPosition(new Vector3())

test('Blender reference scale, doorway and sitter alignment survive a chair swap',async()=>{
  const root=await load('fit')
  const avatar=part(root,'Avatar')
  const size=new Box3().setFromObject(avatar).getSize(new Vector3())
  assert.ok(Math.abs(size.y-1.76)<.02)
  const frame=part(root,'Doorway')
  const hinge=world(socket(frame,'hinge'))
  assert.ok(hinge.distanceTo(world(part(root,'Door')))<1e-5)
  const sitter=part(root,'Sitter')
  const chairs=['Chair','ChairCafe'].map(name=>part(root,name))
  for(const chair of chairs){
    chair.position.set(4,0,6)
    chair.rotation.y=.5
    attachSeat(chair,sitter)
    assert.ok(world(socket(sitter,'hip')).distanceTo(new Vector3(4,.45,6))<1e-5)
    assert.ok(Math.abs(new Box3().setFromObject(sitter).min.y)<.02)
  }
})

test('all exported levels retain the same modular kit, valid normals, UVs and independently hinged doors',async()=>{
  let previous=Infinity
  for(const tier of ['close','middle','distant']){
    const scene=await load(tier)
    for(const id of 'Wall Corner Window Rail Roof Gable Ridge Gutter Downpipe Cornice Awning Door Doorway Sign Shutter Stair Ramp Kerb Curve Drain Paver Planter Lamp Bench Stall Flowers Books Buns Chair ChairCafe'.split(' ')){
      const item=part(scene,id)
      assert.ok(item?.userData.collider,id)
      assert.ok(item.userData.size_m.every((n:number)=>n>0))
    }
    let triangles=0
    const checked=new Set()
    scene.traverse(node=>{
      if(!(node instanceof Mesh))return
      const geo=node.geometry
      triangles+=geo.index.count/3
      if(checked.has(geo))return
      checked.add(geo)
      assert.match(node.material.name,/^Arc_/)
      const {normal,uv,position}=geo.attributes
      assert.equal(normal.count,position.count)
      assert.equal(uv.count,position.count)
      for(let i=0;i<position.count;i++){
        assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<.002)
        assert.ok(Number.isFinite(uv.getX(i)+uv.getY(i)))
      }
    })
    assert.ok(triangles<previous)
    previous=triangles
    const row=scene.children.filter(o=>o.userData.store)
    assert.equal(row.length,3)
    assert.equal(new Set(row.map(o=>o.children.map(m=>m.userData.part).join(','))).size,3)
    for(const shop of shops){
      const facade=row.find(n=>n.userData.store===shop.id)!
      assert.deepEqual(facade.userData.size_m.map((v:number)=>Math.round(v*10)),[98,36*shop.levels,86])
      facade.position.set(shop.x,.025,shop.z)
      const door=part(facade,'Door'),frame=part(facade,'Doorway')
      const pivot=world(socket(frame,'hinge')),handle=socket(door,'handle'),before=world(handle)
      assert.ok(pivot.distanceTo(world(door))<.0001)
      const near=world(door)
      assert.equal(swing(door,near,.2,true),true)
      assert.ok(before.distanceTo(world(handle))>1)
      assert.ok(pivot.distanceTo(world(door))<.0001)
      assert.ok(pivot.equals(world(socket(frame,'hinge'))))
      assert.equal(swing(door,{x:0,z:0},.1,true),false)
      assert.ok(world(handle).distanceTo(before)<1e-6)
    }
  }
})

test('three Ultra destinations use the original solid lots and stable distance bands',()=>{
  for(const shop of shops){
    const p=shop.point
    assert.ok(guidedWalk({x:0,z:5.4},p,[]).length)
    const stopped=streetMove(districts[0],p,0,-5,[])
    const front=shop.z+8.6/2+DEFAULT_PLAYER_RADIUS
    assert.equal(stopped.x,shop.x)
    assert.ok(stopped.z>=front-1e-6&&stopped.z<front+.12,'stop at the front of '+shop.name)
    assert.equal(detailAt(p),'close')
    assert.equal(detailAt({x:p.x,z:-21},'close'),'close')
    assert.equal(detailAt({x:p.x,z:-21},'middle'),'middle')
    assert.equal(detailAt({x:p.x,z:0}),'distant')
  }
})
