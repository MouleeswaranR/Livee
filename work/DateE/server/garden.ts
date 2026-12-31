import { decodeDate } from '../shared/city'
import {initial} from './residents'
import {assertSession,get,put,people,auth,permitted,pairKey,list,pilot14Store} from './store'
import {mintRememberToken} from './access'
import {canAdmitSignup} from '../shared/pilot_ops'
const system='00000000-0000-0000-0000-000000000000'
const day=86400000
function deny():never{throw {code:7,message:'This invitation is unavailable.'}}
function uid(x:unknown):x is string{return typeof x==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)}
function address(key:string){return {collection:'garden_v1',key,userId:system}}
function write(key:string,value:Record<string,unknown>,version='*'):nkruntime.StorageWriteRequest{
  return {...address(key),value,permissionRead:0,permissionWrite:0,version}
}
function clock(ctx:nkruntime.Context){
  return ctx.env.DATEE_MODE==='test'?Number(ctx.env.DATEE_TIME):Date.now()
}
// Only the local operator with Nakama's runtime HTTP key may issue an adult pass.
// Disabled in hosted pilot mode unless explicitly enabled by operator config.
export const issue:nkruntime.RpcFunction=(ctx,_log,nk)=>{
  if(ctx.userId)deny()
  if(ctx.env.DATEE_MODE==='pilot'&&ctx.env.DATEE_ALLOW_OPERATOR_PASS!=='true')deny()
  const code=nk.uuidv4()
  nk.storageWrite([write('pass-'+code,{expires:clock(ctx)+day})])
  return JSON.stringify({code})
}
export const garden:nkruntime.RpcFunction=(ctx,_log,nk,payload)=>{
  const me=ctx.userId
  if(!me)deny()
  assertSession(ctx,nk)
  const req=JSON.parse(payload||'{}'),now=clock(ctx)
  const read=(key:string)=>nk.storageRead([address(key)])[0]
  const member=(id:string)=>read('adult-'+id)?.value
  const mine=member(me)
  if(req.action==='selfSignup'){
    if(ctx.env.DATEE_ALLOW_SELF_SIGNUP==='false')deny()
    if(mine||req.adult!==true||!['Dating','Friendship','Both'].includes(req.intent))deny()
    const acct=nk.accountGetId(me)
    if(!acct.email&&!acct.user?.googleId)deny()
    if(ctx.env.DATEE_MODE==='pilot'){
      const p14=get(nk,pilot14Store,'state')?.value as {cap?:number;paused?:boolean}|undefined
      const cap=typeof p14?.cap==='number'?p14.cap:50
      const paused=p14?.paused===true
      if(!canAdmitSignup(list(nk,people).length,cap,paused).allowed)deny()
    }
    nk.storageWrite([write('adult-'+me,{intent:req.intent,version:1}),put(people,me,initial(req.intent,req.designs))])
    const tok=mintRememberToken(nk,ctx,me,'web')
    return JSON.stringify({id:me,intent:req.intent,rememberToken:tok.rememberToken,rememberExpiresAt:tok.expiresAt})
  }
  if(req.action==='join'){
    if(mine||!uid(req.code)||req.adult!==true||!['Dating','Friendship','Both'].includes(req.intent))deny()
    if(ctx.env.DATEE_MODE==='pilot'){
      const p14=get(nk,pilot14Store,'state')?.value as {cap?:number;paused?:boolean}|undefined
      const cap=typeof p14?.cap==='number'?p14.cap:50
      const paused=p14?.paused===true
      if(!canAdmitSignup(list(nk,people).length,cap,paused).allowed)deny()
    }
    const key='pass-'+req.code,pass=read(key)
    if(!pass||pass.value.used||pass.value.expires<=now)deny()
    nk.storageWrite([write(key,{used:true},pass.version),write('adult-'+me,{intent:req.intent,version:1}),put(people,me,initial(req.intent,req.designs))])
    const tok=mintRememberToken(nk,ctx,me,'web')
    return JSON.stringify({id:me,intent:req.intent,rememberToken:tok.rememberToken,rememberExpiresAt:tok.expiresAt})
  }
  if(req.action==='rememberToken'){
    if(!mine)deny()
    const tok=mintRememberToken(nk,ctx,me,'web')
    return JSON.stringify({id:me,intent:mine.intent,rememberToken:tok.rememberToken,rememberExpiresAt:tok.expiresAt})
  }
  if(req.action==='profile')return JSON.stringify(mine?{id:me,intent:mine.intent}:{})
  if(!mine)deny()
  if(req.action==='seal'){
    if(!uid(req.to)||req.to===me||!member(req.to)||typeof req.message!=='string'||
       !req.message.trim()||req.message.length>500||typeof req.plan!=='string'||decodeDate(req.plan)?.Venue!==1)deny()
    if(!permitted(nk,me,req.to)||get(nk,people,req.to)?.value.muted?.includes(me))deny()
    const id=nk.uuidv4(),epoch=get(nk,auth,pairKey(me,req.to))?.value.epoch||''
    nk.storageWrite([write('note-'+id,{version:1,epoch,from:me,to:req.to,message:req.message.trim(),plan:req.plan,state:'sealed',expires:now+day})])
    return JSON.stringify({id})
  }
  if(!uid(req.id))deny()
  const key='note-'+req.id,record=read(key)
  if(!record)deny()
  const note=record.value
  if((me!==note.to&&me!==note.from)||!member(note.from)||!member(note.to)||note.expires<=now||
     !['sealed','opened'].includes(note.state))deny()
  const recipient=me===note.to
  if(!permitted(nk,note.from,note.to)||(note.epoch||'')!==(get(nk,auth,pairKey(note.from,note.to))?.value.epoch||''))deny()
  if(recipient&&get(nk,people,me)?.value.muted?.includes(note.from)&&req.action!=='decline')deny()
  if(req.action==='inspect')return JSON.stringify({recipient,state:note.state,plan:note.plan})
  if(req.action==='open'&&recipient){
    if(note.state==='sealed')nk.storageWrite([write(key,{...note,state:'opened'},record.version)])
    return JSON.stringify({message:note.message,plan:note.plan})
  }
  if((req.action==='revoke'&&!recipient)||(req.action==='decline'&&recipient)){
    nk.storageWrite([write(key,{state:'closed'},record.version)])
    return JSON.stringify({closed:true})
  }
  deny()
}
