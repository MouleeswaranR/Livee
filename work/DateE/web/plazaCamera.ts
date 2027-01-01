import {Box3,Mesh,Vector3,type Object3D} from 'three'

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

export function followDistance(previous:number,clear:number,dt:number,reduced:boolean){
  if(!previous||clear<=previous||reduced||clear-previous<.01)return clear
  return clear-(clear-previous)*Math.exp(-7*dt)
}
