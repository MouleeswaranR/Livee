import { Client } from '@heroiclabs/nakama-js'
import { create } from 'zustand'
import { plaza, type Point, type Snapshot } from '../shared/scene'
import { parseNakamaConfig, retryDelayMs } from '../shared/hosting'
import type {Account,Case,Person} from '../shared/resident'

const env = import.meta.env as Record<string, string | undefined>
const cfg = parseNakamaConfig({
  mode: env.MODE,
  host: env.VITE_NAKAMA_HOST,
  serverKey: env.VITE_NAKAMA_SERVER_KEY
})
const port = cfg.port
const maxAttempts = cfg.hosted ? 5 : 1
const client = new Client(cfg.serverKey, cfg.host, cfg.port, cfg.useSSL, cfg.hosted ? 15000 : 5000)
const initial = plaza()
type State = {
  scene: typeof initial; position: Point; status: 'Connecting' | 'Waking' | 'Connected' | 'Offline'
  saved: number | null; reduced: boolean; notice: string; busy: boolean
  wakeAttempt: number; maxWakeAttempts: number
}
export const useVisit = create<State>(() => ({
  scene: initial, position: { x: initial.spawn.x, z: initial.spawn.z }, status: 'Connecting', saved: null, busy: false, notice: '',
  wakeAttempt: 0, maxWakeAttempts: maxAttempts,
  reduced: localStorage.motion ? localStorage.motion === 'reduce' : matchMedia('(prefers-reduced-motion: reduce)').matches
}))
const update = useVisit.setState
let current: Awaited<ReturnType<typeof client.authenticateDevice>> | undefined
let lastSession: Awaited<ReturnType<typeof client.authenticateDevice>> | undefined
let socket: ReturnType<typeof client.createSocket> | undefined
let timer: number
let cancelRequested = false
let sleepTimer: number | undefined

export function notice(text: string) {
  clearTimeout(timer)
  update({ notice: text })
  timer = window.setTimeout(() => update({ notice: '' }), 3000)
}
function offline() {
  current = undefined
  socket?.disconnect(false)
  update({ status: 'Offline', busy: false, wakeAttempt: 0 })
}
export function cancelConnect() {
  cancelRequested = true
  if (sleepTimer) {
    clearTimeout(sleepTimer)
    sleepTimer = undefined
  }
  update({ status: 'Offline', busy: false, wakeAttempt: 0 })
}
let pending: Promise<void> | undefined
export async function connect() {
  cancelRequested = false
  if (!pending) pending = openSession().finally(() => { pending = undefined })
  return pending
}
const deviceKey = cfg.hosted ? 'datee-device-hosted' : 'datee-device-' + port
export const memberKey = cfg.hosted ? 'datee-pilot-hosted' : 'datee-pilot-' + port
window.addEventListener('storage', e => {
  if (e.key === deviceKey && e.oldValue && e.oldValue !== e.newValue) {
    history.replaceState(null, '', location.pathname + '#join')
    location.reload()
  }
})
function waitBackoff(ms: number) {
  return new Promise<void>(resolve => {
    sleepTimer = window.setTimeout(() => { sleepTimer = undefined; resolve() }, ms)
  })
}
async function openSession() {
  if (current) return
  const key = deviceKey
  const device = localStorage.getItem(key) || crypto.randomUUID()
  localStorage.setItem(key, device)

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (cancelRequested) { offline(); return }
    update({ status: attempt === 0 ? 'Connecting' : 'Waking', wakeAttempt: attempt + 1, maxWakeAttempts: maxAttempts })
    try {
      let session: Awaited<ReturnType<typeof client.authenticateDevice>>
      if (lastSession?.refresh_token) {
        try { session = await client.sessionRefresh(lastSession) }
        catch { session = await client.authenticateDevice(device, true) }
      } else {
        session = await client.authenticateDevice(device, true)
      }
      const snap = (await client.rpc(session, 'plaza_v1', { action: 'read' })).payload as Snapshot
      socket = client.createSocket(cfg.useSSL, false)
      socket.ondisconnect = offline
      await socket.connect(session, false)
      current = session
      lastSession = session
      const point = snap.checkpoint?.position || snap.scene.spawn
      update({ scene: snap.scene, status: 'Connected', position: { x: point.x, z: point.z }, saved: snap.checkpoint?.savedAt ?? null, wakeAttempt: 0 })
      if (snap.checkpoint) notice('Returned to your saved spot')
      return
    } catch {
      if (cancelRequested || attempt + 1 >= maxAttempts) { offline(); return }
      await waitBackoff(retryDelayMs(attempt))
    }
  }
  offline()
}
export type Result={items:Person[];code:string;ticket:string;device:string;verified:boolean}
export async function accountRpc<T=Result>(input:Record<string,unknown>,route='resident_v2'):Promise<T>{
  if(!current)await connect()
  if(!current)throw Error('The local host is offline.')
  return (await client.rpc(current,route,input)).payload as T
}
export const access=(input:Record<string,unknown>)=>accountRpc(input,'access_v2')
export const cafeRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'cafe_v3')
export const lifeRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'life_v6')
export const relRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'rel_v7')
export const home8Rpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'home8_v8')
export const familyRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'family_v9')
export const memRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'mem_v10')
export const worldRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'world_v11')
export const economyRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'economy_v12')
export const pilot14Rpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'pilot14_v14')
export const readAccount=()=>accountRpc<Account>({action:'self'})
export const caseList=(moderator:boolean)=>accountRpc<{items:Case[]}>({action:moderator?'queue':'myCases'})
export async function getLiveSocket(){
  if(!current||!socket)await connect()
  return current&&socket?{session:current,socket}:null
}
export function resetSocket(){
  offline()
}
export function switchSession(device?:string){
  lastSession=undefined
  socket?.disconnect(false)
  localStorage.removeItem('datee.avatar.v1')
  localStorage.removeItem('datee.room.v1')
  if(device){
    localStorage.setItem(deviceKey,device)
    localStorage.setItem(memberKey,'yes')
  }else{
    localStorage.removeItem(memberKey)
    localStorage.removeItem(deviceKey)
  }
  history.replaceState(null,'',location.pathname+(device?'#account':'#join'))
  location.reload()
}
export type GardenResponse={id?:string;intent?:string;recipient?:boolean;state?:string;plan?:string;message?:string;closed?:boolean}
export async function garden(input:Record<string,unknown>):Promise<GardenResponse>{
  if(!current)await connect()
  if(!current)throw Error('The local host is offline.')
  return (await client.rpc(current,'garden_v1',input)).payload as GardenResponse
}
export async function save(){
  const {scene,position,busy}=useVisit.getState()
  if(busy||!current)return
  update({busy:true})
  try{
    const snap=(await client.rpc(current,'plaza_v1',{action:'save',scene:scene.id,position})).payload as Snapshot
    update({busy:false,saved:snap.checkpoint!.savedAt})
    notice('Spot saved')
  }catch{offline();notice('Couldn’t save. Reconnect to try again.')}
}
