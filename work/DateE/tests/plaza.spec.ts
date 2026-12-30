import {test,expect,type Page} from '@playwright/test'
import {readFileSync,writeFileSync} from 'node:fs'
import {Client} from '@heroiclabs/nakama-js'
import {plaza,type Snapshot} from '../shared/scene'
const client=new Client('datee-local','127.0.0.1','17350',false)
const profiles=JSON.parse(readFileSync('.local/test/profiles.json','utf8')) as {device:string;age:number}[]
const login=(i:number)=>client.authenticateDevice(profiles[i].device,false)
const scene=plaza()
const tick=Number(process.env.DATEE_TIME||1800000000000)

async function visit(page:Page,i:number){
  expect(profiles[i].age).toBeGreaterThanOrEqual(18)
  await page.addInitScript(id=>localStorage.setItem('datee-device-17350',id),profiles[i].device)
  const external:string[]=[]
  page.on('request',r=>{const u=new URL(r.url());if(u.protocol.startsWith('http')&&u.hostname!=='127.0.0.1')external.push(u.hostname)})
  let socket=false
  page.on('websocket',ws=>{if(ws.url().startsWith('ws://127.0.0.1:17350/ws'))socket=true})
  const rpc=page.waitForResponse(r=>r.url().includes('/v2/rpc/plaza_v1')&&r.request().method()==='POST')
  await page.goto('/#plaza')
  await expect(page.getByText('Connected')).toBeVisible()
  await expect(page.locator('canvas[data-ready=true]')).toBeVisible()
  expect(socket).toBe(true)
  expect(external).toEqual([])
  const snapshot=JSON.parse((await (await rpc).json()).payload) as Snapshot
  expect(snapshot.now).toBe(tick)
  expect(snapshot.scene).toEqual(scene)
  await expect(page.locator('main')).toHaveAttribute('data-scene',scene.id)
  return snapshot
}
const coordinate=async(page:Page,axis:string)=>Number(await page.locator('main').getAttribute('data-'+axis))

test('isolated profiles, socket, walk, save, private storage and refresh',async({browser})=>{
  const sessions=await Promise.all([login(0),login(1),login(2)])
  for(const session of sessions)await client.rpc(session,'plaza_v1',{action:'reset'})
  const a=await browser.newPage(),b=await browser.newPage()
  const first=await visit(a,0),second=await visit(b,1)
  expect(first.scene).toEqual(second.scene)
  expect(second.checkpoint).toBeNull()
  await a.keyboard.down('w')
  await expect.poll(()=>coordinate(a,'z')).toBeLessThan(4.8)
  await a.keyboard.up('w')
  await a.getByRole('button',{name:'Save spot'}).click()
  await expect(a.locator('main')).toHaveAttribute('data-saved',String(tick))
  const saved=await coordinate(a,'z')
  await a.reload()
  await expect(a.getByText('Connected')).toBeVisible()
  expect(await coordinate(a,'z')).toBeCloseTo(saved,5)
  const owner=sessions[0].user_id
  for(const user of sessions.slice(1)){
    const raw=await client.readStorageObjects(user,{object_ids:[{collection:'test_visits',key:'plaza_v1',user_id:owner}]})
    expect(raw.objects).toHaveLength(0)
    const result=await client.rpc(user,'plaza_v1',{action:'read',userId:owner})
    expect((result.payload as Snapshot).checkpoint).toBeNull()
  }
  for(const invalid of [{position:scene.obstacles[0],scene:scene.id},{position:scene.spawn,scene:'other'}]){
    const code=await client.rpc(sessions[0],'plaza_v1',{action:'save',...invalid}).then(()=>200,e=>e.status)
    expect(code).toBe(400)
  }
  const current=(await client.rpc(sessions[0],'plaza_v1',{action:'read'})).payload as Snapshot
  expect(current.checkpoint?.position.z).toBeCloseTo(saved,5)
  writeFileSync('.local/test/before-restart.json',JSON.stringify(current.checkpoint))
  await a.close();await b.close()
})

test('touch movement, motion preference, dialog focus and recovery',async({browser})=>{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
  await client.rpc(await login(1),'plaza_v1',{action:'reset'})
  await visit(page,1)
  const main=page.locator('main')
  await expect(main).toHaveAttribute('data-motion','reduced')
  const session=await page.context().newCDPSession(page)
  const rect=(await page.getByLabel('Move up').boundingBox())!
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+22,y:rect.y+22}]})
  await expect.poll(()=>coordinate(page,'z')).toBeLessThan(5)
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.getByLabel('Settings').tap()
  await expect(page.getByLabel('Close')).toBeFocused()
  await page.getByLabel('Reduce motion').uncheck()
  await page.getByText('Return to plaza entrance').tap()
  expect(await coordinate(page,'z')).toBe(scene.spawn.z)
  await page.reload()
  await expect(main).toHaveAttribute('data-motion','full')
  await page.getByLabel('How to play').click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.close()
})

test('enter the café from the plaza with the keyboard',async({page})=>{
  await client.rpc(await login(2),'plaza_v1',{action:'reset'})
  await visit(page,2)
  // Release in the page on the first frame inside the doorway's width.
  // A host round trip can take several frames on software WebGL.
  await page.evaluate(()=>{
    const main=document.querySelector('main')!
    const observer=new MutationObserver(()=>{
      if(Number(main.dataset.x)<2.3)return
      window.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowRight'}))
      observer.disconnect()
    })
    observer.observe(main,{attributes:true,attributeFilter:['data-x']})
  })
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(()=>Number(document.querySelector('main')?.dataset.x)>=2.3)
  await page.keyboard.up('ArrowRight')
  expect(await coordinate(page,'x')).toBeLessThan(2.9)
  // Face the door again after walking east.
  await page.keyboard.down('ArrowLeft')
  await page.waitForFunction(()=>Math.abs(Number(document.querySelector('canvas')?.dataset.yaw))<.05)
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.down('ArrowUp')
  await expect(page.getByRole('heading',{name:'Bloom Café'})).toBeVisible({timeout:45000})
  await page.keyboard.up('ArrowUp')
  await expect(page.locator('canvas')).toHaveAttribute('data-model','d01_central')
  await page.screenshot({path:'.local/inside.png'})
})
test('text fallback without WebGL',async({page})=>{
  await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null})
  await page.goto('/#plaza')
  await expect(page.getByText(/Enable WebGL/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Save spot'})).toHaveCount(0)
})
