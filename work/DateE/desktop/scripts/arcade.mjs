/* global requestAnimationFrame, performance */
import {_electron} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../../',import.meta.url))
const out=resolve(root,'.local/arcade')
const release=resolve(root,'desktop/release/arcade03/DateE-win32-x64')
mkdirSync(out,{recursive:true})
for(const tier of ['close','middle','distant']){
  const path='models/arcade/'+tier+'.glb'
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
  page.setDefaultTimeout(120000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(/THREE.WebGLProgram: Shader Error|WebGL: CONTEXT_LOST/.test(msg.text()))errors.push(msg.text())})
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.webContents.setBackgroundThrottling(false)
    win.setContentSize(1280,720)
    win.setIgnoreMouseEvents(true)
    win.setOpacity(.01)
  })
  await page.emulateMedia({reducedMotion:'reduce'})
  const canvas=page.locator('canvas[data-model=d01_central]')
  const button=name=>page.getByRole('button',{name,exact:true})
  const capture=async name=>{
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
    console.log(name,await canvas.evaluate(el=>[el.dataset.arcade,el.dataset.x,el.dataset.z,el.dataset.camYaw,el.dataset.openShop,el.width,el.height]))
    await page.screenshot({path:resolve(out,name+'.png')})
  }
  await canvas.waitFor()
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/models/arcade/'))),false)
  console.log('Full ready')
  await button('Ultra').click()
  await page.locator('canvas[data-arcade=distant]').waitFor()
  const menu=page.getByLabel('Walk to a place')
  for(const [id,label,x] of [['Posy','Posy Florist',14],['Hearth','Hearth Bakery',24],['Folio','Folio Books',34]]){
    console.log('Walking to',label)
    await menu.selectOption(label)
    await page.getByRole('button',{name:'Stop walking'}).waitFor({state:'hidden',timeout:150000})
    await canvas.waitFor()
    await capture(id+'-arrival')
    assert.ok(Math.abs(Number(await canvas.getAttribute('data-x'))-x)<.01,'did not reach '+label)
    assert.ok(Math.abs(Number(await canvas.getAttribute('data-z'))+35.9)<.01)
    await page.locator('canvas[data-arcade=close][data-open-shop='+id+']').waitFor()
    await capture(id)
  }
  const tiers=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/models/arcade/')).map(r=>r.name.split('/').pop()))
  assert.deepEqual([...new Set(tiers)].sort(),['close.glb','distant.glb','middle.glb'])
  await button('Full').click()
  await page.locator('canvas[data-quality=full]:not([data-arcade])').waitFor()
  await capture('Full')
  await button('Low graphics').click()
  await page.locator('canvas[data-quality=low]:not([data-arcade])').waitFor()
  assert.deepEqual(errors,[])
  console.log('Three arcade levels, guided walks, door swings and preset fallback passed')
}finally{
  // The isolated, synthetic profile needs no save prompts or quit handlers.
  await app.evaluate(({app})=>app.exit(0)).catch(()=>{})
}
