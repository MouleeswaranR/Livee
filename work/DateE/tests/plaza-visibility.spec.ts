import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {Client} from '@heroiclabs/nakama-js'
import sharp from 'sharp'
import {plaza} from '../shared/scene'

// The default test avatar wears a red jacket. Distance alone cannot tell
// whether a leaf card fills the view after switching to the detailed trees.
async function expectJacket(frame:Buffer){
  const pixels=await sharp(frame).extract({left:475,top:330,width:330,height:280}).removeAlpha().raw().toBuffer()
  let red=0
  for(let i=0;i<pixels.length;i+=3){
    if(pixels[i]>130&&pixels[i]>pixels[i+1]*2.6&&pixels[i]>pixels[i+2]*2.6)red++
  }
  expect(red).toBeGreaterThan(950)
}

test('a saved spot beside a tree stays visible while the plaza streams and when the model arrives',async({page})=>{
  const client=new Client('datee-local','127.0.0.1','17350',false)
  const device=randomUUID()
  const session=await client.authenticateDevice(device)
  const scene=plaza()
  const position={x:-8.55,z:1.5}
  await client.rpc(session,'plaza_v1',{action:'save',scene:scene.id,position})
  await page.addInitScript(id=>localStorage.setItem('datee-device-17350',id),device)
  await page.setViewportSize({width:1280,height:720})
  let resume!:()=>void
  const gate=new Promise<void>(resolve=>{resume=resolve})
  await page.route('**/textures/floors/*',r=>r.abort())
  await page.route('**/d01_central.glb',async r=>{await gate;await r.continue()})
  const canvas=page.locator('canvas[data-ready=true]')
  try{
    await page.goto('/#plaza')
    await expect(page.getByText('Connected')).toBeVisible()
    await expect(canvas).toBeVisible()
    await expect(page.locator('main')).toHaveAttribute('data-x',String(position.x))
    await expect(canvas).not.toHaveAttribute('data-model','d01_central')
    await page.waitForTimeout(350)
    const frame=await page.screenshot({path:'.local/plaza-stream.png'})
    const area=await sharp(frame).extract({left:310,top:490,width:170,height:78}).toBuffer()
    const floor=await sharp(area).stats()
    expect(floor.channels[0].mean).toBeGreaterThan(65)
    await expectJacket(frame)
    await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-distance'))).toBeGreaterThan(0)
    expect(Number(await canvas.getAttribute('data-camera-distance'))).toBeLessThan(2.3)
  }finally{resume()}
  await expect(canvas).toHaveAttribute('data-model','d01_central',{timeout:45000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-distance'))).toBeLessThan(2.3)
  await expectJacket(await page.screenshot({path:'.local/plaza-detail.png'}))
  await page.mouse.move(300,360)
  await page.mouse.down()
  await page.mouse.move(824,360,{steps:5})
  await page.mouse.up()
  await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-distance'))).toBeGreaterThan(5.6)
  await expect(page.locator('main')).toHaveAttribute('data-x',String(position.x))
  await expect(page.locator('main')).toHaveAttribute('data-z',String(position.z))
})

test('a failed plaza model can be retried without moving or reloading',async({page})=>{
  await page.route('**/d01_central.glb',r=>r.fulfill({status:503,body:'Unavailable'}),{times:1})
  await page.goto('/#plaza')
  await expect(page.getByText('Connected')).toBeVisible()
  const retry=page.getByRole('button',{name:'Retry detailed plaza'})
  await expect(retry).toBeVisible()
  await page.keyboard.down('w')
  await expect.poll(async()=>Number(await page.locator('main').getAttribute('data-z'))).toBeLessThan(5.1)
  await page.keyboard.up('w')
  const z=await page.locator('main').getAttribute('data-z')
  await retry.click()
  await expect(page.locator('canvas')).toHaveAttribute('data-model','d01_central',{timeout:45000})
  await expect(retry).toBeHidden()
  await expect(page.locator('main')).toHaveAttribute('data-z',z!)
})
