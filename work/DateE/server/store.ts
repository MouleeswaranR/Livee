import { isAllowedBrowserOrigin } from '../shared/hosting'

export const system='00000000-0000-0000-0000-000000000000'
export const people='residents_v2',cases='reports_v2',auth='access_v2',gardenStore='garden_v1',social='social_v3',pilot='pilot_v4',homes='homes_v6',lifeStore='life_v6',community='community_v6',relStore='rel_v7',sharedHomeStore='home_v8',petStore='pets_v8',mailStore='mail_v8',familyStore='family_v9',memStore='mem_v10',consentAudit='consent_audit_v10',worldStore='world_v11',economyStore='economy_v12',marketStore='market_v12',shopStore='shops_v12',billingStore='billing_v12',pilot14Store='pilot14_v14',invites14Store='invites14_v14',realworld14Store='realworld14_v14'
export function deny():never{throw {code:7,message:'Unavailable or access denied.'}}
export function assertPilotOrigin(ctx:nkruntime.Context){
  if(ctx.env.DATEE_MODE!=='pilot'&&!ctx.env.DATEE_ALLOWED_ORIGIN)return
  const origin=ctx.headers?.Origin?.[0]||ctx.headers?.origin?.[0]
  if(!isAllowedBrowserOrigin(origin,ctx.env.DATEE_ALLOWED_ORIGIN,ctx.env.DATEE_MODE||''))deny()
}
export function uid(x:unknown):x is string{return typeof x==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)}
export function key(collection:string,key:string){return {collection,key,userId:system}}
export function put(collection:string,id:string,value:object,version='*'):nkruntime.StorageWriteRequest{
  return {...key(collection,id),value,permissionRead:0,permissionWrite:0,version}
}
export function get(nk:nkruntime.Nakama,collection:string,id:string):nkruntime.StorageObject|undefined{
  return nk.storageRead([key(collection,id)])[0]
}
export function list(nk:nkruntime.Nakama,collection:string){
  const rows:nkruntime.StorageObject[]=[]
  let cursor:string|undefined
  do{
    const page=nk.storageList(system,collection,100,cursor)
    rows.push(...(page.objects||[]))
    cursor=page.cursor
  }while(cursor)
  return rows
}
export function clock(ctx:nkruntime.Context){
  return ctx.env.DATEE_MODE==='test'?Number(ctx.env.DATEE_TIME):Date.now()
}
export function member(nk:nkruntime.Nakama,id:string){return get(nk,gardenStore,'adult-'+id)?.value}
export function assertSession(ctx:nkruntime.Context,nk:nkruntime.Nakama){
  if(!ctx.userId)throw {code:16,message:'Sign in first'}
  assertPilotOrigin(ctx)
  const required=get(nk,auth,'security-'+ctx.userId)?.value.epoch
  if(required&&ctx.vars?.epoch!==required)throw {code:16,message:'Session ended. Sign in again.'}
}
export function permitted(nk:nkruntime.Nakama,a:string,b:string){
  if(a===b||!uid(a)||!uid(b)||!member(nk,a)||!member(nk,b))return false
  const x=get(nk,people,a)?.value,y=get(nk,people,b)?.value
  return !x?.suspended&&!y?.suspended&&!x?.blocked?.includes(b)&&!y?.blocked?.includes(a)
}
export function pairKey(a:string,b:string){return 'pair-'+[a,b].sort().join('-')}
