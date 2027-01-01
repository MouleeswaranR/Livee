import {arcadeMaps} from './web/UltraArcadeMaterials.ts'
import {cityAssets} from './cityAssets.ts'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseNakamaConfig } from './shared/hosting.ts'

// Desktop models live outside web/public. Keep development and Electron's
// built client on the same model URLs without serving the source directory.
function desktopModels(): Plugin {
  const files = ['models/interiors/bloom_cafe_ultra.glb', 'models/districts/plaza_surroundings_ultra.glb',
    'models/districts/plaza_neighbors_ultra.glb',
    'models/destinations/santorini_terrace_ultra.glb',
    'models/destinations/aurora_igloos_ultra.glb',
    'models/destinations/kyoto_pavilion_ultra.glb',
    'models/arcade/indirect.png',
    ...arcadeMaps.map(path=>path.slice(1)),
    ...['close','middle','distant'].map(level=>'models/arcade/'+level+'.glb')]
  return {
    name: 'desktop-models',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = files.find(name => '/' + name === req.url?.split('?')[0])
        if (!file || !['GET', 'HEAD'].includes(req.method || '')) return next()
        const data = readFileSync(resolve('desktop-assets', file))
        res.setHeader('Content-Type', file.endsWith('.png') ? 'image/png' : 'model/gltf-binary')
        res.setHeader('Content-Length', data.length)
        res.setHeader('Cache-Control', 'no-cache')
        res.end(req.method === 'HEAD' ? undefined : data)
      })
    },
    generateBundle() {
      for (const fileName of files) {
        this.emitFile({type: 'asset', fileName, source: readFileSync(resolve('desktop-assets', fileName))})
      }
    }
  }
}

function dateeHostingPlugin(mode: string): Plugin {
  let isHosted = false
  return {
    name: 'datee-hosting-guard',
    configResolved(cfg) {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      const parsed = parseNakamaConfig({
        mode: cfg.mode,
        host: env.VITE_NAKAMA_HOST || process.env.VITE_NAKAMA_HOST,
        serverKey: env.VITE_NAKAMA_SERVER_KEY || process.env.VITE_NAKAMA_SERVER_KEY
      })
      isHosted = parsed.hosted
    },
    generateBundle() {
      if (!isHosted) return
      const headersPath = resolve('deploy/cloudflare-pages.headers.example')
      if (existsSync(headersPath)) {
        this.emitFile({ type: 'asset', fileName: '_headers', source: readFileSync(headersPath, 'utf8') })
      }
    }
  }
}

function dateeSwPlugin(): Plugin {
  return {
    name: 'datee-sw',
    generateBundle(_options, bundle) {
      const publicShell = [
        '/', '/index.html', '/manifest.webmanifest',
        '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/icon.svg'
      ]
      const assets = Object.keys(bundle)
        .filter(name => /\.(js|css|woff2)$/.test(name))
        .map(name => '/' + name)
        .sort()
      const precache = [...new Set([...publicShell, ...assets])]
      const version = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 12)
      const cacheName = `datee-shell-${version}`
      const source = `/* DateE versioned service worker — approved public shell only */
const CACHE = ${JSON.stringify(cacheName)};
const PREFIX = "datee-shell-";
const PRECACHE = ${JSON.stringify(precache)};
const FORBIDDEN = ["/v2/","/rpc/","/ws","/api/","/nakama","/profile","/chat","/family","/photo","/media","/garden","/resident","/social","/pilot","/access","/models/","/textures/"];
const PUBLIC_EXT = [".html",".js",".css",".svg",".png",".woff2",".glb",".webmanifest"];

function isAllowed(req) {
  if (req.method !== "GET" || req.headers.get("authorization")) return false;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return false;
  const path = url.pathname.toLowerCase();
  if (path === "/sw.js" || FORBIDDEN.some(seg => path.includes(seg))) return false;
  if (url.search && !url.search.startsWith("?v=")) return false;
  return path === "/" || path === "/index.html" || PUBLIC_EXT.some(ext => path.endsWith(ext));
}

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(PRECACHE))
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() =>
        caches.open(CACHE).then(c =>
          c.match("/index.html", { ignoreVary: true }).then(r => r || c.match("/", { ignoreVary: true }))
        )
      )
    );
    return;
  }
  if (!isAllowed(req)) return;
  event.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(req, { ignoreVary: true }).then(hit => {
        if (hit) return hit;
        return fetch(req).then(res => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            cache.put(req, copy).catch(() => {});
          }
          return res;
        });
      })
    )
  );
});
`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    }
  }
}

export default defineConfig(({ mode }) => ({
  root: 'web', plugins: [dateeHostingPlugin(mode), mode !== 'hosted' && desktopModels(), cityAssets(), react(), tailwind(), dateeSwPlugin()], assetsInclude: ['**/*.glb'],
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    fs: { allow: ['web', 'shared', 'node_modules'], deny: ['**/.local/**','**/.env*','**/.git/**'] }
  },
  preview: { host: '127.0.0.1', strictPort: true },
  build: { outDir: resolve('dist'), emptyOutDir: true }
}))
