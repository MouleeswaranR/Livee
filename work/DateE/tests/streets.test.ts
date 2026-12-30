import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {districts,districtAt,streetMove,floorAt} from '../shared/streets.ts'
import {apartmentDoorways} from '../shared/apartment.ts'

test('walking uses the master map and all public spawns are navigable',()=>{
  const master=JSON.parse(readFileSync('web/public/world/manifests/city_master_manifest.json','utf8'))
  for(const [i,d] of districts.entries()){
    const district=master.districts[i]
    assert.equal(d[0],district.id)
    assert.equal(Math.abs(d[1]-district.center[0])+Math.abs(d[2]+district.center[1]),0)
    const spawn={x:d[1]+d[3],z:d[2]+d[4]}
    assert.equal(districtAt(spawn),d)
    assert.notDeepEqual(streetMove(d,spawn,.1,.1,[]),spawn)
  }
  const boundary={x:-55,z:3}
  const west=streetMove(districts[0],boundary,-3,0,[])
  assert.equal(districtAt(west)[0],'d02_residential')
  assert.equal(streetMove(districts[1],{x:-138,z:1},0,-20,[]).z>-5,true)
  assert.equal(streetMove(districts[0],{x:0,z:5},0,-15,[]).z>-4,true)
  assert.equal(floorAt('d01_central',2,-6),.14)
  assert.equal(streetMove(districts[0],{x:2,z:0},0,-6,[]).z,-6)
})

test('rotated collision meshes leave space beyond the narrow side of a wall',()=>{
  const block=[10,4,8,1,Math.PI/2] as const
  assert.deepEqual(streetMove(districts[0],{x:8,z:5},0,-1,[block]),{x:8,z:4})
  assert.ok(streetMove(districts[0],{x:8,z:5},4,0,[block]).x<10)
})

test('Blender apartment door anchors match the playable hall and all three wings',()=>{
  const file=readFileSync('web/public/models/interiors/starter_apartment_4room.glb')
  const {nodes}=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)))
  for(const [i,id] of ['hall.to_bed','hall.to_kit','hall.to_bath','hall.exit'].entries()){
    const node=nodes.find((n:{name:string})=>n.name===id)
    const [x,,z]=node.translation
    const door=apartmentDoorways[i]
    assert.ok(x>=door.left&&x<=door.right&&z>=door.back&&z<=door.front)
  }
})
