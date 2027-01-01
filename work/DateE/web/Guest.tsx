import {lazy,Suspense,useState,type ReactNode} from 'react'
import {ArrowRight,Compass,Heart,House,MapPin,PartyPopper,Sparkles,Sunset,UserRound,Download,Leaf,Copy,ArrowLeft,Eye,Map as MapIcon} from 'lucide-react'
import {avatarOptions,roomOptions,buildings,dateOptions,clean,encodeDate,decodeDate,unitAddress,type DatePlan,type Choices,type Options} from '../shared/city'
import {readAvatar,readRoom,lowData,webGL} from './draft'
import {Portrait,downloadPortrait} from './Portrait'
import {Join,Letter,Seal} from './Garden'
import {memberKey} from './session'
import {Resident,Recovery,QuickExit} from './Resident'
import {Cafe} from './Cafe'
import {markMilestone,usePwa} from './pwa'
import {OrganicLandingMap} from './OrganicLandingMap'
const Apartment=lazy(()=>import('./Apartment'))
const CityMapStage=lazy(()=>import('./CityMapStage'))

function Shell({children,home=false}:{children:ReactNode;home?:boolean}){
  const light=lowData()
  const signedIn=!!localStorage.getItem(memberKey)
  return <div className={'guest '+(home?'welcome ':'')+(light?'lite':'')}>
    <div className="topbar">
      <a className="wordmark" href="#" aria-label="DateE home"><span><Heart fill="currentColor" size={22}/></span>DateE</a>
      <div className="paths">
        {signedIn?<>
          <a href="#avatar">Character</a><a href="#apartment">Apartment</a><a href="#date">Dream date</a><a href="#city">City</a>
        </>:<>
          <a href="#plaza">Sunbeam Plaza</a><a href="#walk/d01_central">Walk city</a><a href="#city3d">3D Explorer</a>
        </>}
      </div>
      <div className="utility">
        <button className="light-switch" onClick={()=>{localStorage.setItem('datee.text',light?'no':'yes');location.reload()}}><Leaf size={16}/>{light?'Full view':'Low data'}</button>
        <a className="join" href="#join">{signedIn?'My account':'Sign in'} <ArrowRight size={17}/></a>
      </div>
    </div>
    {home?children:<div className="page"><a className="back" href="#"><ArrowLeft size={16}/>City home</a>{children}</div>}
    {signedIn&&!home&&<QuickExit/>}
  </div>
}
function GuestGate(){
  return <Shell><section className="panel auth-gate">
    <div className="kicker"><Heart size={16}/>Members only</div>
    <h1>Sign in to unlock this</h1>
    <p>Guests can freely wander Sunbeam City and explore every district. Sign in or create an account to customize characters, apartments, dates, and homes.</p>
    <div className="buttons">
      <a className="cta" href="#join">Sign in / Create account <ArrowRight/></a>
      <a className="cta secondary" href="#walk/d01_central"><Compass/>Wander the city</a>
    </div>
  </section></Shell>
}
function Welcome(){
  const [canMap]=useState(()=>!lowData()&&webGL())
  const [mapView,setMapView]=useState<'top'|'aerial'|'2d'>(()=>canMap?'top':'2d')
  const signedIn=!!localStorage.getItem(memberKey)
  const nextView=mapView==='top'?'aerial':mapView==='aerial'?'2d':'top'
  const nextLabel=nextView==='aerial'?'3D angle view':nextView==='2d'?'2D organic map':'Top-down 3D view'
  return <Shell home>
    {mapView==='2d'||!canMap
      ?<OrganicLandingMap interactive/>
      :<Suspense fallback={<OrganicLandingMap interactive/>}><CityMapStage view={mapView} showPins/></Suspense>}
    <div className="citymap-scrim" aria-hidden="true"/>
    <div className="intro">
      <div className="kicker"><Sunset size={22}/> Sunbeam City · One connected map</div>
      <h1>Meet me<br/>at <em>sunset.</em></h1>
      <p>{signedIn?'Explore all twelve irregular districts across Sunbeam River, peninsula, and island — walk every street and plan a date for two.':'Wander all twelve organic districts across Sunbeam River, peninsula, and island as a guest, or sign in to unlock homes, profiles, and dates.'}</p>
      <div className="buttons">
        <a className="cta" href="#plaza"><Compass/>Explore the city</a>
        {signedIn?<a className="cta ghost" href="#avatar"><UserRound/>Create character</a>:<a className="cta ghost" href="#join"><UserRound/>Sign in</a>}
      </div>
    </div>
    <div className="shortcuts">
      {canMap&&<button type="button" className="map-toggle" onClick={()=>setMapView(nextView)}>
        <span>{mapView==='top'?<Eye/>:<MapIcon/>}</span>
        <div><small>Landing map</small>{nextLabel}</div>
      </button>}
      <a href="#walk/d01_central"><span><MapIcon/></span><div><small>Connected city</small>Walk all districts</div><ArrowRight/></a>
      {signedIn?<>
        <a href="#apartment"><span><House/></span><div><small>Make yourself at home</small>Design an apartment</div><ArrowRight/></a>
        <a href="#date"><span><Heart/></span><div><small>Invite someone special</small>Plan a dream date</div><ArrowRight/></a>
      </>:<a href="#join"><span><Heart/></span><div><small>Unlock everything</small>Sign in or sign up</div><ArrowRight/></a>}
    </div>
  </Shell>
}
function Fields<T extends Options>({options,value,change}:{options:T;value:Choices<T>;change:(v:Choices<T>)=>void}){
  return <div className="fields">{Object.entries(options).map(([key,choices])=>
    <label key={key}>{key}
      <select value={value[key]} onChange={e=>change({...value,[key]:Number(e.target.value)})}>
        {choices.map((name,i)=><option value={i} key={name}>{name}</option>)}
      </select>
    </label>)}</div>
}
function Character(){
  const [a,set]=useState(readAvatar)
  const [card,opt]=useState(false),[trait,choose]=useState('Curious explorer')
  return <Shell><div className="spread">
    <div className="portrait"><Portrait avatar={a} trait={card?trait:''}/></div>
    <section className="panel">
      <div className="kicker"><UserRound/>Guest studio</div><h1>Create character</h1>
      <p>Choose any combination. Your draft stays in this browser.</p>
      <Fields options={avatarOptions} value={a} change={v=>{set(v);localStorage.setItem('datee.avatar.v1',JSON.stringify(v))}}/>
      <label className="check"><input type="checkbox" checked={card} onChange={e=>opt(e.target.checked)}/> Include a personality card</label>
      {card&&<select aria-label="Personality" value={trait} onChange={e=>choose(e.target.value)}>
        {['Curious explorer','Quiet dreamer','Creative spirit','Playful optimist'].map(t=><option key={t}>{t}</option>)}</select>}
      <div className="buttons"><a href="#plaza" className="cta">Walk the city <ArrowRight/></a>
        <button className="cta secondary" onClick={()=>{markMilestone();void downloadPortrait(a,card?trait:'')}}><Download/>Export {card?'card':'avatar'}</button>
        <a className="textLink" href="#apartment">Design my apartment</a></div>
    </section>
  </div></Shell>
}
function ApartmentStudio({meadow=false}:{meadow?:boolean}){
  const [room,set]=useState(readRoom)
  const [render]=useState(webGL)
  const [walk,enter]=useState(false)
  const building=meadow?buildings.meadow:buildings.terrace
  const address=unitAddress(1,building.id)
  return <Shell><div className={'spread '+(walk?'tour':'')}>
    <div className="interior" data-unit={address}>
      {render?<Suspense fallback={<p>Furnishing your apartment…</p>}><Apartment room={room} active={walk} address={address} onExit={()=>{location.hash='#walk/d02_residential/'+building.id}}/></Suspense>:
        <div className="plain"><House/><h2>{building.name}</h2>
          <p>{Object.entries(roomOptions).map(([k,o])=>k+' — '+o[room[k as keyof typeof room]]).join(' · ')}</p>
          <p>Four connected rooms: Hall · Bedroom · Kitchen · Restroom. Walking requires the full view with WebGL 2.</p></div>}
      {walk&&<button className="cta edit" onClick={()=>enter(false)}>Back to decorating</button>}
    </div>
    {!walk&&<section className="panel">
      <div className="kicker"><House/>Sunbeam City</div><h1>{building.name}</h1>
      <p>Preview home 001 of {building.capacity}. Your design saves here without reserving a home.</p>
      <Fields options={roomOptions} value={room} change={v=>{set(v);localStorage.setItem('datee.room.v1',JSON.stringify(v));markMilestone()}}/>
      <div className="buttons">{render&&<button className="cta" onClick={e=>{e.currentTarget.closest('.guest')?.scrollTo(0,0);enter(true)}}>Walk inside <ArrowRight/></button>}
      <a className="textLink" href="#plaza">Return to the plaza</a></div>
    </section>}
  </div></Shell>
}

export function Share({path,label}:{path:string;label:string}){
  const url=location.origin+location.pathname+'#'+path
  const [status,change]=useState('')
  return <div className="sharing"><label>{label}<input value={url} readOnly onFocus={e=>e.currentTarget.select()}/></label>
    <button className="cta secondary" onClick={async()=>{
      try{await navigator.clipboard.writeText(url);change('Copied')}
      catch{change('Select the link above and copy it.')}
    }}><Copy/>Copy link</button><span role="status">{status}</span></div>
}
export function Postcard({plan}:{plan:DatePlan}){
  return <article className={'postcard venue'+plan.Venue+' time'+plan.Time+' sky'+plan.Weather}>
    <div className="kicker"><MapPin size={18}/> Sunbeam City</div>
    <div><span>{dateOptions.Time[plan.Time]} · {dateOptions.Weather[plan.Weather]}</span>
    <h2>{dateOptions.Venue[plan.Venue]}</h2>
    <p>{dateOptions.Activity[plan.Activity]} · {dateOptions.Mood[plan.Mood]}</p></div>
  </article>
}
export function DatesPanel({shared,localOnly=false}:{shared?:string;localOnly?:boolean}){
  const [plan,set]=useState<DatePlan>(()=>clean(dateOptions,{}))
  const [ready,share]=useState(false)
  const selected=shared===undefined?plan:decodeDate(shared)
  if(!selected)return <><h1>That preview is unavailable.</h1><a href="#date" className="textLink">Create a date</a></>
  const code=encodeDate(selected)
  return <div className="spread">
    <Postcard plan={selected}/>
    <section className="panel"><div className="kicker"><Sparkles/> Dream date</div>
      {shared!==undefined?<><h1>A date for two</h1><p>This is a public preview. No invitation has been accepted.</p>
        <a className="cta" href="#date">Plan your own <ArrowRight/></a></>:<>
        <h1>Plan a dream date</h1><p>Choose what appears on your postcard. Only these five choices go into the link.</p>
        <Fields options={dateOptions} value={plan} change={v=>{set(v);share(false)}}/>
        {ready?<><Share path={'preview/'+code} label="Public preview link"/><a className="textLink" href={'#preview/'+code}>Open preview</a></>:
          <button className="cta" onClick={()=>{markMilestone();share(true)}}>Create preview <ArrowRight/></button>}
        {localOnly?<p>Reconnect to send private invitations.</p>:plan.Venue===1?<Seal key={code} code={code}/>:<button className="textLink" onClick={()=>{set({...plan,Venue:1});share(false)}}>Make a private Secret Garden invitation</button>}
      </>}
    </section>
  </div>
}
function Dates({shared}:{shared?:string}){
  return <Shell><DatesPanel shared={shared}/></Shell>
}
const residentPages = new Set([
  'account','people','matches','safety','moderation','settings','pilot',
  'date','city','home','showrooms','relationships','shared-home','dream-home',
  'pets','mailbox','family','memories','world','economy','pilot-ops'
])
export function Guest({page}:{page:string}){
  const signedIn=!!localStorage.getItem(memberKey)
  const offlinePlanner=usePwa(s=>page==='date'&&!s.online)
  if(page==='join'||page==='login')return signedIn?<Shell><Resident page="account"/></Shell>:<Join firstVisit={page==='login'}/>
  if(page==='recover')return <Shell><Recovery/></Shell>
  if(page.startsWith('preview/'))return <Dates shared={page.slice(8)}/>
  if(page.startsWith('garden/'))return <Shell><Letter id={page.slice(7)}/></Shell>
  if(!signedIn&&page)return <GuestGate/>
  if(offlinePlanner)return <Shell><DatesPanel localOnly/></Shell>
  if(page==='avatar')return <Character/>
  if(page==='apartment'||page==='apartment/meadow')return <ApartmentStudio meadow={page==='apartment/meadow'}/>
  if(residentPages.has(page)||page.startsWith('person/')||page.startsWith('showroom/'))return <Shell><Resident page={page}/></Shell>
  if(page.startsWith('cafe/'))return <Shell><Cafe id={page.slice(5)}/></Shell>
  if(page)return <Shell><PartyPopper/><h1>Find your way back</h1><a className="textLink" href="#">Visit Sunbeam City</a></Shell>
  return <Welcome/>
}
