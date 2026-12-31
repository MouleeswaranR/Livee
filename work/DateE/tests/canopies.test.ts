import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial} from 'three'
import {modelCrowns,plantedCrowns,type Crown} from '../web/canopies.ts'

test('leaf clusters are stable and proportional to each planted crown',()=>{
  const trees:Crown[]=[['sakura',6,4,11,2.5,2],['oak',-8,4,0,2,2],['oak',0,1,1,.42,.4]]
  const groups=plantedCrowns(trees)
  assert.deepEqual(groups,plantedCrowns(trees))
  assert.equal(groups.get('sakura')?.length,42)
  assert.equal(groups.get('oak')?.length,42+9)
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
