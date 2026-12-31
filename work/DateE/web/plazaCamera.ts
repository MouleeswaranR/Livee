import {Box3,Mesh,Vector3,type Object3D} from 'three'
import type {Point,Scene} from '../shared/scene.ts'

// A single Blender mesh can contain several trees. Split the vertices near
// ground level once, instead of raycasting the leaf cards on every frame.
export function plazaTrunks(root:Object3D,shift:number){
  const bases:Box3[]=[]
  const p=new Vector3()
  root.updateWorldMatrix(true,true)
  root.traverse(node=>{
    if(!(node instanceof Mesh)||!node.material.name?.startsWith('DE_bark_'))return
    const positions=node.geometry.attributes.position
    for(let i=0;i<positions.count;i++){
      p.fromBufferAttribute(positions,i).applyMatrix4(node.matrixWorld)
      if(p.y>.85)continue
      const base=bases.find(b=>b.distanceToPoint(p)<1.8)
      if(base)base.expandByPoint(p)
      else bases.push(new Box3().expandByPoint(p))
    }
  })
  return bases.map(b=>{
    b.getCenter(p)
    return {x:p.x+shift,z:p.z}
  })
}

// Sweep the camera boom in the ground plane. At head height allow room
// for the trunk and shoulders. Higher up, branches extend further out.
export function clearPlazaDistance(scene:Scene,trees:readonly Point[],pos:Point,yaw:number,distance:number,height:number){
  const dx=Math.sin(yaw),dz=Math.cos(yaw)
  const rise=(height-1.45)/distance
  for(let d=.1;d<=distance+.05;d+=.1){
    const x=pos.x+dx*d,z=pos.z+dz*d
    const radius=.76+Math.max(0,1.45+rise*d-2)*1.35
    for(const tree of trees){
      if((x-tree.x)**2+(z-tree.z)**2<radius*radius)return Math.max(.55,d-.1)
    }
    for(const o of scene.obstacles){
      if(!o.id.startsWith('wall.')&&!o.id.startsWith('lamp.'))continue
      if(Math.abs(x-o.x)<o.width/2+.24&&Math.abs(z-o.z)<o.depth/2+.24)return Math.max(.55,d-.1)
    }
  }
  return distance
}

export function followDistance(previous:number,clear:number,dt:number,reduced:boolean){
  if(!previous||clear<=previous||reduced||clear-previous<.01)return clear
  return clear-(clear-previous)*Math.exp(-7*dt)
}
