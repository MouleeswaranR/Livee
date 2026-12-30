// Run from work/DateE with the local game on port 5173.
import {chromium} from '@playwright/test'
import {mkdir,writeFile} from 'node:fs/promises'
import {districts} from '../shared/streets.ts'
import {venues} from '../shared/promenade.ts'
const out='.local/sunbeam'
const url='http://127.0.0.1:5173/#walk/'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const cards=[]
try{
  const faults=[]
  for(const d of [districts[10],...districts.filter(d=>d!==districts[10])]){
    const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
    page.on('pageerror',e=>faults.push(e.message))
    page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,350))})
    // Check actual GPU submissions. A loaded GLB alone does not prove that
    // its foliage shader linked successfully or that it drew any instances.
    await page.addInitScript(()=>{
      const gl=globalThis.WebGL2RenderingContext.prototype
      const link=gl.linkProgram,use=gl.useProgram,draw=gl.drawElementsInstanced
      const programs=new WeakSet(),active=new WeakSet()
      globalThis.leafBatch=0
      gl.linkProgram=function(program){
        link.call(this,program)
        if(this.getAttachedShaders(program)?.some(s=>this.getShaderSource(s)?.includes('uSubsurface')))programs.add(program)
      }
      gl.useProgram=function(program){
        use.call(this,program)
        if(programs.has(program))active.add(this)
        else active.delete(this)
      }
      gl.drawElementsInstanced=function(...args){
        draw.apply(this,args)
        if(active.has(this))globalThis.leafBatch=Math.max(globalThis.leafBatch,args[4])
      }
    })
    page.on('response',r=>{if(r.status()>=400&&r.url().includes('/models/'))faults.push(r.url())})
    const id=d[0]
    await page.goto(url+id)
    await page.locator('canvas[data-model="'+id+'"]').waitFor({timeout:45000})
    await page.waitForFunction(()=>globalThis.leafBatch>0,undefined,{timeout:30000})
    await page.waitForTimeout(900)
    const name=await page.getByLabel('Travel to district').locator('option:checked').textContent()
    const places=venues.filter(v=>v.district===d).map(v=>v.name).join(' · ')
    await page.screenshot({path:out+'/'+id+'.png'})
    cards.push(`<article><a href="${id}.png"><img src="${id}.png" alt="${name} at street level"></a>
    <div><a class="visit" href="${url+id}">Visit ↗</a><h2>${name}</h2><p>${places}</p></div></article>`)
    console.log(name,'largest leaf batch',await page.evaluate(()=>globalThis.leafBatch))
    await page.close()
  }
  if(faults.length)throw Error(faults.join(', '))
}finally{await browser.close()}
await writeFile(out+'/index.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>DateE • Sunbeam City</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1366px;padding:4vw;background:#fff7ea;color:#452535;font:16px/1.5 system-ui}
small{color:#a34035;font-weight:750;letter-spacing:.18em}h1,h2{font:normal clamp(40px,6vw,90px)/1.1 Georgia;margin:12px 0}
h2{font-size:30px}p{color:#6d4e48;margin:0;max-width:68ch}main{margin-top:32px;display:grid;grid-template-columns:1fr 1fr;gap:24px}
article{background:#fffdf9;border-radius:19px;overflow:hidden;box-shadow:0 5px 24px #82371112}article:first-child,article:last-child{grid-column:1/-1}
img{display:block;width:100%}article div{padding:12px 26px 26px}.visit{float:right;margin:10px 0 8px 16px;background:#ae3846;color:white;padding:8px 15px;border-radius:24px;text-decoration:none}
@media(max-width:760px){main{display:block}article{margin-bottom:20px}}
</style>
<small>DATEE &nbsp; / &nbsp; STREET VIEWS</small><h1>Sunbeam City</h1>
<p>12 neighborhoods · 52 stops · One continuous walk</p>
<p>Open a picture for the full view. With the local game running, choose Visit and use <b>Walk to…</b> to reach another address.</p>
<main>${cards.join('')}</main></html>`)
