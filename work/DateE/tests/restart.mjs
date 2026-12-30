import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { strict as assert } from 'node:assert'
import { build,preview } from 'vite'
import { resolve } from 'node:path'
import { Client } from '@heroiclabs/nakama-js'
import { randomUUID } from 'node:crypto'
import { issue } from '../infra/pass.mjs'
import { operator } from '../infra/operator.mjs'
const profiles=JSON.parse(readFileSync('.local/test/profiles.json'))
const baseline=JSON.parse(readFileSync('.local/test/before-restart.json'))
assert.equal(baseline.version,1)
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage()
await page.addInitScript(id=>globalThis.localStorage.setItem('datee-device-17350',id),profiles[0].device)
// Use the built test client. A dev server's own reload connection can
// otherwise reload the page while the game socket is reconnecting.
const config={mode:'test',build:{outDir:resolve('.local/restart-dist')},preview:{port:5176},logLevel:'error'}
await build(config)
const start=()=>preview(config)
async function stack(action,time){
  await promisify(execFile)('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File','./infra/stack.ps1','-Mode','test','-Action',action,'-Time',String(time)],{windowsHide:true})
}
let server=await start()
async function verify(action){
  const result=page.waitForResponse(r=>r.url().includes('/v2/rpc/plaza_v1')&&r.request().method()==='POST')
  await action()
  await page.getByText('Connected').waitFor()
  await page.locator('canvas[data-ready=true]').waitFor()
  const snap=JSON.parse((await (await result).json()).payload)
  assert.deepEqual(snap.checkpoint,baseline)
  assert.equal(Number(await page.locator('main').getAttribute('data-z')),baseline.position.z)
  return snap.now
}
try{
  const before=await verify(()=>page.goto('http://127.0.0.1:5176/#plaza'))
  const client=new Client('datee-local','127.0.0.1','17350',false)
  async function member(){
    const device=randomUUID()
    const user=await client.authenticateDevice(device)
    await client.rpc(user,'garden_v1',{action:'join',code:await issue('test'),adult:true,intent:'Friendship'})
    return {device,user}
  }
  const a=await member(),b=await member(),m=await member()
  const {id}=(await client.rpc(a.user,'garden_v1',{action:'seal',to:b.user.user_id,message:'A test invitation',plan:'10000'})).payload
  assert.equal((await client.rpc(b.user,'garden_v1',{action:'inspect',id})).payload.state,'sealed')
  const selfBefore=(await client.rpc(a.user,'resident_v2',{action:'self'})).payload
  const email=randomUUID()+'@example.test'
  const ticket=(await client.rpc(a.user,'access_v2',{action:'request',address:email,purpose:'verify'})).payload.ticket
  const inbox=await operator('test',{action:'inbox',ticket})
  await client.rpc(a.user,'access_v2',{action:'confirm',ticket,code:inbox.code})
  await client.rpc(a.user,'resident_v2',{action:'edit',revision:selfBefore.revision,profile:{...selfBefore.profile,name:'Restart '+randomUUID().slice(0,5),discover:true,pronouns:'they/them',showPronouns:true}})
  await client.rpc(a.user,'resident_v2',{action:'block',target:b.user.user_id})
  await operator('test',{action:'moderator',id:m.user.user_id})
  await client.rpc(b.user,'resident_v2',{action:'report',target:a.user.user_id,category:'Harassment',detail:'Restart audit fixture'})
  const report=(await client.rpc(m.user,'resident_v2',{action:'queue'})).payload.items.find(c=>c.target===a.user.user_id)
  await client.rpc(m.user,'resident_v2',{action:'decide',id:report.id,decision:'Warn',reason:'Persisted warning'})
  const c1=await member(),c2=await member(),c3=await member()
  const activeInv=(await client.rpc(c1.user,'cafe_v3',{action:'invite',target:c2.user.user_id,entrance:'south.walk'})).payload
  await client.rpc(c2.user,'cafe_v3',{action:'accept',id:activeInv.id,entrance:'west.park'})
  await client.rpc(c1.user,'cafe_v3',{action:'send',dateId:activeInv.id,text:'Before restart coffee',clientMsgId:randomUUID()})
  await client.rpc(c1.user,'cafe_v3',{action:'activity',dateId:activeInv.id,clientActionId:randomUUID(),cmd:{kind:'napkin',op:'constellation'}})
  await client.rpc(c1.user,'cafe_v3',{action:'memoryPropose',dateId:activeInv.id})
  await client.rpc(c2.user,'cafe_v3',{action:'memoryApprove',dateId:activeInv.id})
  const expiringInv=(await client.rpc(c1.user,'cafe_v3',{action:'invite',target:c3.user.user_id,entrance:'south.walk'})).payload
  const expiringFriend=(await client.rpc(c1.user,'cafe_v3',{action:'friendRequest',target:c3.user.user_id})).payload
  await server.close()
  const next=before+86400000
  await stack('stop',before)
  const reconnect=page.getByRole('button',{name:'Reconnect'})
  const disconnected=await reconnect.waitFor({timeout:10000}).then(()=>true,()=>false)
  await stack('start',next)
  server=await start()
  assert.ok(disconnected,'the client must show Reconnect while Nakama is stopped')
  assert.equal(await verify(()=>reconnect.click()),next)
  assert.equal(await verify(()=>page.reload()),next)
  const returning=await client.authenticateDevice(b.device,false)
  const owner=await client.authenticateDevice(a.device,false)
  const mod=await client.authenticateDevice(m.device,false)
  const d1=await client.authenticateDevice(c1.device,false)
  const d3=await client.authenticateDevice(c3.device,false)
  assert.equal((await client.rpc(returning,'garden_v1',{action:'profile'})).payload.id,b.user.user_id)
  assert.equal(await client.rpc(returning,'garden_v1',{action:'open',id}).then(()=>200,err=>err.status),403)
  const selfAfter=(await client.rpc(owner,'resident_v2',{action:'self'})).payload
  assert.equal(selfAfter.contact,email)
  assert.deepEqual(selfAfter.blocked,[b.user.user_id])
  assert.equal(selfAfter.profile.pronouns,'they/them')
  assert.equal(await client.rpc(returning,'resident_v2',{action:'lookup',target:a.user.user_id}).then(()=>200,err=>err.status),403)
  const savedCase=(await client.rpc(mod,'resident_v2',{action:'queue'})).payload.items.find(c=>c.id===report.id)
  assert.deepEqual(savedCase.history.map(h=>h.event),['Open','Warn'])
  await operator('test',{action:'moderator',id:m.user.user_id,revoke:true})
  const reentered=(await client.rpc(d1,'cafe_v3',{action:'enter',dateId:activeInv.id})).payload
  assert.ok(reentered.messages.some(msg=>msg.text==='Before restart coffee'))
  assert.ok(reentered.matchId)
  assert.equal(reentered.memory?.status,'approved')
  assert.equal(await client.rpc(d3,'cafe_v3',{action:'accept',id:expiringInv.id}).then(()=>200,err=>err.status),403)
  assert.equal(await client.rpc(d3,'cafe_v3',{action:'friendAccept',id:expiringFriend.id}).then(()=>200,err=>err.status),403)
  console.log('Passed: adult membership persisted and the private invitation expired at 24 hours.')
  console.log('Passed: resident profile, verification, block, and moderation audit persisted across restart.')
  console.log('Passed: café date chat, approved memory, and match recovery persisted across restart; pending invite and friend request expired at 24 hours.')
  console.log('Passed: browser reconnected, identical checkpoint after web host and both services restarted, clock advanced by one day.')
}finally{
  await browser.close()
  await server.close()
}
