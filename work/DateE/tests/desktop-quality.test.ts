import test from 'node:test'
import assert from 'node:assert/strict'
import { isDesktopApp, readStreetQuality, writeStreetQuality } from '../web/desktop.ts'

function withWindow(desktop: boolean, stored?: string) {
  const store: Record<string, string> = {}
  if (stored !== undefined) store.streetQuality = stored
  const prevWindow = (globalThis as Record<string, unknown>).window
  const prevStorage = (globalThis as Record<string, unknown>).localStorage
  ;(globalThis as Record<string, unknown>).window = {
    innerWidth: 1280,
    ...(desktop ? { dateeDesktop: { isDesktop: true } } : {})
  }
  ;(globalThis as Record<string, unknown>).localStorage = store
  return {
    store,
    restore() {
      ;(globalThis as Record<string, unknown>).window = prevWindow
      ;(globalThis as Record<string, unknown>).localStorage = prevStorage
    }
  }
}

test('web environment blocks ultra quality and keeps full/low', () => {
  const env = withWindow(false, 'ultra')
  try {
    assert.equal(isDesktopApp(), false)
    assert.equal(readStreetQuality(), 'full')
    assert.equal(writeStreetQuality('ultra'), 'full')
    assert.equal(env.store.streetQuality, 'full')
    assert.equal(writeStreetQuality('low'), 'low')
    assert.equal(readStreetQuality(), 'low')
  } finally {
    env.restore()
  }
})

test('desktop environment unlocks ultra quality and preserves low/full', () => {
  const env = withWindow(true, 'ultra')
  try {
    assert.equal(isDesktopApp(), true)
    assert.equal(readStreetQuality(), 'ultra')
    assert.equal(writeStreetQuality('full'), 'full')
    assert.equal(readStreetQuality(), 'full')
    assert.equal(writeStreetQuality('ultra'), 'ultra')
    assert.equal(env.store.streetQuality, 'ultra')
  } finally {
    env.restore()
  }
})
