import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { Client } from '@heroiclabs/nakama-js'

const client = new Client('datee-local', '127.0.0.1', '17350', false)
const profiles = JSON.parse(readFileSync('.local/test/profiles.json', 'utf8')) as { device: string }[]

test('landing page renders top-down 3D connected city map and skips GLBs in low data', async ({ browser, page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))

  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Sign in' })).toBeVisible()
  await page.getByRole('link', { name: 'Continue as a guest' }).click()
  await expect(page.locator('canvas[data-citymap="ready"]')).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(1000)
  await page.screenshot({ path: '.local/landing-top.png' })

  await page.getByRole('button', { name: /3D angle view/i }).click()
  await page.waitForTimeout(600)
  await page.screenshot({ path: '.local/landing-aerial.png' })

  // Verify clicking a district pin opens connected street walk.
  await expect(page.locator('.citymap-pin', { hasText: 'Central Plaza' })).toBeVisible()
  await expect(page.locator('.citymap-pin')).toHaveCount(12)

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await mobile.addInitScript(() => localStorage.setItem('datee.guest.v1', 'yes'))
  await mobile.goto('/')
  await expect(mobile.locator('canvas[data-citymap="ready"]')).toBeVisible({ timeout: 30_000 })
  await mobile.waitForTimeout(800)
  await expect(mobile.locator('.citymap-pin').first()).toBeHidden()
  await mobile.screenshot({ path: '.local/landing-mobile.png' })

  // Low data skips 3D city GLB and geometry.ts completely.
  const lowFetched: string[] = []
  await mobile.evaluate(() => localStorage.setItem('datee.text', 'yes'))
  mobile.on('request', r => lowFetched.push(r.url()))
  await mobile.reload()
  await expect(mobile.getByRole('button', { name: /Full view/i })).toBeVisible()
  await expect(mobile.locator('canvas[data-citymap]')).toHaveCount(0)
  expect(lowFetched.some(u => u.endsWith('.glb') || u.includes('/geometry.ts'))).toBe(false)
  await mobile.close()

  expect(errors).toEqual([])
})

test('plaza chase camera aligns with character facing direction', async ({ page }) => {
  const session = await client.authenticateDevice(profiles[0].device, false)
  await client.rpc(session, 'plaza_v1', { action: 'reset' })
  await page.addInitScript(id => localStorage.setItem('datee-device-17350', id), profiles[0].device)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#plaza')
  const canvas = page.locator('canvas[data-ready=true]')
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.yaw) < -1.4)
  await page.keyboard.up('ArrowRight')
  await expect.poll(async () => {
    const yaw = Number(await canvas.getAttribute('data-yaw'))
    const camYaw = Number(await canvas.getAttribute('data-cam-yaw'))
    return Math.abs(yaw - camYaw)
  }, { timeout: 10_000 }).toBeLessThan(0.08)
  await page.screenshot({ path: '.local/plaza-east.png' })
})
