import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootDir = path.resolve(desktopDir, '..')
// Always serve this checkout, even if a separate web app is running.
process.chdir(rootDir)
const server = await createServer({ server: { host: '127.0.0.1', port: 5176, strictPort: false } })
await server.listen()
const devUrl = server.resolvedUrls.local[0]
console.log('DateE Desktop running at', devUrl)

const electronBin = require('electron')
const electronChild = spawn(electronBin, ['.'], {
  cwd: desktopDir,
  stdio: 'inherit',
  env: { ...process.env, DATEE_DESKTOP_URL: devUrl }
})

electronChild.on('error', async err => {
  console.error(err)
  await server.close()
  process.exitCode = 1
})
electronChild.on('exit', async code => {
  await server.close()
  process.exitCode = code ?? 0
})
