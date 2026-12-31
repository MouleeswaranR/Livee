import {useMemo} from 'react'
import {useLoader} from '@react-three/fiber'
import {CityLoader} from './cityAssets'
import {collisionFile} from './walkSafety'
import {Euler,Mesh,Quaternion} from 'three'
import type {Block} from '../shared/streets'

// Use the same sliding footprint test as the rest of DateE, including rotated buildings.
export function useCentralBlocks(): Block[] {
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

// Upstairs loft ignores downstairs counter/table proxies so the top landing and floor stay walkable.
export function useCentralUpperBlocks(): Block[] {
  const {scene}=useLoader(CityLoader,collisionFile)
  return useMemo(()=>{
    const blocks:Block[]=[]
    scene.updateMatrixWorld()
    scene.traverse(o=>{
      if(!(o instanceof Mesh)||!o.name.startsWith('COL_'))return
      if(/^COL_BC_(Counter|Table_|WinTable|Sofa|Nook|Console|Plant)/.test(o.name))return
      o.geometry.computeBoundingBox()
      const {min,max}=o.geometry.boundingBox!
      const center=o.localToWorld(min.clone().lerp(max,.5))
      const yaw=new Euler().setFromQuaternion(o.getWorldQuaternion(new Quaternion()),'YXZ').y
      blocks.push([center.x,center.z,(max.x-min.x)*o.scale.x,(max.z-min.z)*o.scale.z,yaw])
    })
    return blocks
  },[scene])
}
