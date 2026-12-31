/* global requestAnimationFrame, performance, localStorage */
import { _electron } from 'playwright'
import { createServer } from 'vite'
import { readFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../../',import.meta.url))
process.chdir(root)
const release=resolve(root,'desktop/release/graphics/DateE-win32-x64')
const out=resolve(root,'.local/ultra-check')
mkdirSync(out,{recursive:true})
const files=['interiors/bloom_cafe_ultra.glb','districts/plaza_surroundings_ultra.glb',
  ...['oak','sakura'].flatMap(id=>['vegetation/hero_'+id+'_ultra.glb','vegetation/hero_'+id+'_sprigs.json'])]
const server=await createServer({server:{host:'127.0.0.1',port:5176,strictPort:false}})
try{
  await server.listen()
  for(const file of files){
    const path='models/'+file
    const source=readFileSync(resolve(root,file.startsWith('vegetation/')?'web/public':'desktop-assets',path))
    if(file.endsWith('.glb'))assert.equal(source.toString('ascii',0,4),'glTF')
    else assert.ok(JSON.parse(source).sprigs.length>0)
    const response=await fetch(new URL(path,server.resolvedUrls.local[0]))
    assert.ok(response.ok&&source.equals(new Uint8Array(await response.arrayBuffer())),file+' dev')
    for(const dir of ['dist',resolve(release,'resources/app/web-dist')]){
      assert.ok(source.equals(readFileSync(resolve(dir,path))),file+' '+dir)
    }
    console.log('Verified source, development, distribution and package:',file,source.length)
  }
}finally{await server.close()}

delete process.env.ELECTRON_RUN_AS_NODE
const app=await _electron.launch({
  executablePath:resolve(release,'DateE.exe'),
  args:['--user-data-dir='+mkdtempSync(resolve(out,'profile-')),'--force-device-scale-factor=1','--disable-backgrounding-occluded-windows'],
  env:{...process.env,DATEE_DESKTOP_ROUTE:'#walk/d01_central',DATEE_DESKTOP_PORT:'0',DATEE_DESKTOP_URL:''},
  timeout:120000
})
try{
  const page=await app.firstWindow({timeout:120000})
  page.setDefaultTimeout(90000)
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
  const canvas=page.locator('canvas[data-model="d01_central"]')
  await canvas.waitFor()
  await page.getByRole('button',{name:'Ultra',exact:true}).click()
  const ready=()=>page.locator('canvas[data-quality="ultra"][data-ultra-surroundings="ready"]').waitFor()
  await ready()
  assert.equal(await page.evaluate(()=>localStorage.streetQuality),'ultra')
  await page.reload()
  await ready()
  await page.waitForFunction(paths=>paths.every(p=>performance.getEntriesByType('resource')
    .some(entry=>entry.name.endsWith('/models/'+p)&&entry.decodedBodySize>0)),files)
  await page.waitForFunction(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  console.log('Ultra loaded after reload',await canvas.evaluate(el=>({...el.dataset})))
  await page.screenshot({path:resolve(out,'central-ultra.png')})
  await page.getByRole('button',{name:'Full',exact:true}).click()
  await page.locator('canvas[data-quality="full"]:not([data-ultra-surroundings])').waitFor()
  await page.getByRole('button',{name:'Low graphics'}).click()
  await page.locator('canvas[data-quality="low"]').waitFor()
  assert.deepEqual(errors,[])
  console.log('Packaged Ultra, Full and Low passed')
}finally{await app.close()}

