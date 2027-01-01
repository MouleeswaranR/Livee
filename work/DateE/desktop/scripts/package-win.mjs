import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootDir = path.resolve(desktopDir, '..')
const skipBuild = process.argv.includes('--skip-build')

function run(cmd, args, cwd, shell = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, shell, stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', (code) => resolve(code ?? 0))
  })
}

function dirSize(dir) {
  let total = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    total += entry.isDirectory() ? dirSize(full) : fs.statSync(full).size
  }
  return total
}

if (!skipBuild) {
  const isWin = process.platform === 'win32'
  const cmd = isWin ? (process.env.ComSpec || 'cmd.exe') : 'npm'
  const args = isWin ? ['/d', '/s', '/c', 'npm.cmd run build'] : ['run', 'build']
  const code = await run(cmd, args, rootDir)
  if (code !== 0) process.exit(code)
}

const webDist = path.join(rootDir, 'dist')
if (!fs.existsSync(path.join(webDist, 'index.html'))) {
  throw new Error('Missing built web output at ' + webDist)
}

const electronBin = require('electron')
const electronDist = path.dirname(electronBin)
const controls = process.argv.includes('--controls')
const release = process.argv.includes('--lighting') ? 'release/lighting05' : process.argv.includes('--arcade') ? 'release/arcade04' : controls ? 'release/controls' : process.argv.includes('--graphics') ? 'release/graphics' : 'release'
const outDir = path.join(desktopDir, release, 'DateE-win32-x64')
const appDir = path.join(outDir, 'resources', 'app')

if (!controls) fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(path.dirname(outDir), { recursive: true })
fs.cpSync(electronDist, outDir, { recursive: true })

const defaultAsar = path.join(outDir, 'resources', 'default_app.asar')
if (fs.existsSync(defaultAsar)) fs.rmSync(defaultAsar, { force: true })

fs.mkdirSync(appDir, { recursive: true })
for (const file of ['main.cjs', 'preload.cjs', 'server.cjs']) {
  fs.copyFileSync(path.join(desktopDir, file), path.join(appDir, file))
}
const iconSrc = path.join(rootDir, 'web', 'public', 'icon-512.png')
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(appDir, 'icon.png'))
}

const pkg = JSON.parse(fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8'))
fs.writeFileSync(
  path.join(appDir, 'package.json'),
  JSON.stringify({ name: pkg.name, private: true, version: pkg.version, main: 'main.cjs' }, null, 2)
)

const publicDir = path.join(appDir, 'web-dist')
fs.cpSync(webDist, publicDir, { recursive: true })
fs.cpSync(path.join(rootDir, 'desktop-assets', 'models'), path.join(publicDir, 'models'), { recursive: true })

const exeName = process.platform === 'win32' ? 'electron.exe' : 'electron'
const targetName = process.platform === 'win32' ? 'DateE.exe' : 'DateE'
const srcExe = path.join(outDir, exeName)
const dstExe = path.join(outDir, targetName)
if (fs.existsSync(srcExe)) fs.renameSync(srcExe, dstExe)

const mb = (dirSize(outDir) / (1024 * 1024)).toFixed(1)
console.log(`Packaged DateE Desktop at ${outDir}`)
console.log(`Executable: ${dstExe}`)
console.log(`Bundle size: ${mb} MiB (no secrets or database data included)`)
