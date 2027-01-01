import {BufferAttribute, BufferGeometry, Euler, Matrix4, Mesh, MeshStandardMaterial, Vector3, type Object3D} from 'three'

export type Species='oak'|'sakura'|'pine'|'palm'|'autumn'|'magic'
export type Crown=[Species,number,number,number,number,number] // centre, horizontal and vertical radius
export type Canopies=Map<Species,Matrix4[]>

/**
 * Shared registry of active surgical triangle/mesh filters on any GLB root.
 * Switching graphics tiers (Low <-> Full <-> Ultra) or mounting multiple replacements
 * (plaza props, neighbors, hero trees, district canopies, Ultra Bloom) always rebuilds
 * index buffers cleanly from each mesh's original unfiltered geometry — never clobbering
 * another active filter or resurrecting removed static tree blobs.
 */
export type TriPredicate = (meshName: string, mx: number, my: number, mz: number, area: number, matName: string) => boolean
interface FilterState {
  filters: Map<string, { pred: TriPredicate; allMeshes: boolean }>
  hiddenMeshes: Map<string, Set<Mesh>>
  origGeo: Map<Mesh, BufferGeometry>
  origVis: Map<Mesh, boolean>
}
const FILTER_STATES = new WeakMap<Object3D, FilterState>()

export function getOriginalGeometry(root: Object3D, mesh: Mesh): BufferGeometry {
  return FILTER_STATES.get(root)?.origGeo.get(mesh) ?? mesh.geometry
}

function applyFilterState(root: Object3D, st: FilterState) {
  root.updateWorldMatrix(true, true)
  const entries = [...st.filters.values()]
  const forceHidden = new Set<Mesh>()
  for (const s of st.hiddenMeshes.values()) s.forEach(m => forceHidden.add(m))
  const v = new Vector3()
  const ab = new Vector3()
  const ac = new Vector3()
  const cross = new Vector3()
  root.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    const isStatic = obj.name.startsWith('Static_DE_')
    const applies = isStatic || entries.some(e => e.allMeshes)
    if (!applies) return
    if (!st.origGeo.has(obj)) st.origGeo.set(obj, obj.geometry)
    if (!st.origVis.has(obj)) st.origVis.set(obj, obj.visible)
    const orig = st.origGeo.get(obj)!
    if (forceHidden.has(obj)) {
      obj.visible = false
      return
    }
    obj.visible = st.origVis.get(obj)!
    const active = isStatic ? entries : entries.filter(e => e.allMeshes)
    if (active.length === 0) {
      if (obj.geometry !== orig) { obj.geometry.dispose(); obj.geometry = orig }
      return
    }
    const matName = obj.material instanceof MeshStandardMaterial ? obj.material.name : ''
    const pos = orig.getAttribute('position')
    if (!pos) return
    const idx = orig.getIndex()
    const count = idx ? idx.count : pos.count
    const mw = obj.matrixWorld
    const keep: number[] = []
    let dropped = 0
    for (let i = 0; i < count; i += 3) {
      const i0 = idx ? idx.getX(i) : i
      const i1 = idx ? idx.getX(i + 1) : i + 1
      const i2 = idx ? idx.getX(i + 2) : i + 2
      v.fromBufferAttribute(pos, i0).applyMatrix4(mw)
      const x0 = v.x, y0 = v.y, z0 = v.z
      v.fromBufferAttribute(pos, i1).applyMatrix4(mw)
      const x1 = v.x, y1 = v.y, z1 = v.z
      v.fromBufferAttribute(pos, i2).applyMatrix4(mw)
      const x2 = v.x, y2 = v.y, z2 = v.z
      const mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3, mz = (z0 + z1 + z2) / 3
      ab.set(x1 - x0, y1 - y0, z1 - z0)
      ac.set(x2 - x0, y2 - y0, z2 - z0)
      const area = cross.crossVectors(ab, ac).length() * 0.5
      let hide = false
      for (const e of active) { if (e.pred(obj.name, mx, my, mz, area, matName)) { hide = true; break } }
      if (hide) { dropped++; continue }
      keep.push(i0, i1, i2)
    }
    if (dropped === 0) {
      if (obj.geometry !== orig) { obj.geometry.dispose(); obj.geometry = orig }
      return
    }
    if (obj.geometry !== orig) obj.geometry.dispose()
    const cloned = orig.clone()
    cloned.setIndex(new BufferAttribute(new Uint32Array(keep), 1))
    obj.geometry = cloned
  })
}

export function registerStaticFilter(
  root: Object3D, id: string, pred: TriPredicate, hideMeshRe?: RegExp, allMeshes = false
): () => void {
  let st = FILTER_STATES.get(root)
  if (!st) {
    st = { filters: new Map(), hiddenMeshes: new Map(), origGeo: new Map(), origVis: new Map() }
    FILTER_STATES.set(root, st)
  }
  st.filters.set(id, { pred, allMeshes })
  if (hideMeshRe) {
    const hs = new Set<Mesh>()
    root.traverse(o => { if (o instanceof Mesh && (allMeshes || o.name.startsWith('Static_DE_')) && hideMeshRe.test(o.name)) hs.add(o) })
    st.hiddenMeshes.set(id, hs)
  }
  applyFilterState(root, st)
  return () => {
    st!.filters.delete(id)
    st!.hiddenMeshes.delete(id)
    applyFilterState(root, st!)
  }
}

function seeded(seed:number){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function card(groups:Canopies,species:Species,point:Vector3,yaw:number,pitch:number,roll:number,size:number){
  const m=new Matrix4().makeRotationFromEuler(new Euler(pitch,yaw,roll,'YXZ'))
  m.scale(new Vector3(size,species==='pine'?size*.76:size,size)).setPosition(point)
  if(!groups.has(species))groups.set(species,[])
  groups.get(species)!.push(m)
}

// Wrap the crowns generated by Painter. Small pots get miniature leaves,
// while full trees use the same density as the eight shelter trees.
export function plantedCrowns(crowns:Crown[]){
  const groups:Canopies=new Map()
  const p=new Vector3()
  for(const [species,x,y,z,r,h] of crowns){
    const rand=seeded(Math.round(888+x*9709+z*911+y*19))
    const count=r<.8?9:64
    for(let k=0;k<count;k++){
      const a=k*2.39996+rand()*.32
      const t=(k+rand())/count
      const dy=t*1.72-.78
      const wide=species==='pine'?1-.72*t:Math.sqrt(1-dy*dy)
      const radius=r*wide*(.9+.19*rand())
      p.set(x+Math.sin(a)*radius,y+h*dy,z+Math.cos(a)*radius)
      card(groups,species,p,a+rand()-.5,-dy*.85+rand()*.38-.19,rand()*.76-.38,
        Math.min(2.75,r*1.28)*(.82+rand()*.36))
    }
  }
  return groups
}

export function foliageKind(name:string):Species|undefined{
  if(name.startsWith('DE_sakura_'))return 'sakura'
  if(!name.startsWith('DE_foliage_'))return
  if(name.includes('pine'))return 'pine'
  if(name.includes('palm'))return 'palm'
  if(name.includes('autumn'))return 'autumn'
  if(name.includes('magic'))return 'magic'
  return 'oak'
}

export function foliageMinY(species:Species){
  if(species==='pine')return 0.5
  if(species==='sakura')return 1.6
  if(species==='oak'||species==='magic')return 2.0
  return 2.45
}

// Blender batches trees by material. Sample world-scale triangle areas inside
// the GLB root, never the bounding box of the entire merged forest.
export function modelCrowns(root:Object3D){
  const groups:Canopies=new Map()
  const rand=seeded(412)
  // The ski and floating-island exports reuse oak_c for their middle tier.
  // Mixed woodland also has true oak crowns, so leave that palette intact.
  const palette=new Set<string>()
  root.traverse(o=>{
    if(o instanceof Mesh&&o.material instanceof MeshStandardMaterial)palette.add(o.material.name)
  })
  const accent=palette.has('DE_foliage_magic')?'magic':
    palette.has('DE_foliage_pine')&&!palette.has('DE_foliage_oak_b')?'pine':undefined
  root.updateWorldMatrix(true,true)
  const inv=root.matrixWorld.clone().invert()
  const a=new Vector3(),ab=new Vector3(),ac=new Vector3(),n=new Vector3(),p=new Vector3()
  root.traverse(o=>{
    if(!(o instanceof Mesh)||!(o.material instanceof MeshStandardMaterial))return
    // Bloom replaces its window plants. Advance the original sampling sequence
    // without drawing their cards, so nearby tree crowns stay in place.
    if(!o.visible&&!/^BC_UBox_\d+_(F|Bl)/.test(o.name))return
    const species=accent&&o.material.name==='DE_foliage_oak_c'?accent:foliageKind(o.material.name)
    if(!species)return
    const world=new Matrix4().multiplyMatrices(inv,o.matrixWorld)
    const {index,attributes:{position:pos}}=getOriginalGeometry(root,o)
    const vertex=(v:Vector3,i:number)=>v.fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(world)
    const palm=species==='palm'
    const minY=foliageMinY(species)
    const density=palm?3.2:species==='pine'?2.8:species==='sakura'?1.7:1.9
    for(let i=0;i<(index?.count??pos.count);i+=3){
      vertex(a,i)
      vertex(ab,i+1).sub(a)
      vertex(ac,i+2).sub(a)
      n.crossVectors(ab,ac)
      const area=n.length()*.5
      // Ignore the same material on tiny flower-box decorations and hedges.
      if(area<.009||a.y+Math.max(0,ab.y,ac.y)<minY)continue
      n.normalize()
      const samples=Math.min(14,Math.floor(area*density+rand()))
      for(let j=0;j<samples;j++){
        const u=Math.sqrt(rand()),v=rand()
        p.copy(a).addScaledVector(ab,u*(1-v)).addScaledVector(ac,u*v)
        if(p.y<minY)continue
        p.addScaledVector(n,.13)
        const yaw=Math.atan2(n.x,n.z)+rand()-.5
        const pitch=-Math.asin(Math.max(-1,Math.min(1,n.y)))*.76+rand()*.4-.2
        const roll=rand()*.9-.45,size=(palm?1.95:1.58)+rand()*.85
        if(o.visible)card(groups,species,p,yaw,pitch,roll,size)
      }
    }
  })
  return groups
}
