import {assertSession,auth,clock,deny,get,put,member,uid,people,key,gardenStore,list,lifeStore} from './store'
import {REMEMBER_JWT_TYP,REMEMBER_TTL_MS,decodeBase64Url,parseRememberToken} from '../shared/auth'
import {revokeAllUserSocial} from './cafe'
import {releaseUserHome} from './life'
import {revokeAllRelationships} from './relationship'
import {revokeAllUserMemories} from './memories'
type NK=nkruntime.Nakama
function contact(input:unknown){
  if(typeof input!=='string')deny()
  const value=input.trim().toLowerCase()
  if(value.length>120||!(/^\+\d{8,15}$/.test(value)||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)))deny()
  return value
}
const index=(nk:NK,address:string)=>'contact-'+nk.sha256Hash(address)
function bearer(ctx:nkruntime.Context){
  const header=ctx.headers?.Authorization?.[0]||ctx.headers?.authorization?.[0]||''
  return header.startsWith('Bearer ')?header.slice(7).trim():''
}
function rotate(nk:NK,id:string,token=''){
  const old=nk.accountGetId(id).devices||[]
  const device=nk.uuidv4()
  nk.linkDevice(id,device)
  for(const d of old)nk.unlinkDevice(id,d.id)
  for(const p of nk.streamUserList({mode:0,subject:id},true,true)||[])nk.sessionDisconnect(p.sessionId)
  if(token)nk.sessionLogout(id,token)
  nk.sessionLogout(id)
  return device
}
export const authDevice:nkruntime.BeforeHookFunction<nkruntime.AuthenticateDeviceRequest>=(_ctx,_logger,nk,data)=>{
  const id=data.account?.id
  if(!data.account||typeof id!=='string'||!id)return data
  const rows=nk.sqlQuery('SELECT user_id::text AS user_id FROM user_device WHERE id = $1',[id])
  const userId=rows[0]?.user_id
  const epoch=typeof userId==='string'?String(get(nk,auth,'security-'+userId)?.value.epoch||''):''
  // Strip any client-supplied vars.epoch and stamp the authoritative session epoch.
  data.account.vars={epoch}
  return data
}
export const authEmail:nkruntime.BeforeHookFunction<nkruntime.AuthenticateEmailRequest>=(_ctx,_logger,nk,data)=>{
  const email=data.account?.email?.trim().toLowerCase()
  if(!data.account||!email)return data
  const rows=nk.sqlQuery('SELECT id::text AS id FROM users WHERE email = $1',[email])
  const userId=rows[0]?.id
  const epoch=typeof userId==='string'?String(get(nk,auth,'security-'+userId)?.value.epoch||''):''
  // Strip any client-supplied vars.epoch and stamp the authoritative session epoch.
  data.account.vars={epoch}
  return data
}
function googleSubject(token:string):string{
  const parts=token.split('.')
  if(parts.length!==3)return ''
  try{
    const raw=decodeBase64Url(parts[1])
    if(!raw)return ''
    const parsed=JSON.parse(raw) as {sub?:unknown}
    return typeof parsed.sub==='string'?parsed.sub:''
  }catch{return ''}
}
export const authGoogle:nkruntime.BeforeHookFunction<nkruntime.AuthenticateGoogleRequest>=(_ctx,_logger,nk,data)=>{
  if(!data.account)return data
  const sub=typeof data.account.token==='string'?googleSubject(data.account.token):''
  let epoch=''
  if(sub){
    // Lookup only: Nakama still cryptographically verifies the Google ID token right after this hook.
    const rows=nk.sqlQuery('SELECT id::text AS id FROM users WHERE google_id = $1',[sub])
    const userId=rows[0]?.id
    if(typeof userId==='string')epoch=String(get(nk,auth,'security-'+userId)?.value.epoch||'')
  }
  data.account.vars={epoch}
  return data
}
function getRememberSigningKey(nk:NK):string{
  const row=get(nk,auth,'jwt-secret')
  if(row&&typeof row.value?.secret==='string'&&row.value.secret.length>=32)return row.value.secret
  const secret=(nk.uuidv4()+nk.uuidv4()).replace(/-/g,'')
  try{
    nk.storageWrite([put(auth,'jwt-secret',{secret},'*')])
    return secret
  }catch{
    const winner=get(nk,auth,'jwt-secret')?.value?.secret
    return typeof winner==='string'&&winner.length>=32?winner:secret
  }
}
export const authCustom:nkruntime.BeforeHookFunction<nkruntime.AuthenticateCustomRequest>=(ctx,_logger,nk,data)=>{
  if(data.create)deny()
  const parsed=parseRememberToken(data.account?.id)
  if(!parsed)deny()
  const rec=get(nk,auth,'remember-'+parsed.id)
  const v=rec?.value
  const hash=nk.sha256Hash(parsed.token)
  const now=clock(ctx)
  if(!rec||!v||v.revoked||v.hash!==hash||Number(v.expiresAt)<=now||!uid(v.userId)||!member(nk,v.userId))deny()
  if(parsed.format==='jwt'&&(parsed.sub!==v.userId||Number(parsed.exp)*1000<=now))deny()
  const epoch=String(get(nk,auth,'security-'+v.userId)?.value.epoch||'')
  if(String(v.epoch||'')!==epoch)deny()
  const anchor=get(nk,auth,'anchor-'+v.userId)?.value
  if(!anchor||typeof anchor.customId!=='string'||!anchor.customId)deny()
  nk.storageWrite([put(auth,'remember-'+parsed.id,{...v,lastUsedAt:now},rec.version)])
  data.account={id:anchor.customId,vars:{epoch}}
  return data
}
export function mintRememberToken(nk:NK,ctx:nkruntime.Context,userId:string,label='web'){
  const now=clock(ctx)
  const existingAnchor=get(nk,auth,'anchor-'+userId)?.value
  let customId=typeof existingAnchor?.customId==='string'?existingAnchor.customId:''
  if(!customId){
    customId='u1:'+nk.sha256Hash(nk.uuidv4()+':'+nk.uuidv4())
    nk.linkCustom(userId,customId)
    nk.storageWrite([put(auth,'anchor-'+userId,{customId,createdAt:now})])
  }
  const tokenId=nk.uuidv4()
  const epoch=String(get(nk,auth,'security-'+userId)?.value.epoch||'')
  const expiresAt=now+REMEMBER_TTL_MS
  const iat=Math.floor(now/1000)
  const exp=Math.floor(expiresAt/1000)
  const token=nk.jwtGenerate('HS256',getRememberSigningKey(nk),{
    jti:tokenId,sub:userId,iat,exp,ep:epoch,typ:REMEMBER_JWT_TYP
  })
  const hash=nk.sha256Hash(token)
  // Store only the SHA-256 hash — never the plaintext remember JWT.
  nk.storageWrite([put(auth,'remember-'+tokenId,{userId,hash,label,epoch,format:'jwt',createdAt:now,lastUsedAt:now,expiresAt,revoked:false})])
  return {rememberToken:token,expiresAt}
}
export function revokeAllRememberTokens(nk:NK,userId:string){
  const removals:nkruntime.StorageDeleteRequest[]=[]
  for(const row of list(nk,auth)){
    if(row.key.startsWith('remember-')&&row.value.userId===userId)removals.push(key(auth,row.key))
  }
  const anchor=get(nk,auth,'anchor-'+userId)?.value
  if(anchor&&typeof anchor.customId==='string'&&anchor.customId){
    try{nk.unlinkCustom(userId,anchor.customId)}catch{/* already unlinked */}
    removals.push(key(auth,'anchor-'+userId))
  }
  if(removals.length)nk.storageDelete(removals)
}
export const operator:nkruntime.RpcFunction=(ctx,_logger,nk,payload)=>{
  if(ctx.userId)deny()
  const req=JSON.parse(payload)
  if(req.action==='moderator'&&uid(req.id)&&member(nk,req.id)){
    const id='moderator-'+req.id
    if(req.revoke===true)nk.storageDelete([key(auth,id)])
    else if(!get(nk,auth,id))nk.storageWrite([put(auth,id,{granted:true})])
    return '{}'
  }
  if(req.action==='inbox'&&uid(req.ticket)){
    if(ctx.env.DATEE_MODE==='pilot')deny()
    const entry=get(nk,auth,'ticket-'+req.ticket)?.value
    if(!entry||entry.used||entry.expires<=clock(ctx))deny()
    return JSON.stringify({address:entry.address,code:entry.code})
  }
  deny()
}

export const access:nkruntime.RpcFunction=(ctx,_logger,nk,payload)=>{
  const me=ctx.userId
  if(!me)deny()
  assertSession(ctx,nk)
  const req=JSON.parse(payload),now=clock(ctx)
  const adult=member(nk,me)
  const secure=(id:string)=>get(nk,auth,id)
  if(req.action==='request'){
    const address=contact(req.address),ticket=nk.uuidv4()
    const existing=secure(index(nk,address))?.value.id
    const verify=req.purpose==='verify'
    if(verify?!adult:!!adult)deny()
    // Return the same response for unknown contacts. Only the operator can deliver a code.
    if(verify?!existing:!!existing){
      const id=verify?me:existing
      const stamp=secure('security-'+id)?.value.epoch||''
      nk.storageWrite([put(auth,'ticket-'+ticket,{id,address,verify,requester:me,stamp,
        expires:now+600000,code:nk.uuidv4()})])
    }
    return JSON.stringify({ticket})
  }
  if(req.action==='confirm'||req.action==='restore'){
    const backup=req.action==='restore'
    if(!uid(req.code)||(!backup&&!uid(req.ticket)))deny()
    const token=backup?'backup-'+nk.sha256Hash(req.code):'ticket-'+req.ticket
    const msg=secure(token),v=msg?.value
    if(!msg||!v||v.used||(!backup&&(v.requester!==me||v.code!==req.code||v.expires<=now))||!member(nk,v.id))deny()
    const security=secure('security-'+v.id),data=security?.value||{}
    const consume=put(auth,token,{used:true},msg.version)
    if(v.verify){
      if(v.id!==me||data.address||secure(index(nk,v.address))||v.stamp!==(data.epoch||''))deny()
      nk.storageWrite([consume,put(auth,index(nk,v.address),{id:me}),put(auth,'security-'+me,{...data,address:v.address},security?.version)])
      return JSON.stringify({verified:true})
    }
    if(adult||(backup?data.backup!==token:(v.stamp!==data.epoch&&!(v.stamp===''&&!data.epoch))||data.address!==v.address))deny()
    nk.storageWrite([consume,put(auth,'security-'+v.id,{...data,backup:backup?'':data.backup||'',epoch:nk.uuidv4()},security?.version)])
    return JSON.stringify({device:rotate(nk,v.id)})
  }
  if(!adult)deny()
  const settings=secure('security-'+me),data=settings?.value||{}
  if(req.action==='backup'){
    const code=nk.uuidv4(),backup='backup-'+nk.sha256Hash(code)
    nk.storageWrite([put(auth,backup,{id:me}),put(auth,'security-'+me,{...data,backup},settings?.version)])
    if(data.backup)nk.storageDelete([key(auth,data.backup)])
    return JSON.stringify({code})
  }
  if(req.action==='logout'){
    const acct=nk.accountGetId(me)
    if(!data.address&&!data.backup&&!acct.email&&!acct.user?.googleId)deny()
    revokeAllRememberTokens(nk,me)
    nk.storageWrite([put(auth,'security-'+me,{...data,epoch:nk.uuidv4()},settings?.version)])
    rotate(nk,me,bearer(ctx))
    return '{}'
  }
  if(req.action==='delete'&&req.confirm==='DELETE'){
    const removed=[key(people,me),key(gardenStore,'adult-'+me),key(auth,'moderator-'+me),key(auth,'security-'+me),key(lifeStore,me)]
    if(data.address)removed.push(key(auth,index(nk,data.address)))
    for(const row of list(nk,auth))if(row.value.id===me||row.value.requester===me||row.value.userId===me)removed.push(key(auth,row.key))
    for(const row of list(nk,gardenStore))if(row.value.from===me||row.value.to===me)removed.push(key(gardenStore,row.key))
    const unique=removed.filter((r,i)=>removed.findIndex(x=>x.key===r.key&&x.collection===r.collection)===i)
    revokeAllRememberTokens(nk,me)
    revokeAllUserSocial(nk,me,now,true)
    revokeAllRelationships(nk,me,now)
    revokeAllUserMemories(nk,me,now,'account_deleted')
    releaseUserHome(nk,me)
    nk.storageDelete(unique)
    const token=bearer(ctx)
    if(token)nk.sessionLogout(me,token)
    nk.sessionLogout(me)
    nk.accountDeleteId(me,true)
    return '{}'
  }
  deny()
}
