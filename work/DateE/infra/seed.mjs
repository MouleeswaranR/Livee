import { Client } from '@heroiclabs/nakama-js'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
if (process.env.DATEE_MODE !== 'test' || process.env.DATEE_PORT !== '17350') throw Error('Test stack required')
const client = new Client('datee-local', '127.0.0.1', '17350', false)
const file = '.local/test/profiles.json'
if (!existsSync(file)) writeFileSync(file, JSON.stringify([
  { name: 'River', age: 27, device: randomUUID() },
  { name: 'Ash', age: 31, device: randomUUID() },
  { name: 'Sky', age: 25, device: randomUUID() }
]))
for (const profile of JSON.parse(readFileSync(file))) {
  const session = await client.authenticateDevice(profile.device, true, 'fixture_' + profile.name)
  await client.updateAccount(session, {display_name: profile.name + ' (demo, ' + profile.age + ')'})
  const action = process.argv[2] === 'reset' ? 'reset' : 'read'
  const visit = await client.rpc(session, 'plaza_v1', {action})
  if (visit.payload.scene.version !== 1 || (action === 'reset' && visit.payload.checkpoint)) throw Error('Fixture setup failed')
}
console.log('Three isolated adult fixtures ready.')
