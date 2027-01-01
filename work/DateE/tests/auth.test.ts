import test from 'node:test'
import assert from 'node:assert/strict'
import { REMEMBER_JWT_TYP, isRememberToken, parseRememberToken } from '../shared/auth.ts'

const b64u = (obj: object) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')

test('legacy remember token format validation and parsing', () => {
  const id = '123e4567-e89b-12d3-a456-426614174000'
  const secret = 'a'.repeat(64)
  const tok = `${id}.${secret}`
  assert.equal(isRememberToken(tok), true)
  assert.deepEqual(parseRememberToken(` ${tok.toUpperCase()} `), { id, token: tok, format: 'legacy' })
  assert.equal(isRememberToken('short.token'), false)
  assert.equal(isRememberToken(`${id}.${'z'.repeat(64)}`), false)
  assert.equal(parseRememberToken(null), null)
})

test('HS256 JWT remember token validation and parsing', () => {
  const jti = '123e4567-e89b-12d3-a456-426614174000'
  const sub = '987e6543-e21b-12d3-a456-426614174999'
  const exp = 1900000000
  const jwt = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ jti, sub, exp, typ: REMEMBER_JWT_TYP })}.sig_abc123`
  assert.equal(isRememberToken(jwt), true)
  assert.deepEqual(parseRememberToken(jwt), { id: jti, token: jwt, format: 'jwt', sub, exp })
  const wrongTyp = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ jti, sub, exp, typ: 'other' })}.sig`
  assert.equal(parseRememberToken(wrongTyp), null)
  const wrongAlg = `${b64u({ alg: 'none', typ: 'JWT' })}.${b64u({ jti, sub, exp, typ: REMEMBER_JWT_TYP })}.sig`
  assert.equal(parseRememberToken(wrongAlg), null)
})
