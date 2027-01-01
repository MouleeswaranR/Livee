import { useState, useRef, useEffect, lazy, Suspense, type PointerEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { Bookmark, ChevronUp, CircleHelp, Compass, Heart, MapPin, Mouse, RotateCcw, Settings2, Sun, X } from 'lucide-react'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/nunito-sans'
import './style.css'
import { cancelConnect,connect,guestGateKey,hasRememberToken,memberKey,useVisit,save } from './session'
import { controls } from './controls'
import { Guest } from './Guest'
import { QuickExit } from './Resident'
import { webGL } from './draft'
import { initPwa } from './pwa'
import { PwaBanner } from './PwaBanner'
import './guest.css'
import './streets.css'
const CityWalk=lazy(()=>import('./CityWalk'))
const World=lazy(()=>import('./World'))
const CityExplorer=lazy(()=>import('./CityExplorer'))
const PremiumPlace=lazy(()=>import('./UltraPremiumPlace'))

export function Pad({onRearTurn}:{onRearTurn?:(deltaRad:number)=>void}){
  const press=(dir:string,delta?:number)=>(e:PointerEvent<HTMLButtonElement>)=>{
    e.currentTarget.setPointerCapture(e.pointerId)
    if(delta!==undefined&&onRearTurn)onRearTurn(delta)
    controls.keys.add(dir);controls.redraw()
  }
  const release=(dir:string)=>()=>{controls.keys.delete(dir)}
  if(onRearTurn){
    return <div className="pad">
      <button aria-label="Move forward left" style={{transform:'rotate(-45deg)'}} onPointerDown={press('up')} onLostPointerCapture={release('up')} onPointerCancel={release('up')} onPointerUp={release('up')}><ChevronUp/></button>
      <button aria-label="Move up" onPointerDown={press('up')} onLostPointerCapture={release('up')} onPointerCancel={release('up')} onPointerUp={release('up')}><ChevronUp/></button>
      <button aria-label="Move forward right" style={{transform:'rotate(45deg)'}} onPointerDown={press('up')} onLostPointerCapture={release('up')} onPointerCancel={release('up')} onPointerUp={release('up')}><ChevronUp/></button>
      <button aria-label="Move left" className="left" onPointerDown={press('left')} onLostPointerCapture={release('left')} onPointerCancel={release('left')} onPointerUp={release('left')}><ChevronUp/></button>
      <span aria-hidden="true"/>
      <button aria-label="Move right" className="right" onPointerDown={press('right')} onLostPointerCapture={release('right')} onPointerCancel={release('right')} onPointerUp={release('right')}><ChevronUp/></button>
      <button aria-label="Turn back left" style={{transform:'rotate(-135deg)'}} onPointerDown={press('down',Math.PI*0.75)} onLostPointerCapture={release('down')} onPointerCancel={release('down')} onPointerUp={release('down')}><ChevronUp/></button>
      <button aria-label="Move down" className="down" onPointerDown={press('down',Math.PI)} onLostPointerCapture={release('down')} onPointerCancel={release('down')} onPointerUp={release('down')}><ChevronUp/></button>
      <button aria-label="Turn back right" style={{transform:'rotate(135deg)'}} onPointerDown={press('down',-Math.PI*0.75)} onLostPointerCapture={release('down')} onPointerCancel={release('down')} onPointerUp={release('down')}><ChevronUp/></button>
    </div>
  }
  return <div className="pad">{['up','left','right','down'].map(dir=>
    <button key={dir} aria-label={'Move '+dir} className={dir}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);controls.keys.add(dir);controls.redraw()}}
      onLostPointerCapture={()=>controls.keys.delete(dir)}
      onPointerCancel={()=>controls.keys.delete(dir)}
      onPointerUp={()=>controls.keys.delete(dir)}><ChevronUp/></button>)}</div>
}
function Plaza(){
  const [canRender]=useState(webGL)
  const {status,scene,position,reduced,notice,busy,saved,wakeAttempt,maxWakeAttempts}=useVisit()
  const [panel,setPanel]=useState('')
  const modal=useRef<HTMLDialogElement>(null)
  function show(name:string){
    controls.keys.clear()
    controls.paused=true
    setPanel(name)
    modal.current?.showModal()
  }
  function reset(){
    const {x,z}=scene.spawn
    useVisit.setState({position:{x,z}})
    controls.yaw=0
    modal.current?.close()
  }
  useEffect(()=>{void connect();return ()=>{controls.paused=false}},[])
  const inside=position.z< -3.83&&Math.abs(position.x-scene.entrance.x)<5
  return <main data-scene={scene.id} data-x={position.x} data-z={position.z} data-saved={saved} data-motion={reduced?'reduced':'full'}>
    {canRender?<Suspense fallback={<output>Opening the plaza…</output>}><World/></Suspense>:<div className="fallback"><h2>Sunbeam Plaza</h2><p>Bloom Café has two window seats. A fountain sits to the left of its striped awning.</p><p>Enable WebGL 2 to walk around the plaza.</p></div>}
    <header className="flex items-center justify-between">
      <a href="#" aria-label="Back to DateE" className="brand flex items-center"><span><Heart size={23} fill="currentColor"/></span>DateE</a>
      <nav className="flex items-center gap-2.5">
        {status==='Offline'? <button className="status offline" onClick={connect}>Reconnect</button>:
          status==='Waking'? <><span role="status" className="status"><i/>Waking server ({wakeAttempt}/{maxWakeAttempts})…</span><button className="status offline" onClick={cancelConnect}>Cancel</button></>:
          <span role="status" className="status"><i/>{status}</span>}
        <button aria-label="How to play" title="How to play" onClick={()=>show('How to play')}><CircleHelp/></button>
        <button aria-label="Settings" title="Settings" onClick={()=>show('Settings')}><Settings2/></button>
      </nav>
    </header>
    <div className="shade"/>
    {localStorage.getItem(memberKey)&&<QuickExit/>}
    <div className="studio-link">{localStorage.getItem(memberKey)&&<a href="#apartment">Sunset Terrace ↗</a>}<a href="#walk/d01_central">Walk city ↗</a></div>
    <section className="location">
      <div className="flex items-center gap-2"><Sun size={17}/> Golden hour</div>
      <h1 className="flex items-center gap-2"><MapPin/>{inside?'Bloom Café':'Sunbeam Plaza'}</h1>
    </section>
    {canRender&&<>
      <div className="hints flex items-center">
        <div className="flex gap-1">{['W','A','S','D'].map(k=><kbd key={k}>{k}</kbd>)}</div> Move
        <span/><Mouse size={20}/> Drag to look
      </div>
      <Pad/>
      <div className="actions flex items-center gap-3">
        <button title="Reset camera" aria-label="Reset camera" onClick={()=>{controls.yaw=0;controls.redraw()}}><Compass/></button>
        <button className="save" disabled={busy||status!=='Connected'} onClick={save}><Bookmark size={19}/>{busy?'Saving…':'Save spot'}</button>
      </div>
    </>}
    <output aria-live="polite">{notice}</output>
    <dialog ref={modal} aria-label={panel} onClose={()=>{controls.paused=false;setPanel('')}}>
      <div className="flex items-center justify-between"><h2>{panel}</h2>
        <button aria-label="Close" onClick={()=>modal.current?.close()}><X/></button></div>
      {panel==='Settings'?<>
        <label className="flex items-center justify-between">Reduce motion
          <input type="checkbox" checked={reduced} onChange={e=>{
            localStorage.motion=e.target.checked?'reduce':'full'
            useVisit.setState({reduced:e.target.checked})
          }}/></label>
        <button className="reset" onClick={reset}><RotateCcw size={18}/>Return to plaza entrance</button>
      </>:<>
        <p>Walk with WASD, arrow keys or the touch pad. Drag the scene to look around. The compass resets your view.</p>
        <p>Walk through the opening below the Bloom Café sign to see its two window seats.</p>
        <p>Save your spot to return on this browser. Reconnecting restores your last save.</p>
      </>}
    </dialog>
  </main>
}
function App(){
  const [page,setPage]=useState(location.hash.slice(1))
  const [guestOk,setGuestOk]=useState(()=>!!localStorage.getItem(guestGateKey))
  useEffect(()=>{
    initPwa()
    function navigate(){ setPage(location.hash.slice(1)) }
    function allowGuest(){ setGuestOk(true) }
    window.addEventListener('hashchange',navigate)
    window.addEventListener('datee:guest',allowGuest)
    return ()=>{window.removeEventListener('hashchange',navigate);window.removeEventListener('datee:guest',allowGuest)}
  },[])
  const needsLogin=!page&&!localStorage.getItem(memberKey)&&!hasRememberToken()&&!guestOk
  return <>{page==='plaza'?<Plaza/>:page.startsWith('place/')?<Suspense fallback={<output>Opening destination…</output>}><PremiumPlace key={page} placeId={page.slice(6)}/></Suspense>:page.startsWith('walk/')?<Suspense fallback={<output>Opening Sunbeam City…</output>}><CityWalk key={page} route={page}/></Suspense>:page==='city3d'?<Suspense fallback={<output>Opening 3D city explorer…</output>}><CityExplorer/></Suspense>:needsLogin?<Guest key="login" page="login"/>:<Guest key={page} page={page}/>}<PwaBanner/></>
}
createRoot(document.getElementById('root')!).render(<App/>)
