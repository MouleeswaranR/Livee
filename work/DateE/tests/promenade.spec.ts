import {test,expect} from '@playwright/test'

test('walk from Pet Shelter to Post Office, then cross the district line and interrupt on foot',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:1152,height:648})
  await page.goto('/#walk/d11_community')
  const canvas=page.locator('canvas[data-model=d11_community]')
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(750)
  await page.screenshot({path:'.local/pet-walk.png'})
  const menu=page.getByLabel('Walk to a place')
  await menu.selectOption('Post Office')
  await expect(page.getByRole('status').filter({hasText:'Post Office'})).toBeVisible({timeout:42000})
  const status=(await page.getByRole('status').boundingBox())!
  const picker=(await menu.boundingBox())!
  expect(status.x>=picker.x+picker.width||status.y>=picker.y+picker.height).toBe(true)
  expect(Number(await canvas.getAttribute('data-x'))).toBe(28)
  await menu.selectOption('Cloud Castle')
  await expect(page.getByLabel('Travel to district')).not.toHaveValue('d11_community',{timeout:42000})
  await page.keyboard.down('w')
  await expect(page.getByRole('button',{name:'Stop walking'})).toHaveCount(0)
  await page.keyboard.up('w')
  await expect(menu).toHaveValue('')
  expect(errors).toEqual([])
})

test('Fantasy landmarks share a walkable map',async({page})=>{
  await page.goto('/#walk/d12_fantasy')
  const canvas=page.locator('canvas[data-model=d12_fantasy]')
  await expect(canvas).toBeVisible()
  await page.screenshot({path:'.local/castle-walk.png'})
  await page.getByLabel('Walk to a place').selectOption('Space Station')
  await expect(page.getByRole('status').filter({hasText:'Space Station'})).toBeVisible({timeout:60000})
  expect(Number(await canvas.getAttribute('data-x'))).toBe(260)
})
