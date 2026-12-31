import {useEffect,useState} from 'react'
import {useThree} from '@react-three/fiber'
import {Mesh,type Texture} from 'three'
import type {stageModel} from './BlenderPlaza'

type DistrictModel=ReturnType<typeof stageModel>

// A renderer can keep polling material programs after a route change.
// Defer disposal until compilation ends, and never reveal a stale district.
export function usePreparedDistrict(model:DistrictModel){
  const gl=useThree(s=>s.gl)
  const camera=useThree(s=>s.camera)
  const scene=useThree(s=>s.scene)
  const [ready,setReady]=useState<DistrictModel>()
  useEffect(()=>{
    let cancelled=false
    let frame=0
    let preparing:Promise<unknown>|undefined
    const textures=new Set<Texture>()
    for(const m of model.materials){
      for(const t of [m.map,m.normalMap,m.roughnessMap,m.emissiveMap]){
        const image=t?.image as {width?:number;height?:number}|undefined
        if(t&&image?.width&&image.height)textures.add(t)
      }
    }
    const queue=Array.from(textures)
    let uploaded=0
    const reveal=()=>{if(!cancelled)setReady(model)}
    function upload(){
      if(cancelled)return
      if(uploaded>=queue.length){reveal();return}
      const start=performance.now()
      // Limit the time spent submitting ready texture maps in one frame.
      try{
        do{gl.initTexture(queue[uploaded++])}
        while(uploaded<queue.length&&performance.now()-start<3)
      }catch{reveal();return}
      frame=requestAnimationFrame(upload)
    }
    frame=requestAnimationFrame(()=>{
      if(cancelled)return
      // Use the real scene's lights, environment and fog for the program keys.
      preparing=gl.compileAsync(model.root,camera,scene).then(upload,reveal)
    })
    return ()=>{
      cancelled=true
      cancelAnimationFrame(frame)
      function dispose(){
        model.root.traverse(o=>{if(o instanceof Mesh&&o.userData.projected)o.geometry.dispose()})
        model.materials.forEach(m=>m.dispose())
      }
      if(preparing)void preparing.then(dispose,dispose)
      else dispose()
    }
  },[camera,gl,scene,model])
  return ready===model
}
