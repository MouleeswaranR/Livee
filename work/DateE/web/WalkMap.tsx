import {useEffect,useMemo,useRef,useState} from 'react'
import {Map as MapIcon,X,Footprints} from 'lucide-react'
import {districts,type Block} from '../shared/streets'
import {venues,type Venue} from '../shared/promenade'
import {hubs,hubVenue,hubAt,publicRoute,guidedWalk,type Hub} from '../shared/corridors'
import {benches,docks,patio} from '../shared/fixtures'
import type {Point} from '../shared/scene'
import './walk-map.css'

export type Survey={position:Point;blocks:readonly Block[]}
export type WalkGoal=Venue & {via?:Hub[]}
export function WalkMap({survey,walk}:{survey:{current:Survey|null};walk:(v:WalkGoal)=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [here,locate]=useState<Point>()
  const [destination,pick]=useState(venues[0])
  const [guided,guide]=useState(false)
  const [open,setOpen]=useState(false)
  useEffect(()=>{
    if(!open)return
    const sync=()=>{
      const p=survey.current?.position
      if(p)locate(prev=>prev&&Math.hypot(prev.x-p.x,prev.z-p.z)<.25?prev:{...p})
    }
    sync()
    const timer=setInterval(sync,350)
    return ()=>clearInterval(timer)
  },[open,survey])
  const route=useMemo(()=>{
    if(!here||!survey.current)return
    const links=publicRoute(hubAt(here),hubs[districts.indexOf(destination.district)][0])
    const via=guided?links.slice(1,-1):[]
    const path=guidedWalk(here,destination.point,survey.current.blocks,via)
    const line=[here,...path]
    const distance=path.reduce((n,p,i)=>n+Math.hypot(line[i].x-p.x,line[i].z-p.z),0)
    return {links,via,path,line,distance}
  },[here,destination,guided,survey])
  const target=destination.point
  return <>
    <button onClick={()=>{setOpen(true);dialog.current?.showModal()}}><MapIcon size={16}/> Map</button>
    <dialog className="walk-atlas" ref={dialog} onClose={()=>{setOpen(false);locate(undefined)}}>
      <div className="atlas-heading"><strong>Sunbeam City</strong><button aria-label="Close map" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
      {open&&<>
        <svg viewBox="-172 -172 456 344" role="img" aria-label="Public walking routes and current position">
          {districts.map((d,i)=>{
            const [id,x,z,dx,dz]=d
            return <g key={id} onClick={()=>pick(hubVenue(hubs[i][0]))}>
              <rect x={x-54} y={z-54} width={108} height={108} rx={6} fill={i===4||i===8?'#b6dbd9':i===3||i===9?'#c9dcba':d===destination.district?'#fbc69e':'#f4e4c9'}/>
              <text x={x} y={z-36} textAnchor="middle" fontSize={10} fill="#412636">{hubs[i][1]}</text>
              <path fill="#358776" d={`M${x+dx} ${z+dz-3}l3 6h-6Z`}/>
              <path d={`M${x-56} ${z}h5 M${x+51} ${z}h5 M${x} ${z-56}v5 M${x} ${z+51}v5`} stroke="#84776b" strokeWidth={3}/>
            </g>
          })}
          {benches.map(([i,x,z])=><rect key={i+'/'+x+'/'+z} x={districts[i][1]+x-2} y={districts[i][2]+z} width="4" height="2" fill="#9a522e"/>)}
          {patio.map(([x,z])=><circle key={x} cx={x} cy={z} r={1.4} fill="#9a522e"/>)}
          {docks.map(({i,x,z})=><circle key={i} cx={districts[i][1]+x} cy={districts[i][2]+z} r={3} fill="#3966bb"/>)}
          {venues.map(v=><circle key={v.name} onClick={()=>pick(v)} cx={v.point.x} cy={v.point.z} r={2.6} fill="#725546" stroke="#fff8ed" strokeWidth={.7}><title>{v.name}</title></circle>)}
          <polyline points={route?.line.map(p=>p.x+','+p.z).join(' ')} stroke="#b33154" strokeWidth="2.3" fill="none" strokeLinejoin="round"/>
          <circle cx={target.x} cy={target.z} r="5" fill="#bd304d" stroke="white" strokeWidth="1.6"/>
          {here&&<circle cx={here.x} cy={here.z} r="4" fill="#006358" stroke="white" strokeWidth="1.6"/>}
        </svg>
        <small><span style={{color:'#006358'}}>● You</span> · <span style={{color:'#bd304d'}}>● Destination</span> · <span style={{color:'#3966bb'}}>● Cycle dock</span> · ▲ Spawn · ▬ Bench · ┃ Street exit</small>
        <select aria-label="Map destination" value={destination.name} onChange={e=>pick(venues.find(v=>v.name===e.target.value)!)}>
          {districts.map((d,i)=><optgroup key={d[0]} label={hubs[i][1]}>
            {venues.filter(v=>v.district===d).map(v=><option key={v.name}>{v.name}</option>)}
          </optgroup>)}
        </select>
        <label><input type="checkbox" checked={guided} onChange={e=>guide(e.target.checked)}/> Via district hubs {guided&&route?.links.join(' → ')}</label>
        <button disabled={!route?.path.length} onClick={()=>{walk({...destination,via:route?.via});dialog.current?.close()}}>
          <Footprints size={16}/>{!route?'Finding streets…':route.path.length?'Walk '+Math.round(route.distance)+' m':here&&Math.hypot(here.x-target.x,here.z-target.z)<.25?'Already here':'No clear path'}
        </button>
      </>}
    </dialog>
  </>
}
