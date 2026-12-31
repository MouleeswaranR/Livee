/* global window, document, performance, WebGL2RenderingContext, PerformanceObserver, requestAnimationFrame */
import {preview} from 'vite'
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const out=resolve('.local/city-measures')
mkdirSync(out,{recursive:true})
const build=resolve('.local/city-hosted')
assert.match(readFileSync(resolve(build,'_headers'),'utf8'),/\/assets\/\*\s+Cache-Control: public, max-age=31536000, immutable/)
const worker=readFileSync(resolve(build,'sw.js'),'utf8')
const assets=resolve(build,'assets/city')
const packed=new Map()
for(const name of readdirSync(assets)){
  const bytes=readFileSync(resolve(assets,name))
  const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16)
  assert.ok(name.includes('-'+hash+'.'),name)
  assert.ok(!worker.includes(name),name)
  if(name.endsWith('.bin'))packed.set(name.split('-')[0]+'.glb',bytes)
}
for(const folder of ['districts','experiences']){
  const models=resolve(build,'models',folder)
  for(const name of readdirSync(models)){
    if(!/^(d\d\d_|fantasy_).*\.glb$/.test(name))continue
    assert.ok(packed.has(name),name)
    assert.ok(gunzipSync(packed.get(name)).equals(readFileSync(resolve(models,name))),name)
  }
}
const server=await preview({configFile:false,root:resolve('web'),build:{outDir:build},
  plugins:[{name:'local-cache-headers',configurePreviewServer(server){
    server.middlewares.use('/assets',(_req,res,next)=>{
      res.setHeader('Cache-Control','public, max-age=31536000, immutable')
      next()
    })
  }}],
  preview:{host:'127.0.0.1',port:5198,strictPort:true}})
const browser=await chromium.launch({channel:'chrome'})
try{
  const full=await browser.newContext({viewport:{width:1280,height:720}})
  for(const mode of ['full','warm','low']){
    const low=mode==='low'
    const page=low?await browser.newPage({viewport:{width:1280,height:720}}):await full.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
    page.on('console',m=>{if(/Shader Error|Texture marked for update but no image/.test(m.text()))errors.push(m.text())})
    await page.addInitScript(low=>{
      window.localStorage.streetQuality=low?'low':'full'
      const data=window.walk={frames:[],tasks:[],links:0,starts:[],draws:0,triangles:0}
      const proto=WebGL2RenderingContext.prototype
      for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
        const draw=proto[method]
        proto[method]=function(...args){
          data.draws++
          const instances=method.endsWith('Instanced')?args.at(-1):1
          if(args[0]===this.TRIANGLES)data.triangles+=args[method.includes('Arrays')?2:1]*instances/3
          return draw.apply(this,args)
        }
      }
      const link=proto.linkProgram
      proto.linkProgram=function(program){data.links++;return link.call(this,program)}
      let prev=0
      function frame(t){
        const c=document.querySelector('canvas')
        if(c?.dataset.model&&!data.ready)data.ready=Math.round(performance.now())
        if(prev)data.frames.push([Math.round(t),+(t-prev).toFixed(1),c?.dataset.model,+c?.dataset.x,+c?.dataset.z,c?.dataset.adaptive,data.links,data.draws,data.triangles])
        data.links=data.draws=data.triangles=0;prev=t
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
      new PerformanceObserver(items=>{for(const e of items.getEntries())data.tasks.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})
    },low)
    page.setDefaultTimeout(90000)
    await page.goto('http://127.0.0.1:5198/#walk/d11_community',{waitUntil:'domcontentloaded'})
    await page.waitForSelector('canvas[data-model=d11_community]')
    await page.waitForTimeout(2500)
    async function capture(label){
      const stats=await page.evaluate(label=>{
        const d=window.walk
        const resources=performance.getEntriesByType('resource')
        const net=resources.map(r=>[new URL(r.name).pathname,Math.round(r.responseEnd),r.transferSize])
        const start=d.starts.at(-1)?.[1]??0
        d.starts.push([label,Math.round(performance.now())])
        const frames=d.frames.filter(row=>row[0]>Math.max(start,d.ready+100)).map(r=>r[1]).sort((a,b)=>a-b)
        const gl=document.querySelector('canvas').getContext('webgl2')
        const ext=gl.getExtension('WEBGL_debug_renderer_info')
        const last=d.frames.findLast(row=>row[7]>0)
        const summary={label,ready:d.ready,bytes:net.reduce((total,r)=>total+r[2],0),draws:last?.[7],triangles:last?.[8],median:frames[Math.floor(frames.length/2)],
          worstFrame:frames.at(-1),worstTask:Math.max(0,...d.tasks.filter(r=>r[0]>=start).map(r=>r[1])),adaptive:d.frames.at(-1)?.[5]}
        return {...d,summary,net,renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)}
      },label)
      console.log(mode,JSON.stringify(stats.summary))
      writeFileSync(resolve(out,mode+'-'+label+'.json'),JSON.stringify({...stats,errors}))
      await page.screenshot({path:resolve(out,mode+'-'+label+'.png')})
      assert.ok(stats.net.some(([path])=>path.startsWith('/assets/city/d11_community-')))
      assert.ok(!stats.net.some(([path])=>path.endsWith('/d11_community.glb')))
      assert.ok(!stats.net.some(([path])=>path.includes('d01_central.')||path.includes('/d01_central-')))
      assert.deepEqual(errors,[])
    }
    await capture('spawn')
    await page.getByLabel('Walk to a place').selectOption({label:'Post Office'})
    await page.getByRole('status').filter({hasText:'Post Office'}).waitFor()
    await capture('post')
    await page.getByLabel('Walk to a place').selectOption({label:'Cloud Castle'})
    await page.waitForSelector('canvas[data-model=d04_nature]')
    await page.waitForTimeout(700)
    await capture('edge')
    await page.close()
  }
  await full.close()
  const fallback=await browser.newPage({viewport:{width:800,height:600}})
  await fallback.route('**/assets/city/d11_community-*.bin',route=>route.fulfill({body:'incomplete'}))
  const original=fallback.waitForResponse(r=>r.url().endsWith('/models/districts/d11_community.glb')&&r.ok(),{timeout:90000})
  await fallback.goto('http://127.0.0.1:5198/#walk/d11_community')
  await Promise.all([original,fallback.waitForSelector('canvas[data-model=d11_community]',{timeout:90000})])
  console.log('Community recovered from a corrupt compressed model')
  await fallback.close()
}finally{
  await browser.close()
  await server.close()
}
