import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootDir = path.resolve(desktopDir, '..')
const devUrl = 'http://127.0.0.1:5173/'

async function isUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1000) })
    return res.ok
  } catch {
    return false
  }
}

async function waitForServer(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await isUp(url)) return true
    await new Promise((r) => setTimeout(r, 400))
  }
  return false
}

function stopChild(child) {
  if (!child || child.killed || child.exitCode !== null) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    child.kill('SIGTERM')
  }
}

let viteChild = null
if (!(await isUp(devUrl))) {
  console.log('Starting Vite dev server at', devUrl)
  const isWin = process.platform === 'win32'
  const cmd = isWin ? (process.env.ComSpec || 'cmd.exe') : 'npm'
  const args = isWin ? ['/d', '/s', '/c', 'npm.cmd run dev'] : ['run', 'dev']
  viteChild = spawn(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit'
  })
  const ready = await waitForServer(devUrl)
  if (!ready) {
    stopChild(viteChild)
    throw new Error('Vite dev server did not respond at ' + devUrl)
  }
} else {
  console.log('Reusing running Vite dev server at', devUrl)
}

const electronBin = require('electron')
const electronChild = spawn(electronBin, ['.'], {
  cwd: desktopDir,
  stdio: 'inherit',
  env: { ...process.env, DATEE_DESKTOP_URL: devUrl }
})

const cleanup = () => stopChild(viteChild)
process.on('SIGINT', () => { stopChild(electronChild); cleanup() })
process.on('SIGTERM', () => { stopChild(electronChild); cleanup() })

electronChild.on('exit', (code) => {
  cleanup()
  process.exit(code ?? 0)
})
