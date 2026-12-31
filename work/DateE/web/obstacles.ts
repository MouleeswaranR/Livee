import {collisionFile} from './desktopWalk'
import {useMemo} from 'react'
import {useLoader} from '@react-three/fiber'
import {CityLoader} from './cityAssets'
import {Euler,Mesh,Quaternion} from 'three'
import type {Block} from '../shared/streets'

// Use the same sliding footprint test as the rest of DateE, including rotated buildings.
export function useCentralBlocks(){
  const {scene}=useLoader(CityLoader,collisionFile)
  return useMemo(()=>{
    const blocks:Block[]=[]
    scene.updateMatrixWorld()
    scene.traverse(o=>{
      if(!(o instanceof Mesh)||!o.name.startsWith('COL_'))return
      o.geometry.computeBoundingBox()
      const {min,max}=o.geometry.boundingBox!
      const center=o.localToWorld(min.clone().lerp(max,.5))
      const yaw=new Euler().setFromQuaternion(o.getWorldQuaternion(new Quaternion()),'YXZ').y
      blocks.push([center.x,center.z,(max.x-min.x)*o.scale.x,(max.z-min.z)*o.scale.z,yaw])
    })
    return blocks
  },[scene])
}
