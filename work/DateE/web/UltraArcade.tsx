import {startTransition,useEffect,useMemo,useState} from 'react'
import {useFrame,useLoader,useThree} from '@react-three/fiber'
import {CanvasTexture,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,
  PlaneGeometry,SRGBColorSpace,type Object3D} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {Point} from '../shared/scene'
import {detailAt,shops,socket,swing} from './arcadeKit'
import {CityBlocks} from './Blocks'
import {useVisit} from './session'

function lettering(name:string){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=224
  const ctx=canvas.getContext('2d')!
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillStyle='#fff0ca'
  ctx.font='bold 133px Georgia,serif'
  ctx.fillText(name,512,114,996)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return new Mesh(new PlaneGeometry(2.48,.54),new MeshBasicMaterial({map,transparent:true,depthWrite:false}))
}

function assemble(source:Group){
  const root=new Group()
  const doors:Group[]=[]
  const batches=new Map<string,{mesh:Mesh;material:MeshStandardMaterial;poses:Matrix4[]}>()
  const finishes=new Map<string,MeshStandardMaterial>()
  const release:(()=>void)[]=[]
  for(const shop of shops){
    const facade=source.children.find(n=>n.userData.store===shop.id)
    if(!facade)throw Error('Missing arcade bay '+shop.id)
    const at=new Matrix4().makeTranslation(shop.x,.025,shop.z)
    function finish(mesh:Mesh){
      const original=mesh.material as MeshStandardMaterial
      const key=original.name.slice(4)
      if(key!=='paint'&&key!=='plaster'&&key!=='stripe'&&key!=='tile')return original
      const id=shop.id+key
      if(!finishes.has(id)){
        const copy=original.clone()
        copy.color.set(shop[key])
        finishes.set(id,copy)
        release.push(()=>copy.dispose())
      }
      return finishes.get(id)!
    }
    const piece=(name:string)=>facade.children.find(n=>n.userData.part===name)!
    const frame=piece('Doorway')
    const door=new Group()
    door.position.copy(socket(frame,'hinge').position).add(frame.position)
    door.position.applyMatrix4(at)
    const panel=piece('Door').clone()
    panel.position.setScalar(0)
    panel.traverse(n=>{if(n instanceof Mesh){n.material=finish(n);n.castShadow=true}})
    door.add(panel)
    door.name=shop.id+' hinge'
    root.add(door)
    doors.push(door)

    const sign=piece('Sign')
    const letters=lettering(shop.name)
    letters.position.copy(socket(sign,'lettering').position).add(sign.position).applyMatrix4(at)
    root.add(letters)
    release.push(()=>{letters.geometry.dispose();letters.material.map?.dispose();letters.material.dispose()})

    // The Blender library, collider metadata and snap guides stay out of the draw list.
    // Batch linked static primitives, but keep the moving panel on its own hinge.
    function collect(node:Object3D,parent:Matrix4){
      node.updateMatrix()
      const world=parent.clone().multiply(node.matrix)
      if(node instanceof Mesh){
        const material=finish(node)
        const key=node.geometry.uuid+material.uuid
        let batch=batches.get(key)
        if(!batch){batch={mesh:node,material,poses:[]};batches.set(key,batch)}
        batch.poses.push(world)
      }
      for(const child of node.children)if(!child.userData.socket)collect(child,world)
    }
    for(const part of facade.children)if(part.userData.part!=='Door')collect(part,at)
  }
  for(const {mesh,material,poses} of batches.values()){
    const inst=new InstancedMesh(mesh.geometry,material,poses.length)
    poses.forEach((pose,i)=>inst.setMatrixAt(i,pose))
    inst.castShadow=material.name!=='Arc_glow'
    inst.receiveShadow=true
    root.add(inst)
    release.push(()=>inst.dispose())
  }
  return {root,doors,dispose:()=>release.forEach(fn=>fn())}
}

export default function UltraArcade({position,light}:{position:Point;light:number}){
  const [tier,select]=useState(()=>detailAt(position))
  const {scene}=useLoader(GLTFLoader,'/models/arcade/'+tier+'.glb')
  const model=useMemo(()=>assemble(scene),[scene])
  const reduced=useVisit(s=>s.reduced)
  const canvas=useThree(s=>s.gl.domElement)
  useEffect(()=>{
    canvas.dataset.arcade=tier
    return ()=>{delete canvas.dataset.arcade;delete canvas.dataset.openShop;model.dispose()}
  },[canvas,tier,model])
  useFrame((_,dt)=>{
    const next=detailAt(position,tier)
    if(tier!==next)startTransition(()=>select(next))
    let name=''
    model.doors.forEach((door,i)=>{
      swing(door,position,dt,reduced)
      if(door.rotation.y>1.25)name=shops[i].id
    })
    if(canvas.dataset.openShop!==name)canvas.dataset.openShop=name
  })
  return <><CityBlocks index={0} detailed light={light} arcade/>
    <primitive object={model.root} dispose={null}/></>
}
