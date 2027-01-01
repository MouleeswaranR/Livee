import {test,expect} from '@playwright/test'
import sharp from 'sharp'

test('collision retry, district retry and safe return keep the same city session',async({page})=>{
  await page.setViewportSize({width:850,height:620})
  await page.addInitScript(()=>{localStorage.streetQuality='low'})
  const leafRequests:string[]=[]
  page.on('request',request=>{
    if(request.url().includes('/models/vegetation/hero_'))leafRequests.push(request.url())
  })
  const unavailable={status:503,body:'Test interruption'}
  await page.route('**/d01_central_collisions.glb',r=>r.fulfill(unavailable),{times:1})
  await page.goto('/#walk/d01_central')
  await expect(page.getByRole('alert')).toContainText('Movement paused')
  await page.getByRole('button',{name:'Retry'}).click()
  const canvas=page.locator('.world canvas')
  await expect(canvas).toHaveAttribute('data-model','d01_central')
  await expect(canvas).toHaveAttribute('data-quality','low')
  await page.waitForFunction(()=>sessionStorage.getItem('datee.publicWalk.v1'))
  const saved=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('datee.publicWalk.v1')!))
  const travel=page.getByLabel('Travel to district')
  await page.route('**/d02_residential.glb',r=>r.fulfill(unavailable))
  await travel.selectOption('d02_residential')
  await expect(page.getByRole('alert')).toContainText('Residential')
  await page.getByRole('button',{name:'Return to safe spot'}).click()
  await expect(canvas).toHaveAttribute('data-model',saved.id)
  await expect(canvas).toHaveAttribute('data-z',String(saved.z))
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.route('**/d03_entertainment.glb',r=>r.fulfill(unavailable),{times:1})
  await travel.selectOption('d03_entertainment')
  await expect(page.getByRole('alert')).toContainText('Entertainment')
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(canvas).toHaveAttribute('data-model','d03_entertainment')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(leafRequests).toEqual([])
  await expect(page.getByRole('button',{name:'Ultra'})).toHaveCount(0)
})

test('the web camera pulls in under the awning and recovers when turning away',async({page})=>{
  await page.setViewportSize({width:900,height:640})
  await page.emulateMedia({reducedMotion:'reduce'})
  const leaves=new Set<string>()
  page.on('response',response=>{
    const path=new URL(response.url()).pathname
    if(response.ok()&&path.startsWith('/models/vegetation/hero_'))leaves.add(path.split('/').pop()!)
  })
  await page.addInitScript(()=>sessionStorage.setItem('datee.walkEntry',JSON.stringify({x:-.35,z:1,yaw:Math.PI})))
  await page.goto('/#walk/d01_central')
  const canvas=page.locator('canvas[data-model=d01_central]')
  await expect(canvas).toHaveAttribute('data-quality','full')
  await expect.poll(()=>[...leaves].sort()).toEqual([
    'hero_oak.glb','hero_oak_sprigs.json','hero_sakura.glb','hero_sakura_sprigs.json'
  ])
  await expect(canvas).toHaveAttribute('data-camera-distance',/^[0-9.]+$/)
  const distance=async()=>Number(await canvas.getAttribute('data-camera-distance'))
  await expect.poll(distance).toBeLessThan(3.2)
  await page.screenshot({path:'.local/web-compact-camera.png'})
  await page.getByRole('button',{name:'Reset camera'}).click()
  await expect.poll(distance).toBeGreaterThan(4)
  const restored=await page.screenshot({path:'.local/web-restored-camera.png',scale:'css'})
  // A near festoon used to stretch across the entire shoulder-height band
  // even at the correct camera distance. Allow isolated dark props and hair.
  const band=await sharp(restored).extract({left:300,top:405,width:300,height:55})
    .greyscale().raw().toBuffer()
  const darkColumns=new Set<number>()
  for(let i=0;i<band.length;i++)if(band[i]<45)darkColumns.add(i%300)
  expect(darkColumns.size).toBeLessThan(240)
})
