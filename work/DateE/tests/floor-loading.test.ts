import test from 'node:test'
import assert from 'node:assert/strict'
import {Texture, TextureLoader, SRGBColorSpace, NoColorSpace} from 'three'
import {getFloorMaps} from '../web/floors.ts'

test('repeated floor maps wait for pixels and retain colour space and scale', t=>{
  const finish:Array<()=>void>=[]
  t.mock.method(TextureLoader.prototype,'load',(_url:string,loaded:(texture:Texture)=>void)=>{
    const texture=new Texture()
    finish.push(()=>{
      texture.image={width:16,height:16}
      texture.needsUpdate=true
      loaded(texture)
    })
    return texture
  })
  const first=getFloorMaps('stone_tiles_02',8,6)
  const second=getFloorMaps('stone_tiles_02',4,4)
  assert.equal(finish.length,3)
  for(const map of Object.values(first))assert.equal(map.version,0)
  for(const complete of finish)complete()
  for(const map of Object.values(first)){
    assert.ok(map.version>0)
    assert.ok(map.image)
    assert.deepEqual(map.repeat.toArray(),[4,3])
  }
  assert.equal(first.map.source,second.map.source)
  assert.deepEqual(second.map.repeat.toArray(),[2,2])
  assert.equal(first.map.colorSpace,SRGBColorSpace)
  assert.equal(first.normalMap.colorSpace,NoColorSpace)
  assert.equal(first.roughnessMap.colorSpace,NoColorSpace)
  const warm=getFloorMaps('stone_tiles_02',2,2)
  assert.equal(warm.map.source,first.map.source)
  assert.ok(warm.map.version>0)
})
