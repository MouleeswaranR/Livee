/* global window -- used only by code injected into the Electron renderer */
import { _electron } from 'playwright'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../../', import.meta.url))
const original = process.argv.includes('--original')
const outlook = process.argv.includes('--outlook')
const folder = resolve(root,original ? '.local/desktop00-original' : 'desktop/release/graphics')
const build = readdirSync(resolve(folder,'DateE-win32-x64/resources/app/web-dist/assets'))
  .find(name=>/^CityWalk-.*\.js$/.test(name))
assert.ok(build,'Missing packaged city walk')
const out = resolve(root, '.local', original ? 'before' : outlook ? 'bloom-lookout' : 'after')
mkdirSync(out,{recursive:true})
delete process.env.ELECTRON_RUN_AS_NODE
const app = await _electron.launch({
  executablePath:resolve(folder,'DateE-win32-x64/DateE.exe'),
  args:['--user-data-dir='+resolve(out,'profile'), '--force-device-scale-factor=1',
    ...(process.argv.includes('--software') ? ['--software-gl'] : [])],
  env:{...process.env,DATEE_DESKTOP_ROUTE:'#walk/d01_central',DATEE_DESKTOP_PORT:'0',DATEE_DESKTOP_URL:''},
  timeout:90000
})
try {
  const page = await app.firstWindow({timeout:90000})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',event=>{
    if(/Texture marked for update but no image data found|THREE.WebGLProgram: Shader Error/.test(event.text()))errors.push(event.text())
  })
  page.setDefaultTimeout(90000)
  await page.waitForURL('**/#walk/d01_central')
  page.on('pageerror',err=>console.error(err.message))
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setContentSize(1280,720)
    // Keep samples comparable if the automated window is briefly covered.
    win.webContents.setBackgroundThrottling(false)
  })
  // Instrument actual WebGL submissions including instancing and shadow passes.
  // Only loaded by the external benchmark. No profiling hooks in shipping code.
  await page.addInitScript(()=>{
    let calls=0, triangles=0, last=0
    const proto=window.WebGL2RenderingContext.prototype
    for(const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const draw=proto[method]
      proto[method]=function(...args){
        if(this.canvas.isConnected){
          calls++
          if(args[0]===this.TRIANGLES)triangles+=args[method.includes('Elements')?1:2]/3*(method.endsWith('Instanced')?args.at(-1):1)
        }
        return draw.apply(this,args)
      }
    }
    window.samples=[]
    function frame(now){
      const canvas=window.document.querySelector('canvas[data-model]')
      if(canvas && calls && last){
        const {x,z,camYaw,adaptive}=canvas.dataset
        window.samples.push({ms:now-last,calls,triangles,x:+x,z:+z,yaw:+camYaw,adaptive,width:canvas.width,height:canvas.height})
      }
      last=now
      calls=triangles=0
      window.requestAnimationFrame(frame)
    }
    window.requestAnimationFrame(frame)
  })
  for(const low of [true,false]){
    const name=low?'low':'full'
    await page.reload()
    const toggle=page.getByRole('button',{name:'Low graphics'})
    if((await toggle.getAttribute('aria-pressed')==='true')!==low)await toggle.click()
    await page.waitForFunction(()=>window.document.querySelector('canvas[data-model="d01_central"]') && window.samples.length>=8)
    const renderer=await page.evaluate(()=>{
      const gl=window.document.querySelector('canvas').getContext('webgl2')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      return gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
    })
    async function shot(label){
      await page.screenshot({path:resolve(out,name+'-'+label+'.png')})
    }
    if(!original){
      await page.getByRole('button',{name:'Map',exact:true}).click()
      await page.getByLabel('Map destination').selectOption('Market Hall')
      await page.getByRole('dialog').getByRole('checkbox').check()
      await page.waitForFunction(()=>window.document.querySelector('dialog polyline')?.getAttribute('points')?.length>10)
      await shot('map')
      await page.keyboard.press('Escape')
      for(const hour of ['Noon','Night','Dawn','Dusk']){
        await page.getByLabel('Street lighting').selectOption(hour)
        await page.evaluate(()=>new Promise(done=>window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>done(true)))))
        await shot(hour)
      }
    }
    await shot('spawn')
    await page.evaluate(()=>{window.samples=[]})
    await page.getByLabel('Walk to a place').selectOption({label:'Bloom Café'})
    await page.getByRole('status').filter({hasText:'Bloom Café'}).waitFor()
    await page.waitForFunction(()=>Math.abs(+window.document.querySelector('canvas').dataset.camYaw)<.02)
    await shot('door')
    await page.keyboard.down('w')
    try {
      await page.waitForFunction(()=>+window.document.querySelector('canvas').dataset.z < -5.65)
    } finally {await page.keyboard.up('w')}
    await page.locator('a[href="#matches"]').waitFor()
    await shot('inside')
    const samples=await page.evaluate(()=>window.samples)
    const times=samples.map(s=>s.ms).sort((a,b)=>a-b)
    const summary={name,build,renderer,frames:times.length,medianMs:times[Math.floor(times.length*.5)],
      p95Ms:times[Math.floor(times.length*.95)],end:samples.at(-1)}
    console.log(summary)
    writeFileSync(resolve(out,name+'.json'),JSON.stringify({summary,samples},null,2))
    assert.ok(samples.length>5 && summary.end.z < -4 && summary.end.triangles>0)
    if(outlook){
      const turn=async dx=>{
        await page.mouse.move(335,365)
        await page.mouse.down()
        await page.mouse.move(335+dx,365,{steps:8})
        await page.mouse.up()
      }
      await turn(524)
      await page.waitForFunction(()=>Math.cos(+window.document.querySelector('canvas').dataset.camYaw)<-.999)
      await shot('outside')
      await page.keyboard.down('w')
      try{
        await page.waitForFunction(()=>+window.document.querySelector('canvas').dataset.z > -2)
      }finally{await page.keyboard.up('w')}
      await page.locator('a[href="#matches"]').waitFor({state:'hidden'})
      await shot('exit')
    }
  }
  if(!original)assert.deepEqual([...new Set(errors)],[])
}finally{await app.close()}
