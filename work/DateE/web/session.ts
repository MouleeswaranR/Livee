import { Client, Session } from '@heroiclabs/nakama-js'
import { create } from 'zustand'
import { plaza, type Point, type Snapshot } from '../shared/scene'
import { parseNakamaConfig, retryDelayMs } from '../shared/hosting'
import { isRememberToken } from '../shared/auth'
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
  wakeAttempt: number; maxWakeAttempts: number; signedIn: boolean
}
export const useVisit = create<State>(() => ({
  scene: initial, position: { x: initial.spawn.x, z: initial.spawn.z }, status: 'Connecting', saved: null, busy: false, notice: '',
  wakeAttempt: 0, maxWakeAttempts: maxAttempts, signedIn: false,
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
  const previous = socket
  socket = undefined
  previous?.disconnect(false)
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
const sessionKey = cfg.hosted ? 'datee-session-hosted' : 'datee-session-' + port
const rememberKey = cfg.hosted ? 'datee-remember-hosted' : 'datee-remember-' + port
export const guestGateKey = 'datee.guest.v1'
export const memberKey = cfg.hosted ? 'datee-pilot-hosted' : 'datee-pilot-' + port
function saveRememberToken(token?: string) {
  try {
    if (token) localStorage.setItem(rememberKey, token)
  } catch { /* ignore storage quota errors */ }
}
function readRememberToken(): string | null {
  try {
    const raw = localStorage.getItem(rememberKey)
    return isRememberToken(raw) ? raw.trim() : null
  } catch { return null }
}
export function hasRememberToken() {
  return !!readRememberToken()
}
export function hasAuthHint() {
  try {
    return Boolean(localStorage.getItem(memberKey) || readRememberToken() || readStoredSession())
  } catch { return false }
}
export function markMemberSession(rememberToken?: string) {
  saveRememberToken(rememberToken)
  try {
    localStorage.setItem(memberKey, 'yes')
    localStorage.removeItem(guestGateKey)
  } catch { /* ignore storage quota errors */ }
  update({ signedIn: true })
}
function clearMemberFlag() {
  try { localStorage.removeItem(memberKey) } catch { /* ignore */ }
  update({ signedIn: false })
}
function clearRememberToken() {
  try { localStorage.removeItem(rememberKey) } catch { /* ignore */ }
}
function saveStoredSession(session: Session) {
  try {
    if (session.token && session.refresh_token) {
      localStorage.setItem(sessionKey, JSON.stringify({ token: session.token, refreshToken: session.refresh_token }))
    }
  } catch { /* ignore storage quota errors */ }
}
function readStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(sessionKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { token?: string; refreshToken?: string }
    if (!parsed.token || !parsed.refreshToken) return null
    return Session.restore(parsed.token, parsed.refreshToken)
  } catch { return null }
}
function clearStoredSession() {
  try { localStorage.removeItem(sessionKey) } catch { /* ignore */ }
}
window.addEventListener('storage', e => {
  if (e.key === deviceKey && e.oldValue && e.oldValue !== e.newValue) {
    history.replaceState(null, '', location.pathname + '#join')
    location.reload()
  }
  if (e.key === null || (e.key === memberKey && !e.newValue)) {
    update({ signedIn: false })
  }
})
function waitBackoff(ms: number) {
  return new Promise<void>(resolve => {
    sleepTimer = window.setTimeout(() => { sleepTimer = undefined; resolve() }, ms)
  })
}
async function attachSession(session: Session, persist: boolean, verifyMember = true) {
  const snap = (await client.rpc(session, 'plaza_v1', { action: 'read' })).payload as Snapshot
  let isMember = false
  if (verifyMember && (persist || !!localStorage.getItem(memberKey))) {
    try {
      const profile = (await client.rpc(session, 'garden_v1', { action: 'profile' })).payload as GardenResponse
      isMember = Boolean(profile?.id)
    } catch {
      isMember = false
    }
    if (isMember) {
      try { localStorage.setItem(memberKey, 'yes') } catch { /* ignore */ }
    } else {
      try { localStorage.removeItem(memberKey) } catch { /* ignore */ }
    }
  }
  socket?.disconnect(false)
  const nextSocket = client.createSocket(cfg.useSSL, false)
  nextSocket.ondisconnect = () => resetSocket(nextSocket)
  await nextSocket.connect(session, false)
  socket = nextSocket
  current = session
  lastSession = session
  if (persist) saveStoredSession(session)
  const point = snap.checkpoint?.position || snap.scene.spawn
  update({
    scene: snap.scene,
    status: 'Connected',
    position: { x: point.x, z: point.z },
    saved: snap.checkpoint?.savedAt ?? null,
    wakeAttempt: 0,
    signedIn: verifyMember ? isMember : useVisit.getState().signedIn
  })
  if (snap.checkpoint) notice('Returned to your saved spot')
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
      const saved = readStoredSession()
      let session: Session | undefined
      let isAccountSession = false
      if (saved) {
        try {
          session = await client.sessionRefresh(saved)
          isAccountSession = true
        } catch {
          clearStoredSession()
        }
      }
      if (!session) {
        const remember = readRememberToken()
        if (remember) {
          try {
            session = await client.authenticateCustom(remember, false)
            isAccountSession = true
            localStorage.setItem(memberKey, 'yes')
          } catch {
            clearRememberToken()
            localStorage.removeItem(memberKey)
          }
        }
      }
      if (!session) {
        if (lastSession?.refresh_token) {
          try { session = await client.sessionRefresh(lastSession) }
          catch { session = await client.authenticateDevice(device, true) }
        } else {
          session = await client.authenticateDevice(device, true)
        }
      }
      await attachSession(session, isAccountSession)
      return
    } catch {
      if (cancelRequested || attempt + 1 >= maxAttempts) { offline(); return }
      await waitBackoff(retryDelayMs(attempt))
    }
  }
  offline()
}
export async function signUpWithEmail(input: { email: string; password: string; intent: string; adult: boolean; designs?: unknown }): Promise<GardenResponse & { needsAdultConfirm?: boolean; existing?: boolean }> {
  const email = input.email.trim().toLowerCase()
  let session: Session | undefined
  try {
    session = await client.authenticateEmail(email, input.password, false)
  } catch (err) {
    const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status: unknown }).status) : 0
    if (status === 401) {
      throw Object.assign(new Error('An account with that email already exists — check your password to sign in.'), { status: 401, code: 'existing_wrong_password' })
    }
    if (status !== 404) throw err
  }
  if (session) {
    await attachSession(session, true, false)
    const profile = (await client.rpc(session, 'garden_v1', { action: 'profile' })).payload as GardenResponse
    if (profile.id) {
      try {
        const tok = (await client.rpc(session, 'garden_v1', { action: 'rememberToken' })).payload as GardenResponse
        markMemberSession(tok.rememberToken)
        return { ...profile, existing: true, rememberExpiresAt: tok.rememberExpiresAt }
      } catch {
        markMemberSession()
        return { ...profile, existing: true }
      }
    }
    if (!input.adult) {
      clearMemberFlag()
      return { needsAdultConfirm: true }
    }
    const result = (await client.rpc(session, 'garden_v1', {
      action: 'selfSignup',
      adult: input.adult,
      intent: input.intent,
      designs: input.designs
    })).payload as GardenResponse
    markMemberSession(result.rememberToken)
    return result
  }
  if (!input.adult) {
    return { needsAdultConfirm: true }
  }
  session = await client.authenticateEmail(email, input.password, true)
  await attachSession(session, true, false)
  const existing = (await client.rpc(session, 'garden_v1', { action: 'profile' })).payload as GardenResponse
  if (existing.id) {
    try {
      const tok = (await client.rpc(session, 'garden_v1', { action: 'rememberToken' })).payload as GardenResponse
      markMemberSession(tok.rememberToken)
      return { ...existing, existing: true, rememberExpiresAt: tok.rememberExpiresAt }
    } catch {
      markMemberSession()
      return { ...existing, existing: true }
    }
  }
  const result = (await client.rpc(session, 'garden_v1', {
    action: 'selfSignup',
    adult: input.adult,
    intent: input.intent,
    designs: input.designs
  })).payload as GardenResponse
  markMemberSession(result.rememberToken)
  return result
}
export async function signInWithEmail(input: { email: string; password: string }): Promise<GardenResponse> {
  const email = input.email.trim().toLowerCase()
  const session = await client.authenticateEmail(email, input.password, false)
  await attachSession(session, true, false)
  const profile = (await client.rpc(session, 'garden_v1', { action: 'profile' })).payload as GardenResponse
  if (profile.id) {
    try {
      const tok = (await client.rpc(session, 'garden_v1', { action: 'rememberToken' })).payload as GardenResponse
      markMemberSession(tok.rememberToken)
      return { ...profile, rememberExpiresAt: tok.rememberExpiresAt }
    } catch {
      markMemberSession()
      return profile
    }
  }
  clearMemberFlag()
  return profile
}
export async function signInWithGoogle(idToken: string): Promise<GardenResponse & { needsOnboarding?: boolean }> {
  const session = await client.authenticateGoogle(idToken, true)
  await attachSession(session, true, false)
  const profile = (await client.rpc(session, 'garden_v1', { action: 'profile' })).payload as GardenResponse
  if (profile.id) {
    try {
      const tok = (await client.rpc(session, 'garden_v1', { action: 'rememberToken' })).payload as GardenResponse
      markMemberSession(tok.rememberToken)
      return { ...profile, rememberExpiresAt: tok.rememberExpiresAt, needsOnboarding: false }
    } catch {
      markMemberSession()
      return { ...profile, needsOnboarding: false }
    }
  }
  clearMemberFlag()
  return { needsOnboarding: true }
}
export async function completeOAuthSignup(input: { intent: string; adult: boolean; designs?: unknown }): Promise<GardenResponse> {
  if (!current) throw Error('Sign in with Google first.')
  const result = (await client.rpc(current, 'garden_v1', {
    action: 'selfSignup',
    adult: input.adult,
    intent: input.intent,
    designs: input.designs
  })).payload as GardenResponse
  markMemberSession(result.rememberToken)
  return result
}
export type Result={items:Person[];code:string;ticket:string;device:string;verified:boolean}
export async function accountRpc<T=Result>(input:Record<string,unknown>,route='resident_v2'):Promise<T>{
  if(!current)await connect()
  if(!current)throw Error('The local host is offline.')
  return (await client.rpc(current,route,input)).payload as T
}
export const access=(input:Record<string,unknown>)=>accountRpc(input,'access_v2')
export const cafeRpc=<T=unknown>(input:Record<string,unknown>)=>accountRpc<T>(input,'cafe_v3')
export const cityRpc=async<T=unknown>(input:Record<string,unknown>):Promise<T>=>{
  if(!useVisit.getState().signedIn){
    if(!hasAuthHint())throw Error('Sign in to use multiplayer.')
    await connect()
    if(!useVisit.getState().signedIn)throw Error('Sign in to use multiplayer.')
  }
  return accountRpc<T>(input,'city_v1')
}
export const premiumPlaceRpc=async<T=unknown>(input:Record<string,unknown>):Promise<T>=>{
  if(!useVisit.getState().signedIn){
    if(!hasAuthHint())throw Error('Sign in to visit this destination.')
    await connect()
    if(!useVisit.getState().signedIn)throw Error('Sign in to visit this destination.')
  }
  return accountRpc<T>(input,'premium_place_v1')
}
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
export function resetSocket(expected = socket){
  if (socket === expected) offline()
}
export function switchSession(device?:string){
  lastSession=undefined
  update({ signedIn: false })
  clearStoredSession()
  clearRememberToken()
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
export type GardenResponse={id?:string;intent?:string;recipient?:boolean;state?:string;plan?:string;message?:string;closed?:boolean;rememberToken?:string;rememberExpiresAt?:number}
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
