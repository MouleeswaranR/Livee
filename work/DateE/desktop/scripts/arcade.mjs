/* global requestAnimationFrame, performance, document, sessionStorage */
import {_electron} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../../',import.meta.url))
const compact=process.argv.includes('--compact')
const out=resolve(root,compact?'.local/arcade04/compact':'.local/arcade04')
const release=resolve(root,'desktop/release/arcade04/DateE-win32-x64')
mkdirSync(out,{recursive:true})
const levels=['close.glb','middle.glb','distant.glb']
const maps=['paving','plaster','tile','stucco'].flatMap(name=>['color','normal','arm'].map(k=>name+'-'+k+'.png'))
for(const tier of [...levels,...maps,'indirect.png']){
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
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(/THREE.WebGLProgram: Shader Error|WebGL: CONTEXT_LOST/.test(msg.text()))errors.push(msg.text())})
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
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/models/arcade/'))),false)
  console.log('Full ready')
  if(!process.argv.includes('--doors-only')){
    await button('Ultra').click()
    await page.locator('canvas[data-arcade=distant]').waitFor()
    await capture('distant')
    const lighting=page.getByLabel('Street lighting')
    await lighting.selectOption('Noon')
    if(compact){
      await page.locator('canvas[data-arcade]').focus()
      for(let i=0;i<4;i++)await page.keyboard.press('-')
    }
    const menu=page.getByLabel('Walk to a place')
    for(const [id,label,x] of [['Posy','Posy Florist',14],['Hearth','Hearth Bakery',24],['Folio','Folio Books',34]]){
      console.log('Walking to',label)
      await menu.selectOption(label)
      if(id==='Posy'){
        await page.locator('canvas[data-arcade=middle]').waitFor()
        await capture('middle')
        await page.waitForFunction(()=>Number(document.querySelector('canvas[data-arcade]')?.dataset.z)<-20)
        await capture('approach')
        if(compact){
          await capture('roof')
          for(let i=0;i<4;i++)await page.keyboard.press('=')
        }
      }
      await page.getByRole('button',{name:'Stop walking'}).waitFor({state:'hidden',timeout:240000})
      await canvas.waitFor()
      await capture(id+'-arrival')
      assert.ok(Math.abs(Number(await canvas.getAttribute('data-x'))-x)<.01,'did not reach '+label)
      assert.ok(Math.abs(Number(await canvas.getAttribute('data-z'))+35.9)<.01)
      await page.locator('canvas[data-arcade=close][data-open-shop='+id+']').waitFor()
      await capture(id)
      if(id==='Posy'){
        await lighting.selectOption('Night')
        await capture('Posy-night')
        await lighting.selectOption('Noon')
      }
    }
    const tiers=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/models/arcade/')).map(r=>r.name.split('/').pop()))
    assert.deepEqual([...new Set(tiers)].sort(),[...levels,...maps,'indirect.png'].sort())
    await button('Full').click()
    await page.locator('canvas[data-quality=full]:not([data-arcade])').waitFor()
  }
  await capture('Full')
  await button('Low graphics').click()
  await page.locator('canvas[data-quality=low]:not([data-arcade])').waitFor()
  // Use the normal public walk handoff to exercise each pair of live doors.
  // The guest starts two metres outside the facade, clear of the swinging leaf.
  for(const [id,x,z,yaw,front] of [['rose_bakery',-14.5,-16,-.22,4.18],['folio_tea',16.5,-15,.18,3.96]]){
    const entry={x:x+Math.sin(yaw)*(front+2),z:z+Math.cos(yaw)*(front+2),yaw}
    await page.evaluate(p=>sessionStorage.setItem('datee.walkEntry',JSON.stringify(p)),entry)
    await page.reload()
    const open=page.locator('canvas[data-open-shop-door="'+id+'"]')
    await open.waitFor()
    await page.getByRole('button',{name:/door \(E\)/}).waitFor()
    console.log('Approached',id,'in Low')
    await page.keyboard.down('e')
    await page.locator('canvas[data-open-shop-door=""]').waitFor()
    await page.keyboard.down('e')
    await page.keyboard.up('e')
    assert.equal(await canvas.getAttribute('data-open-shop-door'),'')
    await page.getByRole('button',{name:/door \(E\)/}).click()
    await open.waitFor()
    console.log('Door control passed',id)
  }
  assert.deepEqual(errors,[])
  console.log(process.argv.includes('--doors-only')?'Full to Low and both shop door controls passed':
    'Three arcade levels, guided walks, door swings and preset fallback passed')
}finally{
  // The isolated, synthetic profile needs no save prompts or quit handlers.
  await app.evaluate(({app})=>app.exit(0)).catch(()=>{})
}
