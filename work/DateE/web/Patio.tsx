import {useMemo} from 'react'
import {useLoader} from '@react-three/fiber'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Mesh} from 'three'
import {patio} from '../shared/fixtures'

export function Patio(){
  const {scene}=useLoader(GLTFLoader,'/heritage/patio.gltf')
  const sets=useMemo(()=>patio.map(([x,z])=>{
    const group=scene.clone()
    group.position.set(x,.032,z)
    group.scale.setScalar(1.07)
    group.rotation.y=-.22
    group.traverse(m=>{if(m instanceof Mesh)m.castShadow=m.receiveShadow=true})
    return group
  }),[scene])
  return <>{sets.map(group=><primitive key={group.uuid} object={group}/>)}</>
}
