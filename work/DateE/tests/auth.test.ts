import test from 'node:test'
import assert from 'node:assert/strict'
import { isRememberToken, parseRememberToken } from '../shared/auth.ts'

test('remember token format validation and parsing', () => {
  const id = '123e4567-e89b-12d3-a456-426614174000'
  const secret = 'a'.repeat(64)
  const tok = `${id}.${secret}`
  assert.equal(isRememberToken(tok), true)
  assert.deepEqual(parseRememberToken(` ${tok.toUpperCase()} `), { id, token: tok })
  assert.equal(isRememberToken('short.token'), false)
  assert.equal(isRememberToken(`${id}.${'z'.repeat(64)}`), false)
  assert.equal(parseRememberToken(null), null)
})
