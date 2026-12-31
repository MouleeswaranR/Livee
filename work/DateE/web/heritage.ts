import {RepeatWrapping,SRGBColorSpace,TextureLoader,Mesh,type MeshStandardMaterial,Vector3,Float32BufferAttribute} from 'three'
import {controls} from './controls'

const loader=new TextureLoader()
function load(id:string,slot:string){
  const texture=loader.load('/heritage/'+id+'_'+slot+'.jpg',()=>controls.redraw())
  if(slot==='Diffuse')texture.colorSpace=SRGBColorSpace
  texture.wrapS=texture.wrapT=RepeatWrapping
  texture.anisotropy=8
  return texture
}
function maps(id:string){
  return {map:load(id,'Diffuse'),normalMap:load(id,'nor_gl'),roughnessMap:load(id,'Rough')}
}
const cache=new Map<string,ReturnType<typeof maps>>()

// Project by face normal in district space. The Blender material batches may
// span multiple buildings, so fitting a single UV rectangle stretches the scan.
export function scanSurface(mesh:Mesh,mat:MeshStandardMaterial){
  const key=mat.name.toLowerCase()
  const roof=key.includes('roof_terracotta')
  const paving=key.includes('cobble_border')
  const id=roof?'roof_tiles':paving?'cobblestone_pavement':key.includes('stucco')?'painted_plaster_wall':''
  if(!id)return
  const {position,normal}=mesh.geometry.attributes
  if(!normal||!position)return
  if(!cache.has(id))cache.set(id,maps(id))
  Object.assign(mat,cache.get(id))
  mat.metalness=0
  mat.roughness=.92
  mat.normalScale.setScalar(roof?.75:paving?.58:.36)
  if(roof)mat.color.set('#da7953')
  if(paving)mat.color.set('#fff5ec')
  const tile=roof?2.8:paving?2.4:3.2
  mesh.updateWorldMatrix(true,false)
  const geometry=mesh.geometry.clone()
  const uv=new Float32BufferAttribute(new Float32Array(position.count*2),2)
  const p=new Vector3(),n=new Vector3()
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    n.fromBufferAttribute(normal,i).transformDirection(mesh.matrixWorld)
    const top=Math.abs(n.y)>.68,side=Math.abs(n.x)>Math.abs(n.z)
    const u=top?p.x:side?-p.z*Math.sign(n.x):p.x*Math.sign(n.z)
    const v=top?-p.z:p.y
    uv.setXY(i,u/tile,v/tile)
  }
  geometry.setAttribute('uv',uv)
  geometry.deleteAttribute('tangent')
  mesh.geometry=geometry
  mesh.userData.projected=true
}
