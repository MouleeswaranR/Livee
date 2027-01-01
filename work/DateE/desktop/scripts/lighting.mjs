/* global requestAnimationFrame, document, sessionStorage */
import {_electron} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../../',import.meta.url))
const compact=process.argv.includes('--compact')
const out=resolve(root,compact?'.local/lighting05/compact':'.local/lighting05')
const release=resolve(root,'desktop/release/lighting05/DateE-win32-x64')
mkdirSync(out,{recursive:true})
for(const tier of ['indirect.png']){
  const path='models/arcade/'+tier
  const source=readFileSync(resolve(root,'desktop-assets',path))
  for(const dir of [resolve(root,'dist'),resolve(release,'resources/app/web-dist')]){
    assert.ok(source.equals(readFileSync(resolve(dir,path))),tier+' mismatch in '+dir)
  }
}
delete process.env.ELECTRON_RUN_AS_NODE
const app=await _electron.launch({
  executablePath:resolve(release,'DateE.exe'),
  args:['--user-data-dir='+mkdtempSync(resolve(out,'profile-')),'--force-device-scale-factor=1','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'],
  env:{...process.env,DATEE_DESKTOP_ROUTE:'#walk/d01_central',DATEE_DESKTOP_PORT:'0',DATEE_DESKTOP_URL:''},
  timeout:120000
})
try{
  const page=await app.firstWindow({timeout:120000})
  page.setDefaultTimeout(180000)
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',msg=>{if(/Shader Error|WebGL: CONTEXT_LOST|INVALID_OPERATION|GL_INVALID|Shader compilation|WebGLProgram: Shader Error/.test(msg.text())){console.error(msg.text());errors.push(msg.text())}})
  await app.evaluate(({BrowserWindow},small)=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.webContents.setBackgroundThrottling(false)
    win.setContentSize(small?960:1280,small?540:720)
    win.setIgnoreMouseEvents(true)
    win.setOpacity(.01)
  },compact)
  await page.emulateMedia({reducedMotion:'reduce'})
  const canvas=page.locator('canvas[data-model=d01_central]')
  const button=name=>page.getByRole('button',{name,exact:true})
  const capture=async name=>{
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
    console.log(name,await canvas.evaluate(el=>[el.dataset.arcade,el.dataset.x,el.dataset.z,el.dataset.camYaw,el.dataset.openShop,el.width,el.height]))
    await page.screenshot({path:resolve(out,name+'.png')})
  }
  await canvas.waitFor()
  const where=()=>canvas.evaluate(el=>[el.dataset.x,el.dataset.z,el.dataset.camYaw])
  const mode=async id=>page.locator('canvas[data-lighting="'+id+'"]').waitFor()
  const lighting=page.getByLabel('Street lighting')
  const panel=button('Light and weather')
  async function toggle(label){
    await panel.click()
    await page.getByRole('checkbox',{name:label,exact:true}).click()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog',{name:'Central lighting'}).waitFor({state:'hidden'})
  }
  const cafe=process.argv.includes('--cafe')
  if(cafe){
    await page.evaluate(()=>sessionStorage.setItem('datee.walkEntry',JSON.stringify({x:2,z:-1.4,yaw:0})))
    await page.reload()
    await canvas.waitFor()
  }
  await button('Ultra').click()
  await page.locator('canvas[data-arcade]').waitFor()
  await mode('Dusk-bloom')
  console.log('GPU',await canvas.evaluate(el=>{
    const gl=el.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
    return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'
  }))
  if(cafe){
    assert.equal(Number((await where())[0]),2)
    await page.keyboard.down('ArrowUp')
    try{
      await page.waitForFunction(()=>Number(document.querySelector('canvas[data-model]')?.dataset.z)<-6.2)
    }finally{await page.keyboard.up('ArrowUp')}
    assert.ok(Number((await where())[2])===0)
  }
  const origin=await where()
  for(const period of ['Dusk','Dawn','Noon','Night']){
    await lighting.selectOption(period)
    await mode(period+'-bloom')
    await capture((cafe?'cafe-':'')+period)
    assert.deepEqual(await where(),origin)
  }
  if(!cafe){
    await toggle('Lamp bloom')
    await mode('Night-direct')
    await capture('no-bloom')
    await toggle('After rain')
    await mode('Night-wet')
    await capture('wet')
    await toggle('Screen reflections')
    await mode('Night-ssr')
    await capture('ssr')
    await toggle('Distance haze')
    await capture('clear')
    await panel.click()
    await capture('panel')
    assert.ok(await page.locator('.light-heading').evaluate(el=>el.getBoundingClientRect().bottom<=el.nextElementSibling.getBoundingClientRect().top))
    await button('Restore defaults').click()
    await button('Close lighting').click()
    await mode('Night-bloom')
  }else{
    await lighting.selectOption('Dawn')
    await toggle('Morning & evening sunbeams')
    await capture('cafe-no-shafts')
    await toggle('Close-up skin softness')
    await panel.click()
    await button('Preview portrait').click()
    await page.locator('canvas[data-portrait=visible]').waitFor()
    for(const t of ['Dawn','Noon','Dusk','Night']){
      await lighting.selectOption(t)
      await mode(t+'-bloom')
      await capture('portrait-'+t)
    }
    await button('Back to walk').click()
    await lighting.selectOption('Dawn')
  }
  await toggle('Optional effects')
  await mode((cafe?'Dawn':'Night')+'-direct')
  assert.deepEqual(await where(),origin)
  await capture((cafe?'cafe-':'')+'direct')
  await page.keyboard.down('ArrowUp')
  try{
    await page.waitForFunction(z=>Math.abs(Number(document.querySelector('canvas[data-model]')?.dataset.z)-Number(z))>.15,origin[1])
  }finally{await page.keyboard.up('ArrowUp')}
  console.log('Walked with effects off',await where())
  await button('Full').click()
  await page.locator('canvas[data-quality=full]:not([data-lighting])').waitFor()
  await button('Low graphics').click()
  await page.locator('canvas[data-quality=low]:not([data-lighting])').waitFor()
  assert.equal(await panel.count(),0)
  assert.deepEqual(errors,[])
  console.log('Four states, optional effects, navigation and fallback passed')
}finally{
  await app.evaluate(({app})=>app.exit(0)).catch(()=>{})
}
