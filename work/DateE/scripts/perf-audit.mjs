import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { evaluateBudgets, formatBytes } from '../shared/release.ts'

async function measureRoute(context, baseUrl, label, hash, setup) {
  const page = await context.newPage()
  await page.setViewportSize({ width: 1280, height: 720 })
  if (setup) await setup(page)

  let totalBytes = 0, glbBytes = 0, jsBytes = 0, textureBytes = 0, geometryBytes = 0
  const externalRequests = []

  page.on('response', async res => {
    const url = res.url()
    if (!url.startsWith(baseUrl) && !url.startsWith('http://127.0.0.1:7350/') && !url.startsWith('http://127.0.0.1:17350/') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url)
      return
    }
    try {
      const lenHeader = res.headers()['content-length']
      let size = lenHeader ? Number(lenHeader) : 0
      if (!size && res.ok() && !url.startsWith('data:')) {
        const buf = await res.body().catch(() => null)
        size = buf ? buf.length : 0
      }
      totalBytes += size
      const lower = url.toLowerCase()
      if (lower.endsWith('.glb')) glbBytes += size
      else if (lower.endsWith('.js')) jsBytes += size
      else if (/\.(png|jpg|jpeg|webp|svg|woff2)$/.test(lower)) textureBytes += size
      if (lower.includes('geometry') || lower.includes('blenderplaza')) geometryBytes += size
    } catch { /* ignore aborted responses */ }
  })

  const t0 = Date.now()
  await page.goto(baseUrl + hash, { waitUntil: 'load' })
  if (label === '/') {
    await page.getByText('Central Plaza').waitFor({ timeout: 25000 }).catch(() => {})
  } else if (label === '/ (low-data)') {
    await page.getByText('Full view').waitFor({ timeout: 10000 }).catch(() => {})
  } else {
    await page.locator('canvas').first().waitFor({ timeout: 25000 }).catch(() => {})
    await page.waitForTimeout(1200)
  }
  const loadMs = Date.now() - t0
  await page.close()
  return { route: label, loadMs, totalBytes, glbBytes, jsBytes, textureBytes, geometryBytes, externalRequests }
}

const srv = await preview({ preview: { host: '127.0.0.1', port: 5181, strictPort: true } })
const baseUrl = 'http://127.0.0.1:5181'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
})

try {
  const routes = []
  for (const spec of [
    { label: '/', hash: '/' },
    { label: '/ (low-data)', hash: '/', setup: p => p.addInitScript(() => globalThis.localStorage.setItem('datee.text', 'yes')) },
    { label: '/#plaza', hash: '/#plaza' },
    { label: '/#walk/d01_central', hash: '/#walk/d01_central' },
    { label: '/#apartment', hash: '/#apartment' },
    { label: '/#city3d', hash: '/#city3d' }
  ]) {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' })
    routes.push(await measureRoute(ctx, baseUrl, spec.label, spec.hash, spec.setup))
    await ctx.close()
  }

  // Offline guest shell check via registered Service Worker.
  const offCtx = await browser.newContext({ reducedMotion: 'reduce' })
  const offPage = await offCtx.newPage()
  await offPage.goto(baseUrl + '/', { waitUntil: 'load' })
  await offPage.waitForFunction(() => !!globalThis.navigator.serviceWorker?.controller, undefined, { timeout: 15000 })
  await offCtx.setOffline(true)
  await offPage.goto(baseUrl + '/#avatar', { waitUntil: 'domcontentloaded' })
  const offlineTitle = await offPage.title()
  await offPage.goto(baseUrl + '/#date', { waitUntil: 'domcontentloaded' })
  const offlineDateVisible = await offPage.getByText(/Dream date/i).first().isVisible().catch(() => false)
  await offCtx.close()

  const budget = evaluateBudgets(routes)
  const report = {
    measuredAt: new Date().toISOString(),
    environment: 'Windows 11, Chrome (SwiftShader software WebGL), loopback 127.0.0.1:5181, SW blocked for cold byte totals',
    routes,
    offlineGuest: { title: offlineTitle, dateVisible: offlineDateVisible },
    budget
  }
  mkdirSync('.local', { recursive: true })
  writeFileSync('.local/perf-report.json', JSON.stringify(report, null, 2))
  for (const r of routes) {
    console.log(
      `${r.route.padEnd(20)} load=${String(r.loadMs).padStart(5)}ms | total=${formatBytes(r.totalBytes).padStart(8)} | glb=${formatBytes(r.glbBytes).padStart(8)} | tex=${formatBytes(r.textureBytes).padStart(8)} | js=${formatBytes(r.jsBytes).padStart(8)} | ext=${r.externalRequests.length}`
    )
  }
  console.log('OFFLINE_GUEST:', JSON.stringify(report.offlineGuest))
  console.log('BUDGET_OK:', budget.ok, budget.failures)
} finally {
  await browser.close()
  srv.httpServer.close()
}
