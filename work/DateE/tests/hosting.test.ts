import test from 'node:test'
import assert from 'node:assert/strict'
import { isAllowedBrowserOrigin, parseNakamaConfig, retryDelayMs } from '../shared/hosting.ts'

test('parseNakamaConfig keeps loopback defaults for local and test modes', () => {
  assert.deepEqual(parseNakamaConfig({ mode: 'development' }), {
    hosted: false, host: '127.0.0.1', port: '7350', useSSL: false, serverKey: 'datee-local'
  })
  assert.deepEqual(parseNakamaConfig({ mode: 'test' }), {
    hosted: false, host: '127.0.0.1', port: '17350', useSSL: false, serverKey: 'datee-local'
  })
  assert.deepEqual(parseNakamaConfig({ mode: 'production' }), {
    hosted: false, host: '127.0.0.1', port: '7350', useSSL: false, serverKey: 'datee-local'
  })
})

test('parseNakamaConfig enforces valid TLS remote host and server key in hosted builds', () => {
  assert.deepEqual(
    parseNakamaConfig({ mode: 'hosted', host: 'datee-api.onrender.com', serverKey: 'public-client-key' }),
    { hosted: true, host: 'datee-api.onrender.com', port: '443', useSSL: true, serverKey: 'public-client-key' }
  )
  assert.throws(() => parseNakamaConfig({ mode: 'hosted' }), /VITE_NAKAMA_HOST/)
  assert.throws(() => parseNakamaConfig({ mode: 'hosted', host: 'https://datee-api.onrender.com', serverKey: 'public-client-key' }), /bare hostname/)
  assert.throws(() => parseNakamaConfig({ mode: 'hosted', host: 'localhost', serverKey: 'public-client-key' }), /remote public hostname/)
  assert.throws(() => parseNakamaConfig({ mode: 'hosted', host: '127.0.0.1', serverKey: 'public-client-key' }), /remote public hostname/)
  assert.throws(() => parseNakamaConfig({ mode: 'hosted', host: 'datee-api.onrender.com', serverKey: 'short' }), /VITE_NAKAMA_SERVER_KEY/)
})

test('isAllowedBrowserOrigin strictly matches exact HTTPS Pages origin in pilot mode', () => {
  assert.equal(isAllowedBrowserOrigin('https://datee.pages.dev', 'https://datee.pages.dev', 'pilot'), true)
  assert.equal(isAllowedBrowserOrigin('https://preview.datee.pages.dev', 'https://datee.pages.dev', 'pilot'), false)
  assert.equal(isAllowedBrowserOrigin('http://datee.pages.dev', 'https://datee.pages.dev', 'pilot'), false)
  assert.equal(isAllowedBrowserOrigin('https://evil.example', 'https://datee.pages.dev', 'pilot'), false)
  assert.equal(isAllowedBrowserOrigin('https://datee.pages.dev', '', 'pilot'), false)
  assert.equal(isAllowedBrowserOrigin('http://127.0.0.1:5173', '', 'dev'), true)
  assert.equal(isAllowedBrowserOrigin('https://evil.example', '', 'test'), false)
})

test('retryDelayMs grows bounded exponentially for Render wake-up', () => {
  assert.equal(retryDelayMs(0), 1500)
  assert.equal(retryDelayMs(1), 2700)
  assert.ok(retryDelayMs(10) <= 15000)
})
