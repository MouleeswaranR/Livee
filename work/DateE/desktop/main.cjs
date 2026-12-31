'use strict'

const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { startStaticServer } = require('./server.cjs')

const isSmokeTest = process.argv.includes('--smoke-test')
const useSoftwareGl = isSmokeTest || process.argv.includes('--software-gl') || process.env.DATEE_SOFTWARE_GL === '1'

app.setName('DateE')
if (isSmokeTest) {
  const smokeProfile = path.resolve(__dirname, '..', '.local', 'desktop-smoke-profile')
  fs.mkdirSync(smokeProfile, { recursive: true })
  app.setPath('userData', smokeProfile)
}
if (useSoftwareGl) {
  app.commandLine.appendSwitch('use-gl', 'angle')
  app.commandLine.appendSwitch('use-angle', 'swiftshader')
  app.commandLine.appendSwitch('enable-unsafe-swiftshader')
}

let mainWindow = null
let staticServer = null
let allowedOrigin = null
let appMode = 'built'

function resolveWebDir() {
  const packaged = path.join(__dirname, 'web-dist')
  if (fs.existsSync(path.join(packaged, 'index.html'))) return packaged
  const repoDist = path.resolve(__dirname, '..', 'dist')
  if (fs.existsSync(path.join(repoDist, 'index.html'))) return repoDist
  return null
}

function resolveIconPath() {
  const packaged = path.join(__dirname, 'icon.png')
  if (fs.existsSync(packaged)) return packaged
  const repoIcon = path.resolve(__dirname, '..', 'web', 'public', 'icon-512.png')
  if (fs.existsSync(repoIcon)) return repoIcon
  return undefined
}

function validateDevUrl(raw) {
  if (!raw) return null
  let parsed
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error(`Invalid DATEE_DESKTOP_URL: ${raw}`)
  }
  const loopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost'
  if (parsed.protocol !== 'http:' || !loopback) {
    throw new Error(`DATEE_DESKTOP_URL must be loopback http://127.0.0.1 or localhost (got ${raw})`)
  }
  return parsed
}

function stateFilePath() {
  return path.join(app.getPath('userData'), 'window-state.json')
}

function loadWindowState() {
  try {
    const data = JSON.parse(fs.readFileSync(stateFilePath(), 'utf8'))
    const width = Number.isFinite(data.width) ? Math.max(900, Math.min(3840, data.width)) : 1366
    const height = Number.isFinite(data.height) ? Math.max(600, Math.min(2160, data.height)) : 820
    return { width, height, maximized: !!data.maximized }
  } catch {
    return { width: 1366, height: 820, maximized: false }
  }
}

function saveWindowState(win) {
  if (isSmokeTest || !win || win.isDestroyed()) return
  try {
    const bounds = win.getNormalBounds()
    fs.writeFileSync(
      stateFilePath(),
      JSON.stringify({ width: bounds.width, height: bounds.height, maximized: win.isMaximized() }, null, 2)
    )
  } catch {
    // Non-fatal UI preference persistence.
  }
}

function goRoute(hash) {
  if (!mainWindow || mainWindow.isDestroyed() || !allowedOrigin) return
  mainWindow.loadURL(`${allowedOrigin}/${hash}`)
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Home', accelerator: 'CmdOrCtrl+Shift+H', click: () => goRoute('') },
        { label: 'Sunbeam Plaza', click: () => goRoute('#plaza') },
        { label: 'Walk Sunbeam City', accelerator: 'CmdOrCtrl+Shift+W', click: () => goRoute('#walk/d01_central') },
        { label: '3D City Explorer', click: () => goRoute('#city3d') },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Places',
      submenu: [
        { label: 'Pet Shelter Square', click: () => goRoute('#walk/d11_community') },
        { label: 'Bloom Café Plaza', click: () => goRoute('#plaza') },
        { label: 'Homes', click: () => goRoute('#city') },
        { label: 'Apartment Studio', click: () => goRoute('#apartment') },
        { label: 'Character Creator', click: () => goRoute('#avatar') },
        { label: 'Dream Date', click: () => goRoute('#date') },
        { label: 'World Hub', click: () => goRoute('#world') }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'toggleDevTools' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About DateE Desktop',
          click: () => {
            dialog.showMessageBox(mainWindow || undefined, {
              type: 'info',
              title: 'About DateE Desktop',
              message: `DateE · Sunbeam City v${app.getVersion()}`,
              detail: [
                `Mode: ${appMode === 'dev' ? 'Vite dev server' : 'Built local web bundle'}`,
                `Origin: ${allowedOrigin || 'starting'} (loopback only)`,
                `Electron: ${process.versions.electron} · Chromium: ${process.versions.chrome}`,
                'Start the local Nakama + PostgreSQL stack (Start.ps1 or infra/stack.ps1) to enable accounts, saves, matches, and chat.'
              ].join('\n')
            })
          }
        }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function isAllowedUrl(urlString) {
  if (!allowedOrigin) return false
  try {
    return new URL(urlString).origin === allowedOrigin
  } catch {
    return false
  }
}

async function runSmokeTest(win) {
  const errors = []
  win.webContents.on('console-message', (event) => {
    if (event && (event.level === 'error' || event.level >= 3)) {
      errors.push(`console: ${event.message}`)
    }
  })
  win.webContents.on('render-process-gone', (_e, details) => {
    errors.push(`render-process-gone: ${details.reason}`)
  })
  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    errors.push(`did-fail-load: ${code} ${desc} ${url}`)
  })

  try {
    const startRoute = process.env.DATEE_DESKTOP_ROUTE || '#walk/d11_community'
    const normalized = startRoute.startsWith('#') ? startRoute : `#${startRoute}`
    await win.loadURL(`${allowedOrigin}/${normalized}`)

    const probe = await win.webContents.executeJavaScript(`
      (async () => {
        const deadline = Date.now() + 45000
        while (Date.now() < deadline && !document.querySelector('canvas')) {
          await new Promise(r => setTimeout(r, 200))
        }
        const canvas = document.querySelector('canvas')
        if (!canvas) throw new Error('Canvas did not mount within 45s')
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))
        await new Promise(r => setTimeout(r, 2000))
        const info = window.dateeDesktop ? await window.dateeDesktop.getInfo() : null
        return {
          title: document.title,
          url: location.href,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
          isDesktop: !!(window.dateeDesktop && window.dateeDesktop.isDesktop),
          info
        }
      })()
    `, true)

    const outPath = process.env.DATEE_SMOKE_OUT || path.resolve(__dirname, '..', '.local', 'desktop-smoke.png')
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    const image = await win.webContents.capturePage()
    fs.writeFileSync(outPath, image.toPNG())

    const result = { ...probe, screenshot: outPath, errors }
    console.log('SMOKE_RESULT ' + JSON.stringify(result))
    app.exit(errors.length === 0 ? 0 : 1)
  } catch (err) {
    console.error('SMOKE_FAILED', err)
    app.exit(1)
  }
}

async function createWindow() {
  const devUrl = validateDevUrl(process.env.DATEE_DESKTOP_URL)
  let startUrl
  if (devUrl) {
    appMode = 'dev'
    allowedOrigin = devUrl.origin
    startUrl = devUrl.href
  } else {
    const webDir = resolveWebDir()
    if (!webDir) {
      dialog.showErrorBox(
        'DateE Web Build Missing',
        'Could not find dist/index.html.\n\nRun "npm.cmd run build:web" inside work/DateE/desktop (or "npm.cmd run dev" for live Vite dev mode).'
      )
      app.quit()
      return
    }
    const preferredPort = Number.parseInt(process.env.DATEE_DESKTOP_PORT || '5175', 10)
    staticServer = await startStaticServer(webDir, Number.isFinite(preferredPort) ? preferredPort : 5175)
    appMode = 'built'
    allowedOrigin = staticServer.origin
    const initialRoute = process.env.DATEE_DESKTOP_ROUTE || ''
    const hash = initialRoute ? (initialRoute.startsWith('#') ? initialRoute : `#${initialRoute}`) : ''
    startUrl = `${allowedOrigin}/${hash}`
  }

  buildMenu()
  const state = loadWindowState()
  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    minWidth: 900,
    minHeight: 600,
    title: 'DateE · Sunbeam City',
    backgroundColor: '#231a24',
    icon: resolveIconPath(),
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedUrl(url)) {
      mainWindow.loadURL(url)
    }
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedUrl(url)) {
      event.preventDefault()
    }
  })

  mainWindow.on('close', () => saveWindowState(mainWindow))
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (isSmokeTest) {
    mainWindow.showInactive()
    await runSmokeTest(mainWindow)
    return
  }

  mainWindow.once('ready-to-show', () => {
    if (state.maximized) mainWindow.maximize()
    mainWindow.show()
  })

  await mainWindow.loadURL(startUrl)
}

ipcMain.handle('datee:info', () => ({
  isDesktop: true,
  appVersion: app.getVersion(),
  electronVersion: process.versions.electron,
  platform: process.platform,
  mode: appMode,
  origin: allowedOrigin
}))

const gotLock = isSmokeTest ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => createWindow()).catch((err) => {
    console.error(err)
    if (!isSmokeTest) {
      dialog.showErrorBox('DateE Desktop Failed to Start', String(err && err.message ? err.message : err))
    }
    app.exit(1)
  })

  app.on('before-quit', async () => {
    if (staticServer) {
      const s = staticServer
      staticServer = null
      await s.close()
    }
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
