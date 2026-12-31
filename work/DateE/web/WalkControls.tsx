import {useEffect,useRef,useState} from 'react'
import {Keyboard,X} from 'lucide-react'
import {controls} from './controls'
import {commands,defaultKeys,readBindings,rebind,zoomLevel,type Command} from './desktopWalk'
import {isDesktopApp} from './desktop'
import './walk-controls.css'

const names={up:'Forward',down:'Back',left:'Left',right:'Right',sit:'Sit',stand:'Stand',interact:'Interact',closer:'Zoom in',farther:'Zoom out'}
const pref='datee.walkKeys.v1'
let bindings=readBindings(isDesktopApp()?localStorage.getItem(pref):null)
export const lens={scale:isDesktopApp()?zoomLevel(Number(localStorage.getItem('datee.walkZoom')||1)):1}
function zoom(delta:number){
  lens.scale=zoomLevel(lens.scale+delta)
  localStorage.setItem('datee.walkZoom',String(lens.scale))
}
export function editing(e:KeyboardEvent){
  return e.altKey||e.metaKey||e.ctrlKey||!!document.querySelector('dialog[open]')||
    (e.target instanceof HTMLElement&&(e.target.isContentEditable||e.target.matches('input,textarea,select')))
}
export function walkDirection(key:string,defaults:Record<string,string>){
  const k=key.toLowerCase()
  if(!isDesktopApp()||k.startsWith('arrow'))return defaults[k]
  return (['up','down','left','right'] as const).find(dir=>bindings[dir]===k)
}
export function clearMovement(){controls.keys.clear();controls.redraw()}
export function WalkControls({action,room=false}:{action:(c:Command)=>void;room?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [keys,set]=useState(bindings)
  const [capture,listen]=useState<Command>()
  const callback=useRef(action)
  callback.current=action
  function save(v:typeof keys){
    bindings=v
    set(v)
    localStorage.setItem(pref,JSON.stringify(v))
    listen(undefined)
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.repeat||e.defaultPrevented||editing(e))return
      if(e.key==='Escape'){
        e.preventDefault()
        clearMovement()
        dialog.current?.showModal()
        return
      }
      const cmd=commands.find(k=>bindings[k]===e.key.toLowerCase())
      if(!cmd)return
      if(!room&&(cmd==='closer'||cmd==='farther'))zoom(cmd==='closer'?-.12:.12)
      else if(cmd==='interact'||cmd==='sit'||cmd==='stand')callback.current(cmd)
      else return
      e.preventDefault()
    }
    const wheel=(e:WheelEvent)=>{
      if(room||e.ctrlKey||!e.deltaY||!(e.target instanceof HTMLCanvasElement)||document.querySelector('dialog[open]'))return
      e.preventDefault()
      zoom(Math.sign(e.deltaY)*.09)
    }
    window.addEventListener('keydown',key)
    window.addEventListener('wheel',wheel,{passive:false})
    const focus=(e:FocusEvent)=>{if(e.target instanceof HTMLElement&& (e.target.isContentEditable||e.target.closest('dialog,input,textarea,select')))clearMovement()}
    window.addEventListener('focusin',focus)
    return ()=>{
      window.removeEventListener('keydown',key)
      window.removeEventListener('wheel',wheel)
      window.removeEventListener('focusin',focus)
    }
  },[room])
  return <>
    <button type="button" aria-label="Controls" title="Controls" onClick={()=>{clearMovement();dialog.current?.showModal()}}><Keyboard size={19}/></button>
    <dialog className="walk-controls" ref={dialog} aria-label="Walk controls" onClose={()=>listen(undefined)}
      onKeyDown={e=>{
        if(!capture||e.key==='Escape'||e.key==='Tab')return
        e.preventDefault()
        if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^[a-z0-9=-]$/i.test(e.key))save(rebind(keys,capture,e.key.toLowerCase()))
      }}>
      <header><h2>Walk controls</h2><button aria-label="Close controls" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
      <p>Drag to look around. Scroll to zoom outdoors. Use Interact at a doorway or table.</p>
      <div>{commands.map(k=><button key={k} aria-label={'Rebind '+names[k]} aria-pressed={capture===k} onClick={()=>listen(k)}>{names[k]} <kbd>{capture===k?'…':keys[k].toUpperCase()}</kbd></button>)}</div>
      <p aria-live="polite">{capture?'Press a letter, number, − or =. An assigned key will swap places.':'Choose a key to change it. Arrow keys always move. Escape closes this panel.'}</p>
      <button onClick={()=>{save({...defaultKeys});zoom(1-lens.scale)}}>Restore defaults</button>
    </dialog>
  </>
}

