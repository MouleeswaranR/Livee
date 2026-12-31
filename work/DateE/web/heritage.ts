import {cityAsset} from './cityAssets.ts'
import {RepeatWrapping,SRGBColorSpace,TextureLoader,Mesh,type MeshStandardMaterial,Float32BufferAttribute} from 'three'
import {controls} from './controls'

const loader=new TextureLoader()
function load(id:string,slot:string){
  const texture=loader.load(cityAsset('/heritage/'+id+'_'+slot+'.jpg'),()=>controls.redraw())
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
  const posArr=position.array,normArr=normal.array,e=mesh.matrixWorld.elements
  const e0=e[0],e1=e[1],e2=e[2],e4=e[4],e5=e[5],e6=e[6],e8=e[8],e9=e[9],e10=e[10],e12=e[12],e13=e[13],e14=e[14]
  const uvArr=uv.array as Float32Array
  for(let i=0;i<position.count;i++){
    const o=i*3
    const vx=posArr[o],vy=posArr[o+1],vz=posArr[o+2]
    const px=e0*vx+e4*vy+e8*vz+e12,py=e1*vx+e5*vy+e9*vz+e13,pz=e2*vx+e6*vy+e10*vz+e14
    const nx0=normArr[o],ny0=normArr[o+1],nz0=normArr[o+2]
    const nx=e0*nx0+e4*ny0+e8*nz0,ny=e1*nx0+e5*ny0+e9*nz0,nz=e2*nx0+e6*ny0+e10*nz0
    const top=Math.abs(ny)>.68*(Math.hypot(nx,ny,nz)||1),side=Math.abs(nx)>Math.abs(nz)
    const u=top?px:side?-pz*(nx>=0?1:-1):px*(nz>=0?1:-1)
    const v=top?-pz:py
    uvArr[i*2]=u/tile;uvArr[i*2+1]=v/tile
  }
  geometry.setAttribute('uv',uv)
  geometry.deleteAttribute('tangent')
  mesh.geometry=geometry
  mesh.userData.projected=true
}
