import {useEffect,useMemo,useRef,useState} from 'react'
import {Map as MapIcon,X,Footprints} from 'lucide-react'
import {districts,type Block} from '../shared/streets'
import {venues,type Venue} from '../shared/promenade'
import {hubs,hubVenue,hubAt,publicRoute,guidedWalk,type Hub} from '../shared/corridors'
import {benches,docks,patio} from '../shared/fixtures'
import {PREMIUM_PLACES} from '../shared/premiumPlaces'
import {
  ORGANIC_AVENUES, ORGANIC_FERRY_LINK, ORGANIC_QUARTERS, ORGANIC_TRAM_LOOP,
  organicAreaShares, SUNBEAM_RIVER_SPLINE, svgPoints
} from '../shared/organicCity'
import {memberKey,premiumPlaceRpc} from './session'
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
  const [organicView,setOrganicView]=useState(true)
  const [unlocked,setUnlocked]=useState<string[]>([])
  const shares=useMemo(organicAreaShares,[])
  useEffect(()=>{
    if(!open)return
    const sync=()=>{
      const p=survey.current?.position
      if(p)locate(prev=>prev&&Math.hypot(prev.x-p.x,prev.z-p.z)<.25?prev:{...p})
    }
    sync()
    const timer=setInterval(sync,350)
    if(localStorage.getItem(memberKey)){
      void premiumPlaceRpc<{unlockedPlaces:string[]}>({action:'catalog'})
        .then(r=>setUnlocked(r.unlockedPlaces||[])).catch(()=>{})
    }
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
      <div className="atlas-heading">
        <strong>Sunbeam City</strong>
        <span style={{display:'inline-flex',gap:6,alignItems:'center'}}>
          <button type="button" aria-pressed={organicView} style={{padding:'5px 10px',fontSize:12,minHeight:32,background:organicView?'#126054':'#f3e9da',color:organicView?'#fff':'#412636'}} onClick={()=>setOrganicView(true)}>Organic plan</button>
          <button type="button" aria-pressed={!organicView} style={{padding:'5px 10px',fontSize:12,minHeight:32,background:!organicView?'#126054':'#f3e9da',color:!organicView?'#fff':'#412636'}} onClick={()=>setOrganicView(false)}>Live grid</button>
          <button aria-label="Close map" onClick={()=>dialog.current?.close()}><X size={18}/></button>
        </span>
      </div>
      {open&&<>
        <svg viewBox={organicView?'-200 -170 500 340':'-260 -256 644 438'} role="img" aria-label={organicView?'Organic city master plan with river, radial avenues, and irregular quarters':'Public walking routes, shared destinations, and current position'} style={organicView?{background:'#c8dfe6'}:undefined}>
          {organicView&&<>
            <polyline points={svgPoints(SUNBEAM_RIVER_SPLINE)} fill="none" stroke="#8ab6c5" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round"/>
            {ORGANIC_QUARTERS.map((q,i)=>{
              const d=districts[i]
              const active=d===destination.district
              return <g key={q.id} onClick={()=>pick(hubVenue(hubs[i][0]))}>
                <polygon points={svgPoints(q.polygon)} fill={q.color} stroke={active?'#241f1c':q.stroke} strokeWidth={active?2.4:1.2} strokeLinejoin="round"/>
                {q.blocks.map((b,bi)=><polygon key={bi} points={svgPoints(b)} fill="#fffaf2" fillOpacity={0.58} stroke={q.stroke} strokeWidth={0.6}/>)}
              </g>
            })}
            {ORGANIC_AVENUES.map((av,i)=><polyline key={i} points={svgPoints(av)} fill="none" stroke="#fffaf0" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.92}/>)}
            <polyline points={svgPoints(ORGANIC_TRAM_LOOP)} fill="none" stroke="#a63d4a" strokeWidth={1.4} strokeDasharray="4 3"/>
            <polyline points={svgPoints(ORGANIC_FERRY_LINK)} fill="none" stroke="#1d5952" strokeWidth={1.2} strokeDasharray="2 3"/>
            {ORGANIC_QUARTERS.map((q,i)=><g key={q.id+'-lbl'} style={{pointerEvents:'none'}}>
              <text x={q.label[0]} y={q.label[1]-1} textAnchor="middle" fontSize={7.8} fontWeight={700} fill="#241f1c" stroke="#fffaf2" strokeWidth={2.4} paintOrder="stroke">{hubs[i][1]}</text>
              <text x={q.label[0]} y={q.label[1]+7.5} textAnchor="middle" fontSize={6.5} fill="#574e47" stroke="#fffaf2" strokeWidth={2} paintOrder="stroke">{shares.get(q.id)}%</text>
            </g>)}
          </>}
          {!organicView&&<>
          {PREMIUM_PLACES.map(pl=>{
            const ok=unlocked.includes(pl.id)
            const linkX=pl.mapPoint.x<-150?-164:pl.mapPoint.x>250?276:56
            const linkZ=pl.mapPoint.z<-150?-164:pl.mapPoint.z
            return <g key={pl.id} className="atlas-dest" role="link" tabIndex={0} aria-label={`${pl.name} (${ok?'Unlocked':'Pass required'})`}
              onClick={()=>{dialog.current?.close();location.hash='#place/'+pl.id}}
              onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dialog.current?.close();location.hash='#place/'+pl.id}}}>
              <line x1={linkX} y1={linkZ} x2={pl.mapPoint.x} y2={pl.mapPoint.z} stroke={ok?'#16795f':'#c28532'} strokeWidth={2.2} strokeDasharray="5 4"/>
              <circle cx={pl.mapPoint.x} cy={pl.mapPoint.z} r={26} fill={ok?'#e6f6f0':'#fff4dc'} stroke={ok?'#16795f':'#c28532'} strokeWidth={2.6}/>
              <text x={pl.mapPoint.x} y={pl.mapPoint.z-4} textAnchor="middle" fontSize={14} fill={ok?'#16795f':'#a96614'}>★</text>
              <text x={pl.mapPoint.x} y={pl.mapPoint.z+10} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#3c2334">{pl.shortName}</text>
              <text x={pl.mapPoint.x} y={pl.mapPoint.z+36} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={ok?'#16795f':'#8e5712'}>{ok?'Unlocked':'₹'+pl.priceInr+' pass'}</text>
            </g>
          })}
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
          </>}
        </svg>
        <small><span style={{color:'#006358'}}>● You</span> · <span style={{color:'#bd304d'}}>● Destination</span> · <span style={{color:'#3966bb'}}>● Cycle dock</span> · <span style={{color:'#c28532'}}>★ Shared Global Destination</span> · ▲ Spawn · ▬ Bench · ┃ Street exit</small>
        <div className="atlas-places">
          {PREMIUM_PLACES.map(pl=><a key={pl.id} href={'#place/'+pl.id} onClick={()=>dialog.current?.close()}>
            ★ {pl.shortName} · {unlocked.includes(pl.id)?'Open':'₹'+pl.priceInr}
          </a>)}
        </div>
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
