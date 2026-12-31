'use strict'

const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8'
}

function sendText(res, status, text) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  })
  res.end(text)
}

function resolveSafePath(rootDir, pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return { status: 400 }
  }
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '')
  const candidate = path.resolve(rootDir, rel)
  const prefix = rootDir.endsWith(path.sep) ? rootDir : rootDir + path.sep
  if (candidate !== rootDir && !candidate.startsWith(prefix)) {
    return { status: 403 }
  }
  return { filePath: candidate }
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening)
      reject(err)
    }
    const onListening = () => {
      server.removeListener('error', onError)
      resolve(server.address())
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
}

/**
 * Serves the built DateE web assets strictly on loopback (127.0.0.1) so root-absolute
 * paths (/models, /textures, /sw.js), WebGL, Secure Context APIs, and localStorage work
 * identically to the browser app without touching web/.
 */
async function startStaticServer(rootDir, preferredPort = 5175) {
  const normalizedRoot = path.resolve(rootDir)

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed')
      return
    }
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
    const resolved = resolveSafePath(normalizedRoot, reqUrl.pathname)
    if (resolved.status) {
      sendText(res, resolved.status, resolved.status === 400 ? 'Bad request' : 'Forbidden')
      return
    }

    let filePath = resolved.filePath
    let stat = null
    try {
      stat = fs.statSync(filePath)
      if (stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html')
        stat = fs.statSync(filePath)
      }
    } catch {
      stat = null
    }

    if (!stat) {
      // Only fall back to index.html for extensionless SPA routes.
      if (!path.extname(reqUrl.pathname)) {
        filePath = path.join(normalizedRoot, 'index.html')
        try {
          stat = fs.statSync(filePath)
        } catch {
          stat = null
        }
      }
    }

    if (!stat || !stat.isFile()) {
      sendText(res, 404, 'Not found')
      return
    }

    const ext = path.extname(filePath).toLowerCase()
    const contentType = MIME_TYPES[ext] || 'application/octet-stream'
    const noStore = ext === '.html' || ext === '.webmanifest' || reqUrl.pathname === '/sw.js'

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': noStore ? 'no-store' : 'no-cache'
    })

    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const stream = fs.createReadStream(filePath)
    stream.on('error', () => {
      if (!res.headersSent) sendText(res, 500, 'Read error')
      else res.destroy()
    })
    stream.pipe(res)
  })

  let address
  try {
    address = await listen(server, preferredPort)
  } catch (err) {
    if (err && err.code === 'EADDRINUSE' && preferredPort !== 0) {
      address = await listen(server, 0)
    } else {
      throw err
    }
  }

  return {
    server,
    port: address.port,
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(() => resolve()))
  }
}

module.exports = { startStaticServer }
