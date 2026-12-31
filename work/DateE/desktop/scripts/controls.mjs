/* global document, localStorage, sessionStorage */
import {_electron} from 'playwright'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../../',import.meta.url))
const out=resolve(root,'.local/controls')
mkdirSync(out,{recursive:true})
delete process.env.ELECTRON_RUN_AS_NODE
const app=await _electron.launch({
  executablePath:resolve(root,'desktop/release',process.argv.includes('--graphics')?'graphics':'controls','DateE-win32-x64/DateE.exe'),
  args:['--user-data-dir='+resolve(out,'profile'),'--force-device-scale-factor=1','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'],
  env:{...process.env,DATEE_DESKTOP_ROUTE:'#walk/d01_central',DATEE_DESKTOP_PORT:'0',DATEE_DESKTOP_URL:''},
  timeout:120000
})
const page=await app.firstWindow({timeout:120000})
page.setDefaultTimeout(90000)
const canvas=page.locator('.world canvas')
const button=name=>page.getByRole('button',{name,exact:true})
const shot=async name=>{
  console.log(name,await canvas.evaluate(el=>({...el.dataset})))
  await page.screenshot({path:resolve(out,name+'.png')})
}
const ready=async id=>page.locator('canvas[data-model="'+id+'"]').waitFor()
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.webContents.setBackgroundThrottling(false)
    win.setContentSize(1280,720)
    win.setIgnoreMouseEvents(true)
    win.setOpacity(0.01)
  })
  await page.waitForURL('**/#walk/d01_central')
  await ready('d01_central')
  await page.waitForFunction(()=>localStorage.getItem('datee.publicWalk.v1'))
  await shot('plaza')
  await button('Controls').click()
  console.log('Dialog open')
  await button('Rebind Forward').click({timeout:15000})
  await page.keyboard.press('i')
  console.log('Rebound',await page.evaluate(()=>localStorage.getItem('datee.walkKeys.v1')))
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({state:'hidden'})
  await page.reload()
  await ready('d01_central')
  console.log('Restored after reload')
  await page.keyboard.down('i')
  await page.waitForFunction(()=>+document.querySelector('canvas[data-x]').dataset.z<5.1)
  await page.keyboard.up('i')
  await page.keyboard.press('Escape')
  await button('Restore defaults').click()
  await button('Close controls').click()
  console.log('Escape and movement passed')
  await page.keyboard.press('-')
  await page.waitForFunction(()=>+localStorage.getItem('datee.walkZoom')>1)
  await page.mouse.move(580,380)
  await page.mouse.wheel(0,-240)
  await page.waitForFunction(()=>+localStorage.getItem('datee.walkZoom')<1.1)
  // Exercise each side independently via the existing plaza arch handoff.
  for(const x of [-.35,6.36]){
    await page.evaluate(x=>sessionStorage.setItem('datee.walkEntry',JSON.stringify({x,z:1,yaw:Math.PI})),x)
    await page.reload()
    await ready('d01_central')
    await page.waitForFunction(()=>+document.querySelector('canvas[data-x]').dataset.cameraDistance<3.2)
    await shot(x<0?'west':'east')
    await page.mouse.move(270,330)
    await page.mouse.down()
    await page.mouse.move(794,330,{steps:5})
    await page.mouse.up()
    await page.waitForFunction(()=>+document.querySelector('canvas[data-x]').dataset.cameraDistance>4)
    await page.keyboard.down('w')
    await page.waitForFunction(()=>+document.querySelector('canvas[data-x]').dataset.z< -2.15)
    await page.keyboard.up('w')
    await shot(x<0?'west-walk':'east-walk')
    await page.keyboard.down('w')
    await page.waitForFunction(()=>+document.querySelector('canvas[data-x]').dataset.z< -2.28)
    await page.waitForTimeout(400)
    await page.keyboard.up('w')
    assert.ok(Number(await canvas.getAttribute('data-z'))>=-2.48)
    await page.mouse.move(794,330)
    await page.mouse.down()
    await page.mouse.move(270,330,{steps:4})
    await page.mouse.up()
    await page.waitForFunction(()=>+document.querySelector('canvas[data-x]').dataset.cameraDistance<1.2)
    await shot(x<0?'west-wall':'east-wall')
  }
  await page.reload()
  await ready('d01_central')
  const menu=page.getByLabel('Walk to a place')
  await menu.selectOption('Bloom Café')
  await page.getByRole('status').filter({hasText:'Bloom Café'}).waitFor()
  await page.keyboard.down('w')
  await page.getByRole('link',{name:'Meet at Bloom Café'}).waitFor()
  await page.keyboard.up('w')
  await shot('cafe')
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('datee.publicWalk.v1')).id==='d01_central')
  const travel=page.getByLabel('Travel to district')
  for(const [id,action] of [['d02_residential','Return to safe spot'],['d03_entertainment','Retry']]){
    const match=new RegExp(id+'[.\\w-]*\\.(glb|bin)$')
    const fail=r=>r.fulfill({status:503,body:'test outage'})
    await page.route(match,fail)
    await travel.selectOption(id)
    await button(action).waitFor()
    await page.unroute(match,fail)
    await button(action).click()
    await ready(action==='Retry'?id:'d01_central')
    await shot(id+'-recovered')
  }
  await travel.selectOption('d11_community')
  await ready('d11_community')
  if(await button('Low graphics').getAttribute('aria-pressed')!=='true')await button('Low graphics').click()
  await menu.selectOption('Cloud Castle')
  for(const id of ['d04_nature','d12_fantasy']){
    await page.locator('canvas[data-model="'+id+'"]').waitFor({timeout:180000})
    const list=(await canvas.getAttribute('data-districts')).split(',')
    assert.equal(new Set(list).size,list.length)
    await shot(id)
  }
  assert.deepEqual(errors.filter(e=>!e.includes('503')&&!e.includes('d02_residential')&&!e.includes('d03_entertainment')),[])
  console.log('Desktop walk checks passed')
}catch(error){
  console.error(error,errors,await canvas.evaluate(el=>({...el.dataset})).catch(()=>null))
  await page.screenshot({path:resolve(out,'failure.png'),timeout:6000}).catch(()=>{})
  throw error
}finally{await app.close()}

