import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootDir = path.resolve(desktopDir, '..')
const route = process.argv[2] || '#walk/d11_community'
const outPath = path.join(rootDir, '.local', 'desktop-smoke.png')

const electronBin = require('electron')
const child = spawn(electronBin, ['.', '--smoke-test'], {
  cwd: desktopDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    DATEE_DESKTOP_ROUTE: route,
    DATEE_SMOKE_OUT: outPath
  }
})

child.on('exit', (code) => process.exit(code ?? 0))
