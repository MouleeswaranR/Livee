import {test,expect} from '@playwright/test'

test('street lighting and quality survive reload without resetting a walk on change',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto('/#walk/d01_central')
  const canvas=page.locator('canvas[data-model=d01_central]')
  const lighting=page.getByLabel('Street lighting')
  const low=page.getByRole('button',{name:'Low graphics'})
  await expect(canvas).toBeVisible({timeout:45000})
  await expect(lighting).toHaveValue('Dusk')
  await page.keyboard.down('w')
  await expect.poll(async()=>Number(await canvas.getAttribute('data-z'))).toBeLessThan(4.8)
  await page.keyboard.up('w')
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const z=await canvas.getAttribute('data-z')
  for(const hour of ['Dawn','Noon','Night']){
    await lighting.selectOption(hour)
    await expect(lighting).toHaveValue(hour)
    await expect(canvas).toHaveAttribute('data-z',z!)
  }
  await low.click()
  await expect(low).toHaveAttribute('aria-pressed','true')
  await page.reload()
  await expect(lighting).toHaveValue('Night')
  await expect(low).toHaveAttribute('aria-pressed','true')
  await expect(canvas).toBeVisible({timeout:45000})
  expect(errors).toEqual([])
})
