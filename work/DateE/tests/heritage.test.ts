import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('Full graphics ships complete local café geometry, scans and lighting',()=>{
  const file=(name:string)=>readFileSync('web/public/heritage/'+name)
  const table=JSON.parse(file('patio.gltf').toString())
  assert.equal(file(table.buffers[0].uri).length,table.buffers[0].byteLength)
  assert.equal(table.images.length,6)
  let triangles=0
  for(const mesh of table.meshes)for(const primitive of mesh.primitives){
    triangles+=table.accessors[primitive.indices].count/3
  }
  assert.equal(triangles,9828)
  for(const image of table.images){
    assert.match(image.uri,/^textures\/[a-z0-9_]+\.jpg$/)
    assert.equal(file(image.uri).readUInt16BE(0),0xffd8)
  }
  for(const surface of ['painted_plaster_wall','roof_tiles','cobblestone_pavement']){
    for(const map of ['Diffuse','nor_gl','Rough']){
      assert.equal(file(surface+'_'+map+'.jpg').readUInt16BE(0),0xffd8)
    }
  }
  assert.match(file('evening.hdr').subarray(0,128).toString(),/^#\?(RADIANCE|RGBE)/)
})
