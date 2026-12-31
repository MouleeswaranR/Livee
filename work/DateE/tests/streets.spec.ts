import {joinForStudio} from './studioPilot'
import {test,expect} from '@playwright/test'

test('city telemetry stays idle and the avatar stays where it walks',async({page})=>{
  let heads=0,anchors=0
  page.on('request',r=>{
    if(r.method()==='HEAD'&&r.url().includes('d01_central.glb'))heads++
    if(r.url().endsWith('bloom_cafe_anchors.json'))anchors++
  })
  await page.goto('/#city3d')
  const canvas=page.locator('canvas[data-model=d01_central]')
  await expect(canvas).toBeVisible()
  await page.keyboard.down('w')
  // Straight ahead at x=0 is Bloom's projecting window box. Its near
  // edge is z=-3.15+.36, plus the avatar radius of .32. Movement is
  // collision checked in increments of at most .25.
  const planterLimit=-3.15+.36+.32
  await expect.poll(async()=>Number(await canvas.getAttribute('data-z'))).toBeLessThanOrEqual(planterLimit+.25)
  await page.keyboard.up('w')
  const z=Number(await canvas.getAttribute('data-z'))
  expect(z).toBeGreaterThanOrEqual(planterLimit)
  // Wait beyond a stats update to catch stale effects resetting the camera and spawn.
  await page.waitForTimeout(1200)
  expect(Number(await canvas.getAttribute('data-z'))).toEqual(z)
  expect(heads).toBe(1)
  expect(anchors).toBe(1)
  await page.getByLabel('Graphics quality').selectOption('low')
  await page.getByLabel('Lighting mood').selectOption('night')
  await expect(canvas).toHaveAttribute('data-z',String(z))
  await page.getByRole('link',{name:'Walk city'}).click()
  await expect(page.getByLabel('Travel to district')).toHaveValue('d01_central')
  const walk=page.locator('canvas[data-model=d01_central]')
  await expect(walk).toBeVisible()
  // The benches on the old straight cut are solid. Follow the connected lane.
  await page.getByLabel('Walk to a place').selectOption('Meadow Court')
  await expect(page.getByLabel('Travel to district')).toHaveValue('d02_residential',{timeout:50000})
  await page.getByRole('button',{name:'Stop walking'}).click()
  await expect(page.locator('canvas[data-model=d02_residential]')).toBeVisible()
  const boundary=Number(await page.locator('canvas').getAttribute('data-x'))
  expect(boundary).toBeLessThan(-55)
  expect(boundary).toBeGreaterThan(-85)
  await page.getByLabel('Travel to district').selectOption('d01_central')
  await expect(page.locator('canvas[data-model=d01_central]')).toBeVisible()
  await page.getByLabel('Travel to district').selectOption('d02_residential')
  await expect(page.locator('canvas[data-model=d02_residential]')).toBeVisible()
  await expect(page.getByRole('link',{name:/Sunset Terrace.*200 homes/})).toBeVisible()
})

test('touch navigation, 200-home entrance and on-demand furnished interior',async({browser})=>{
  const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
  await p.goto('/#walk/d02_residential/meadow')
  const canvas=p.locator('canvas[data-model=d02_residential]')
  await expect(canvas).toBeVisible()
  await expect(p.getByRole('link',{name:/Meadow Court.*200 homes/})).toBeVisible()
  const pt=(await p.getByLabel('Move up').boundingBox())!
  const cdp=await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pt.x+20,y:pt.y+20}]})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-z'))).toBeLessThan(0)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await p.screenshot({path:'.local/streets-mobile.png'})
  await p.getByRole('link',{name:/Meadow Court.*200 homes/}).tap()
  await expect(p.getByRole('heading',{name:'Sign in to unlock this'})).toBeVisible()
  await joinForStudio(p)
  await p.goto('/#apartment/meadow')
  await expect(p.locator('[data-unit="sunbeam/meadow/001"]')).toBeVisible()
  await expect(p.locator('canvas[data-model=apt_4room]')).toBeVisible()
  await p.getByRole('button',{name:'Walk inside'}).tap()
  for(const name of ['Bedroom','Kitchen','Restroom','Hall']){
    await p.getByRole('button',{name,exact:true}).tap()
    await expect(p.locator('canvas')).toHaveAttribute('data-room',name.toLowerCase())
    await p.screenshot({path:'.local/room-'+name+'.png'})
  }
  await p.close()
})
