import {avatarOptions,roomOptions,clean} from '../shared/city'
import {defaults,parseProfile,visible,categories,decisions,type Person,type Profile} from '../shared/resident'
import {assertSession,people,auth,cases,deny,gardenStore,member,key,put,get,clock,uid,pairKey,list} from './store'
import {revokeAllUserSocial,revokePairSocial} from './cafe'
import {revokeAllRelationships,revokePairRelationships} from './relationship'
import {revokeAllUserMemories,revokePairMemories} from './memories'

export function designs(raw:unknown){
  if(!raw||typeof raw!=='object'||!('avatar' in raw)||!('room' in raw))return undefined
  return {avatar:clean(avatarOptions,raw.avatar),room:clean(roomOptions,raw.room)}
}
export function initial(intent:string,raw:unknown){
  return {version:2,profile:defaults(intent),designs:designs(raw),blocked:[] as string[],muted:[] as string[],suspended:false}
}
function text(raw:unknown,length=500){
  if(typeof raw!=='string'||!raw.trim()||raw.length>length)deny()
  return raw.trim()
}
function online(nk:nkruntime.Nakama,id:string){
  return (nk.streamUserList({mode:0,subject:id},true,true)||[]).length>0
}
export const resident:nkruntime.RpcFunction=(ctx,_logger,nk,payload)=>{
  const me=ctx.userId
  if(!me)deny()
  assertSession(ctx,nk)
  const mine=member(nk,me)
  if(!mine)deny()
  const r=JSON.parse(payload),action=r.action
  // Existing v1 adults start private with their original intent. Persist only on first edit.
  const row=get(nk,people,me)
  const self=(row?.value as ReturnType<typeof initial>|undefined)||initial(mine.intent,undefined)
  const moderator=!!get(nk,auth,'moderator-'+me)&&!self.suspended
  const save=(patch:object,extra:nkruntime.StorageWriteRequest[]=[])=>{
    nk.storageWrite([put(people,me,{...self,...patch},row?.version),...extra])
    return '{}'
  }
  if(action==='self'){
    const secure=get(nk,auth,'security-'+me)?.value
    const acct=nk.accountGetId(me)
    return JSON.stringify({...self,id:me,intent:mine.intent,moderator,contact:secure?.address,email:acct.email||undefined,oauth:!!acct.user?.googleId,backup:!!secure?.backup,revision:row?.version||'*'})
  }
  if(action==='myCases'||action==='queue'){
    if(action==='queue'&&!moderator)deny()
    const records=list(nk,cases).filter(x=>action==='queue'||x.value.target===me||x.value.reporter===me)
    return JSON.stringify({items:records.map(({key:id,value:v})=>action==='queue'?{...v,id}:
      {id,target:v.target===me?me:'',category:v.category,status:v.status,reason:v.reason,appeal:v.target===me?v.appeal:undefined})})
  }
  if(action==='appeal'||action==='decide'){
    if(!uid(r.id))deny()
    const record=get(nk,cases,r.id)
    if(!record)deny()
    const v=record.value,reason=text(r.reason)
    const edits:nkruntime.StorageWriteRequest[]=[]
    if(action==='appeal'){
      if(v.target!==me||!['Warn','Suspend'].includes(v.status)||v.appeal)deny()
      v.appeal=reason;v.status='Appealed'
    }else{
      if(!moderator||me===v.target||me===v.reporter)deny()
      const choices=v.status==='Open'?decisions:v.status==='Appealed'?['Uphold','Reverse']:[]
      if(!choices.includes(r.decision))deny()
      v.status=r.decision;v.reason=reason
      if(v.status==='Suspend'||v.status==='Reverse'){
        const target=get(nk,people,v.target)
        const prior=target?undefined:member(nk,v.target)
        const base=(target?.value||(prior?initial(prior.intent,undefined):undefined)) as (Record<string,unknown>&{holds?:string[]})|undefined
        if(base){
          const holds:string[]=base.holds||[]
          const next=v.status==='Suspend'?[...holds.filter(x=>x!==r.id),r.id]:holds.filter(x=>x!==r.id)
          edits.push(put(people,v.target,{...base,holds:next,suspended:next.length>0},target?.version))
          if(v.status==='Suspend'){revokeAllUserSocial(nk,v.target,clock(ctx));revokeAllRelationships(nk,v.target,clock(ctx));revokeAllUserMemories(nk,v.target,clock(ctx),'suspended')}
        }
      }
    }
    v.history.push({by:me,at:clock(ctx),event:v.status,reason})
    nk.storageWrite([put(cases,r.id,v,record.version),...edits])
    return '{}'
  }
  if(action==='exit')return save({profile:{...self.profile,discover:false,online:false}})
  if(self.suspended)deny()
  if(action==='edit'){
    const profile=parseProfile(r.profile)
    if(!profile||r.revision!==(row?.version||'*'))deny()
    return save({profile})
  }
  if(action==='designs'){
    const draft=designs(r.designs)
    if(!draft)deny()
    return save({designs:draft})
  }
  if(action==='reminders'){
    const raw=r.reminders as {enabled?:unknown;discreet?:unknown;leadMinutes?:unknown}|undefined
    const lead=raw?.leadMinutes
    if(!raw||typeof raw.enabled!=='boolean'||typeof raw.discreet!=='boolean'||(lead!==15&&lead!==60&&lead!==180))deny()
    return save({reminders:{enabled:raw.enabled,discreet:raw.discreet,leadMinutes:lead}})
  }
  if(action==='directory'||action==='lookup'){
    if(action==='lookup'&&!uid(r.target))deny()
    const rows=action==='directory'?list(nk,people):nk.storageRead([key(people,r.target)])
    const candidates:Array<{id:string;v:nkruntime.StorageObject['value'];profile:Profile;muted:boolean}>=[]
    for(const item of rows){
      const id=item.key,v=item.value,profile=v.profile as Profile
      if(id===me||!profile?.discover)continue
      if(self.suspended||v.suspended||self.blocked.includes(id)||(v.blocked||[]).includes(me))continue
      const muted=self.muted.includes(id)
      if(muted&&action==='directory')continue
      candidates.push({id,v,profile,muted})
    }
    const members:Record<string,boolean>={}
    for(let i=0;i<candidates.length;i+=100){
      const batch=candidates.slice(i,i+100).map(c=>key(gardenStore,'adult-'+c.id))
      for(const obj of nk.storageRead(batch))if(obj.value)members[obj.key.slice(6)]=true
    }
    const items:Person[]=[]
    for(const c of candidates){
      if(!members[c.id])continue
      items.push({...visible(c.id,c.profile,c.profile.online&&online(nk,c.id)),muted:c.muted,avatar:c.v.designs?.avatar})
    }
    if(action==='lookup'&&!items.length)deny()
    return JSON.stringify({items})
  }
  const id=r.target
  if(!uid(id)||id===me)deny()
  if(['block','unblock','mute','unmute'].includes(action)){
    const field=action.endsWith('block')?'blocked':'muted'
    const remove=action.startsWith('un')
    if(!remove&&!member(nk,id))deny()
    const ids=self[field].filter(x=>x!==id)
    if(!remove)ids.push(id)
    const extra:nkruntime.StorageWriteRequest[]=[]
    if(action==='block'){
      const pair=pairKey(me,id)
      extra.push(put(auth,pair,{epoch:nk.uuidv4()},get(nk,auth,pair)?.version))
      revokePairSocial(nk,me,id,clock(ctx))
      revokePairRelationships(nk,me,id,clock(ctx))
      revokePairMemories(nk,me,id,clock(ctx),'blocked')
    }
    return save({[field]:ids},extra)
  }
  if(action==='report'){
    if(!categories.includes(r.category)||!member(nk,id))deny()
    const detail=text(r.detail)
    const history=[{by:me,at:clock(ctx),event:'Open',reason:r.category}]
    nk.storageWrite([put(cases,nk.uuidv4(),{version:1,reporter:me,target:id,category:r.category,detail,status:'Open',history})])
    return '{}'
  }
  deny()
}
