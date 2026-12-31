import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
const mode = process.argv[2]
if (!['dev','test','restore'].includes(mode)) throw Error('Expected dev, test, or restore')
const folder = '.local/' + mode
mkdirSync(folder, { recursive:true })
const secret = () => randomBytes(24).toString('hex')
if (!existsSync(folder + '/db.env')) {
  const password = secret()
  writeFileSync(folder + '/nakama.yml', `name: datee
database:
  address:
    - "datee:${password}@postgres:5432/datee"
console:
  password: "${secret()}"
  signing_key: "${secret()}"
session:
  encryption_key: "${secret()}"
  refresh_encryption_key: "${secret()}"
socket:
  server_key: datee-local
runtime:
  http_key: "${secret()}"
  js_entrypoint: index.js
`)
  writeFileSync(folder + '/db.env', 'POSTGRES_PASSWORD=' + password + '\n')
}
