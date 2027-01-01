import test from 'node:test'
import assert from 'node:assert/strict'
import { formatReminderPreview, isCacheableRequest, shouldOfferInstall } from '../shared/pwa.ts'

const origin = 'http://127.0.0.1:5177'

test('service worker cache policy allows only public same-origin shell assets and rejects private data', () => {
  for (const ok of ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon.svg', '/assets/index-123.js', '/assets/style-abc.css', '/assets/font.woff2', '/assets/sunset-abc.webp', '/assets/lighthouse-1.glb']) {
    assert.equal(isCacheableRequest(origin, origin + ok, 'GET', false), true, ok)
  }
  for (const bad of [
    origin + '/sw.js',
    origin + '/v2/rpc/resident_v2',
    origin + '/v2/storage',
    origin + '/ws?token=abc',
    origin + '/api/photos/private.png',
    origin + '/chat/123',
    origin + '/family/album.png',
    origin + '/profile/me.html',
    origin + '/garden/secret',
    origin + '/assets/index.js?token=secret',
    'http://127.0.0.1:17350/v2/rpc/cafe_v3'
  ]) {
    assert.equal(isCacheableRequest(origin, bad, 'GET', false), false, bad)
  }
  assert.equal(isCacheableRequest(origin, origin + '/assets/index.js', 'POST', false), false)
  assert.equal(isCacheableRequest(origin, origin + '/assets/index.js', 'GET', true), false)
})

test('install prompt offers only after a meaningful experience or scheduled date', () => {
  assert.equal(shouldOfferInstall({ hasMeaningfulExperience: false, hasScheduledDate: false, dismissed: false, installed: false }), false)
  assert.equal(shouldOfferInstall({ hasMeaningfulExperience: true, hasScheduledDate: false, dismissed: false, installed: false }), true)
  assert.equal(shouldOfferInstall({ hasMeaningfulExperience: false, hasScheduledDate: true, dismissed: false, installed: false }), true)
  assert.equal(shouldOfferInstall({ hasMeaningfulExperience: true, hasScheduledDate: true, dismissed: true, installed: false }), false)
  assert.equal(shouldOfferInstall({ hasMeaningfulExperience: true, hasScheduledDate: true, dismissed: false, installed: true }), false)
})

test('reminder previews hide private details when discreet', () => {
  const hidden = formatReminderPreview('beach', 1800086400000, true)
  assert.equal(hidden.title, 'DateE reminder')
  assert.ok(!hidden.body.toLowerCase().includes('beach'))
  const detailed = formatReminderPreview('beach', 1800086400000, false)
  assert.ok(detailed.body.includes('Sunset Beach'))
})
