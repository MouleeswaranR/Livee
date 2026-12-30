import {expect,test} from '@playwright/test'

test('left then forward continues west, a planter stops the avatar and the camera settles',async({page})=>{
  await page.setViewportSize({width:800,height:600})
  await page.goto('/#walk/d11_community')
  const c=page.locator('canvas[data-model=d11_community]')
  await expect(c).toBeVisible({timeout:35000})
  const x=async()=>Number(await c.getAttribute('data-x'))
  await page.keyboard.down('a')
  await expect.poll(x).toBeLessThan(-29)
  await page.keyboard.up('a')
  await page.keyboard.down('w')
  await expect.poll(x).toBeLessThan(-35)
  await expect.poll(async()=>Number(await c.getAttribute('data-cam-yaw'))).toBeCloseTo(Math.PI/2,1)
  await page.waitForTimeout(700)
  await page.keyboard.up('w')
  expect(await x()).toBeGreaterThan(-37.6)
  expect(Number(await c.getAttribute('data-z'))).toBeCloseTo(-102)
})

test('touch left then forward preserves heading without a drag',async({browser})=>{
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
  try{
    await page.goto('/#walk/d11_community')
    const c=page.locator('canvas[data-model=d11_community]')
    await expect(c).toBeVisible({timeout:35000})
    const client=await page.context().newCDPSession(page)
    for(const [direction,goal] of [['left',-29],['up',-32]] as const){
      const rect=(await page.getByLabel('Move '+direction).boundingBox())!
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+16,y:rect.y+17}]})
      await expect.poll(async()=>Number(await c.getAttribute('data-x'))).toBeLessThan(goal)
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    expect(Number(await c.getAttribute('data-z'))).toBeCloseTo(-102)
  }finally{await page.close()}
})
