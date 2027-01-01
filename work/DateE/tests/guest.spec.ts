import {joinForStudio} from './studioPilot'
import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {Client} from '@heroiclabs/nakama-js'
import {issue} from '../infra/pass.mjs'
const client=new Client('datee-local','127.0.0.1','17350',false)

async function choose(page:Page,settings:Record<string,string>){
  for(const [label,value] of Object.entries(settings))await page.getByRole('combobox',{name:label,exact:true}).selectOption({label:value})
}
async function retained(page:Page,settings:Record<string,string>){
  for(const [label,value] of Object.entries(settings)){
    const box=page.getByRole('combobox',{name:label,exact:true})
    await expect(box.locator('option:checked')).toHaveText(value)
  }
}
test('guest can explore the city, pilot drafts persist, export is opt-in and room is walkable',async({page})=>{
  await page.goto('/')
  await page.getByRole('link',{name:'Continue as a guest'}).click()
  await page.getByRole('link',{name:'Explore the city'}).click()
  await expect(page.locator('canvas[data-ready=true]')).toBeVisible()
  await page.getByLabel('Back to DateE').click()
  await expect(page.getByRole('link',{name:'Explore the city'})).toBeVisible()
  await joinForStudio(page)
  await page.getByLabel('DateE home').click()
  await page.getByText('Create character').click()
  const avatar={Face:'Oval',Complexion:'Umber',Height:'Tall',Build:'Broad',Hair:'Curls',Outfit:'Ocean',Accessory:'Glasses'}
  await choose(page,avatar)
  await page.evaluate(()=>{localStorage.setItem('private-photo','sensitive.jpg');localStorage.setItem('intent','not-shared')})
  await page.reload()
  await retained(page,avatar)
  for(const card of [false,true]){
    if(card){
      await page.getByLabel('Include a personality card').check()
      await page.getByLabel('Personality',{exact:true}).selectOption({label:'Creative spirit'})
    }
    const download=page.waitForEvent('download')
    await page.getByText(card?'Export card':'Export avatar').click()
    const raw=readFileSync(await (await download).path(),'utf8')
    expect(raw).toContain('<svg')
    expect(raw.includes('Creative spirit')).toBe(card)
    expect(raw).not.toMatch(/sensitive.jpg|not-shared|<image|script|datee-device/)
  }
  await page.getByText('Design my apartment').click()
  const room={Profession:'Astronomer',View:'Skyline',Style:'Sage',Shelf:'Films',Pet:'Cat',Weather:'Snow',Rug:'Lagoon',Decor:'Lamp'}
  await choose(page,room)
  await page.reload()
  await retained(page,room)
  await expect(page.getByText(/Preview home 001 of 200/)).toBeVisible()
  await page.getByText('Walk inside').click()
  const canvas=page.locator('canvas[data-ready=true]')
  await expect(canvas).toBeVisible()
  await page.keyboard.down('w')
  await expect.poll(async()=>Number(await canvas.getAttribute('data-z'))).toBeLessThan(1.9)
  await page.keyboard.up('w')
  await page.screenshot({path:'.local/tour.png'})
  await page.getByText('Back to decorating').click()
  await retained(page,room)
})
test('first visit to shareable preview in two minutes, separate mobile profile, low data',async({browser,page})=>{
  const start=Date.now()
  await joinForStudio(page)
  await page.getByLabel('DateE home').click()
  await page.getByText('Plan a dream date').click()
  await choose(page,{Venue:'Secret Garden',Weather:'Light rain',Time:'Night',Activity:'Take a walk',Mood:'Quiet'})
  await page.getByText('Create preview').click()
  const link=await page.getByLabel('Public preview link').inputValue()
  expect(new URL(link).hash).toBe('#preview/11233')
  expect(Date.now()-start).toBeLessThan(120000)
  console.log('Automated preview creation ms',Date.now()-start)
  const other=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  await other.goto(link)
  await expect(other.getByRole('article')).toContainText('Secret Garden')
  await expect(other.getByRole('article')).toContainText('Take a walk')
  await other.getByText('Low data').tap()
  await expect(other.getByText('Full view')).toBeVisible()
  const fetched:string[]=[]
  other.on('request',r=>fetched.push(r.url()))
  await other.reload()
  await expect(other.getByRole('article')).toContainText('Night · Light rain')
  expect(fetched.some(url=>url.includes('sunset.webp')||url.includes('/geometry.ts'))).toBe(false)
  await other.goto('/#apartment')
  await expect(other.getByRole('heading',{name:'Sign in to unlock this'})).toBeVisible()
  await joinForStudio(other)
  await other.goto('/#apartment')
  await expect(other.getByText(/Walking requires/)).toBeVisible()
  await expect(other.getByLabel('Profession')).toHaveValue('0')
  await other.goto('/#preview/11233&note=private')
  await expect(other.getByText(/preview is unavailable/)).toBeVisible()
  await other.close()
})

test('pilot membership and sealed garden note are checked by the server on each read',async({browser})=>{
  const sender=await browser.newPage(),recipient=await browser.newPage(),third=await browser.newPage()
  const devices=[randomUUID(),randomUUID(),randomUUID()]
  const sessions=await Promise.all(devices.map(d=>client.authenticateDevice(d)))
  const rpc=(i:number,input:object)=>client.rpc(sessions[i],'garden_v1',input)
  const denied=async(p:Promise<unknown>)=>expect(await p.then(()=>200,e=>e.status)).toBe(403)
  await denied(client.rpc(sessions[2],'issue_v1',{}))
  await denied(rpc(2,{action:'join',adult:true,code:randomUUID(),intent:'Dating'}))
  await denied(rpc(2,{action:'seal',to:sessions[1].user_id,message:'sample',plan:'10000'}))
  const passes=[await issue('test'),await issue('test'),await issue('test')]
  await denied(rpc(0,{action:'join',adult:false,code:passes[0],intent:'Both'}))
  for(const [i,page] of [sender,recipient,third].entries()){
    await page.addInitScript(d=>localStorage.setItem('datee-device-17350',d),devices[i])
    await page.goto('/')
    await page.getByRole('tab',{name:'Pilot pass'}).click()
    if(i===2)await denied(rpc(i,{action:'join',adult:true,code:passes[0],intent:'Both'}))
    await page.getByLabel('Adult pilot pass').fill(passes[i])
    await page.getByLabel('I am 18 or older.').check()
    await page.getByRole('button',{name:'Join the pilot'}).click()
    await expect(page.getByLabel('Your invitation ID')).toHaveValue(sessions[i].user_id!)
  }
  const target=sessions[1].user_id!
  const note='Meet at the pink magnolia.'
  await sender.getByRole('link',{name:'Dream date',exact:true}).click()
  await sender.getByText('Make a private Secret Garden invitation').click()
  await sender.getByLabel('Recipient invitation ID').fill(target)
  await sender.getByLabel('Private message').fill(note)
  await sender.getByText('Create preview').click()
  const preview=await sender.getByLabel('Public preview link').inputValue()
  expect(new URL(preview).hash).toBe('#preview/10000')
  await sender.getByText('Seal invitation').click()
  const url=await sender.getByLabel('Private invitation link').inputValue()
  const id=new URL(url).hash.split('/')[1]
  await third.goto(preview)
  await expect(third.getByText('A date for two')).toBeVisible()
  await expect(third.getByText(note)).toHaveCount(0)
  await third.goto(url)
  await expect(third.getByText(/unavailable or has expired/)).toBeVisible()
  await denied(rpc(2,{action:'open',id}))
  await denied(rpc(0,{action:'open',id}))
  await denied(rpc(1,{action:'revoke',id}))
  // The public storage API addresses system-owned records by omitting user_id.
  const raw=await client.readStorageObjects(sessions[2],{object_ids:[{collection:'garden_v1',key:'note-'+id}]})
  expect(raw.objects).toHaveLength(0)
  await recipient.goto(url)
  await expect(recipient.getByText('Open note')).toBeVisible()
  expect((await rpc(1,{action:'inspect',id})).payload).not.toHaveProperty('message')
  await recipient.getByText('Open note').click()
  await expect(recipient.getByText(note)).toBeVisible()
  await sender.getByText('Manage invitation').click()
  await sender.getByText('Revoke invitation').click()
  await expect(recipient.getByText(note)).toHaveCount(0)
  await denied(rpc(1,{action:'open',id}))
  await recipient.reload()
  await expect(recipient.getByText(/unavailable or has expired/)).toBeVisible()
  const another=(await rpc(0,{action:'seal',to:target,message:note,plan:'10000'})).payload as {id:string}
  await rpc(1,{action:'decline',id:another.id})
  await denied(rpc(1,{action:'open',id:another.id}))
  await Promise.all([sender.close(),recipient.close(),third.close()])
})
