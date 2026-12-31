import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootDir = path.resolve(desktopDir, '..')

function run(cmd, args, cwd, env = process.env, shell = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env, shell, stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', (code) => resolve(code ?? 0))
  })
}

const isWin = process.platform === 'win32'
const cmd = isWin ? (process.env.ComSpec || 'cmd.exe') : 'npm'
const args = isWin ? ['/d', '/s', '/c', 'npm.cmd run build'] : ['run', 'build']
const buildCode = await run(cmd, args, rootDir, process.env)
if (buildCode !== 0) process.exit(buildCode)

const electronBin = require('electron')
const appCode = await run(electronBin, ['.'], desktopDir)
process.exit(appCode)
