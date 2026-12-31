import { expect, test } from '@playwright/test'

test('3D City Explorer loads flagship central plaza GLB, switches lighting moods & connected fantasy district', async ({ page }) => {
  const errors: string[] = []
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', err => errors.push(String(err)))

  await page.goto('http://127.0.0.1:5174/#city3d')
  await expect(page.locator('strong', { hasText: 'Central Plaza & Bloom Café' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByLabel('Lighting mood')).toBeVisible()
  await expect(page.getByLabel('Graphics quality')).toBeVisible()
  await expect(page.locator('canvas[data-model=d01_central]')).toBeVisible()
  await expect(page.locator('div[style*="monospace"]')).toContainText('FPS')
  const plazaStats = await page.locator('div[style*="monospace"]').textContent()
  console.log('PLAZA_STATS:', plazaStats)
  await page.screenshot({ path: '.local/city3d-plaza.png' })

  await page.getByLabel('Lighting mood').selectOption('night')
  await page.waitForTimeout(1800)
  await page.screenshot({ path: '.local/city3d-night.png' })

  await page.getByLabel('District or scene').selectOption('bloom_cafe')
  await expect(page.locator('div[style*="monospace"]')).toContainText('FPS')
  await expect(page.locator('canvas[data-model=bloom_cafe]')).toBeVisible()
  const cafeStats = await page.locator('div[style*="monospace"]').textContent()
  console.log('CAFE_STATS:', cafeStats)
  await page.screenshot({ path: '.local/city3d-cafe.png' })
  const cafe=page.locator('canvas[data-model=bloom_cafe]')
  await page.getByLabel('District or scene').blur()
  await page.keyboard.down('s')
  try{
    await expect.poll(async()=>Number(await cafe.getAttribute('data-z'))).toBeGreaterThan(-4.5)
  }finally{await page.keyboard.up('s')}
  await expect(cafe).toHaveAttribute('data-plaza-visible','true')
  await page.screenshot({path:'.local/bloom-viewer-outside.png'})

  await page.getByLabel('District or scene').selectOption('f_floating')
  await expect(page.getByText('FANTASY DISTRICT')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('div[style*="monospace"]')).toContainText('FPS')
  await expect(page.locator('canvas[data-model=f_floating]')).toBeVisible()
  const fantasyStats = await page.locator('div[style*="monospace"]').textContent()
  console.log('FANTASY_STATS:', fantasyStats)
  await page.screenshot({ path: '.local/city3d-fantasy.png' })

  console.log('CONSOLE_ERRORS:', errors.length, errors)
  expect(errors.filter(e => !e.includes('favicon'))).toEqual([])
})
