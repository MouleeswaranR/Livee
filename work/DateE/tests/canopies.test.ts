import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial} from 'three'
import {foliageKind,foliageMinY,modelCrowns,plantedCrowns,registerStaticFilter,type Crown} from '../web/canopies.ts'

test('leaf clusters are stable and proportional to each planted crown',()=>{
  const trees:Crown[]=[['sakura',6,4,11,2.5,2],['oak',-8,4,0,2,2],['oak',0,1,1,.42,.4]]
  const groups=plantedCrowns(trees)
  assert.deepEqual(groups,plantedCrowns(trees))
  assert.equal(groups.get('sakura')?.length,64)
  assert.equal(groups.get('oak')?.length,64+9)
  for(const m of groups.get('sakura')!){
    const [x,y,z]=m.elements.slice(12)
    assert.ok(Math.hypot(x-6,z-11)<3&&y>2&&y<6)
  }
})

test('Blender foliage follows local triangles and ignores signs, hidden branches and ground details',()=>{
  const root=new Group()
  root.position.set(112,0,-112)
  const tree=new Group()
  tree.position.set(8,0,-4)
  root.add(tree)
  for(const [i,name] of ['DE_foliage_palm','DE_foliage_pine','DE_foliage_autumn_gold','DE_foliage_magic','DE_sakura_mid','DE_foliage_oak_b','DE_sign_palm','DE_bark_sakura'].entries()){
    const mesh=new Mesh(new BoxGeometry(3,3,3),new MeshStandardMaterial({name}))
    mesh.position.set(i*10,6,0)
    tree.add(mesh)
  }
  const hidden=tree.children[0].clone()
  hidden.visible=false
  hidden.position.x=200
  const shrub=tree.children[0].clone()
  shrub.position.set(-20,0,0)
  tree.add(shrub,hidden)
  const model=modelCrowns(root)
  assert.deepEqual([...model.keys()],['palm','pine','autumn','magic','sakura','oak'])
  for(const [i,items] of [...model.values()].entries()){
    assert.ok(items.length>4)
    for(const m of items){
      const [x,y,z]=m.elements.slice(12)
      assert.ok(Math.abs(x-8-i*10)<2&&Math.abs(z+4)<2&&Math.abs(y-6)<2)
    }
  }
  root.position.set(-224,0,0)
  assert.deepEqual(modelCrowns(root),model)
})

test('replacing Bloom window plants leaves adjacent trees unchanged',()=>{
  const root=new Group()
  const planter=new Mesh(new BoxGeometry(1,1,1),new MeshStandardMaterial({name:'DE_foliage_oak_b'}))
  planter.name='BC_UBox_2_F0'
  planter.position.y=5
  const tree=planter.clone()
  tree.name='Tree'
  tree.position.x=12
  root.add(planter,tree)
  const before=modelCrowns(root).get('oak')!
  const adjacent=before.filter(m=>m.elements[12]>6)
  assert.ok(adjacent.length>0&&adjacent.length<before.length)
  planter.visible=false
  assert.deepEqual(modelCrowns(root).get('oak'),adjacent)
})

test('secondary foliage in conifers and magic trees keeps its species',()=>{
  for(const species of ['pine','magic']){
    const root=new Group()
    for(const name of [species,'oak_c']){
      const part=new Mesh(new BoxGeometry(3,3,3),new MeshStandardMaterial({name:'DE_foliage_'+name}))
      part.position.y=5
      root.add(part)
    }
    assert.deepEqual([...modelCrowns(root).keys()],[species])
  }
})

test('shared static filter composes tree removal with plaza/neighbor filters without restoring static blobs',()=>{
  const root=new Group()
  const oak=new Mesh(new BoxGeometry(3,3,3),new MeshStandardMaterial({name:'DE_foliage_oak_a'}))
  oak.name='Static_DE_foliage_oak_a'
  oak.position.set(-10,4,-8)
  const bark=new Mesh(new BoxGeometry(0.5,4,0.5),new MeshStandardMaterial({name:'DE_bark_oak'}))
  bark.name='Static_DE_bark_oak'
  const bench=new Mesh(new BoxGeometry(2,1,1),new MeshStandardMaterial({name:'DE_wood_oak'}))
  bench.name='Static_DE_wood_oak'
  bench.position.set(7.6,0.5,2.9)
  root.add(oak,bark,bench)

  const unTree=registerStaticFilter(root,'heroLeaves',(n,_x,y)=>n==='Static_DE_foliage_oak_a'&&y>1.25,/^Static_DE_bark_/)
  const unProp=registerStaticFilter(root,'plazaProps',(n,x)=>n==='Static_DE_wood_oak'&&x>5)
  assert.equal(bark.visible,false)
  assert.equal(oak.geometry.index?.count,0)
  assert.equal(bench.geometry.index?.count,0)

  // Unmounting prop filter must NOT resurrect the removed static oak crown or bark!
  unProp()
  assert.equal(bark.visible,false)
  assert.equal(oak.geometry.index?.count,0)
  assert.equal(bench.geometry.index?.count,36)

  // CanopyLayer filter covers lower pine skirts and sakura/magic crowns via foliageMinY.
  assert.equal(foliageMinY('pine'),0.5)
  assert.equal(foliageMinY('sakura'),1.6)
  assert.equal(foliageMinY('oak'),2.0)
  assert.equal(foliageMinY('palm'),2.45)
  assert.equal(foliageKind('DE_sakura_light'),'sakura')

  unTree()
  assert.equal(bark.visible,true)
  assert.equal(oak.geometry.index?.count,36)
})
