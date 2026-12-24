/**
 * A stand-in for the Amplify data API, for running shared houses without
 * Docker or an AWS account: the real migration in a real Postgres (PGlite),
 * called as the real `anon` role. It keeps nothing once it stops.
 *
 *   npm run dev:shared
 *
 * With Docker and the AWS CLI, use `aws amplifygen3 local run` instead. That is
 * the actual backend.
 */
import { spawn } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { PGlite } from '@electric-sql/pglite'

const port = Number(process.env.BACKEND_PORT ?? 5499)
const migrations = new URL('../migrations/', import.meta.url)
const db = await PGlite.create()
await db.exec('create role anon; create role authenticated; grant usage on schema public to anon, authenticated;')
for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(new URL(file, migrations), 'utf8'))

const corsFor = (req) => ({
  'access-control-allow-origin': req.headers.origin ?? '*',
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
})

/** Calls one public function by name, as `anon`, with named arguments. */
function call(fn, args) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role anon')
    const marks = args.map(([name], i) => name + ' => $' + (i + 1)).join(', ')
    const { rows } = await tx.query('select public.' + fn + '(' + marks + ') as out', args.map(([, value]) => value))
    return rows[0].out
  })
}

const server = createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { ...corsFor(req), 'content-type': 'application/json' })
    res.end(body === undefined ? undefined : JSON.stringify(body))
  }
  if (req.method === 'OPTIONS') return send(204)
  if (req.url.startsWith('/auth/')) return send(200, null) // Nobody signs in.
  const fn = /^\/rest\/rpc\/([a-z_]+)$/.exec(new URL(req.url, 'http://localhost').pathname)?.[1]
  if (!fn || req.method !== 'POST') return send(404, { code: 'PGRST202', message: 'No such function' })
  try {
    let text = ''
    for await (const part of req) text += part
    const args = Object.entries(JSON.parse(text || '{}'))
    if (args.some(([name]) => !/^[a-z_]+$/.test(name))) return send(400, { message: 'BAD_REQUEST' })
    send(200, await call(fn, args))
  } catch (e) {
    send(400, { code: e.code ?? 'P0001', message: e.message, details: null, hint: null })
  }
})

server.listen(port, 'localhost', () => {
  const env = { ...process.env, AMPLIFY_BACKEND_URL: 'http://localhost:' + port, AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'local' }
  const vite = spawn('npx', ['vite', ...process.argv.slice(2)], { stdio: 'inherit', env })
  vite.on('exit', (code) => process.exit(code ?? 0))
})
