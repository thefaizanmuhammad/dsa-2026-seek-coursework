const { spawn } = require('node:child_process')
const { mkdtemp, symlink } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { createInterface } = require('node:readline')

// One local read-only process per collection and warm function instance.
const engines = new Map()
async function start(collection) {
  const root = join(process.cwd(), 'native')
  const folder = await mkdtemp(join(tmpdir(), 'seek-'))
  if (collection === 'large') {
    // The only writable file the prebuilt catalog needs is its process lock.
    for (const name of [
      'documents',
      'indexes',
      'metadata.bin',
      'settings.bin',
    ]) {
      await symlink(join(root, 'demo', name), join(folder, name))
    }
  }
  return new Promise((resolve, reject) => {
    const server = spawn(join(root, 'seek'), [folder, '0', '--public'], {
      cwd: folder,
      env: {},
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    const timer = setTimeout(() => server.kill(), 15000)
    const stopped = () => {
      clearTimeout(timer)
      engines.delete(collection)
      reject(new Error('Engine failed to start'))
    }
    server.once('error', stopped)
    server.once('exit', stopped)
    createInterface({ input: server.stdout }).once('line', (line) => {
      const match = /^SEEK at (http:\/\/127\.0\.0\.1:\d+)$/.exec(line)
      if (!match) {
        server.kill()
        return
      }
      clearTimeout(timer)
      resolve(match[1])
    })
  })
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET')
    return res.status(405).json({ error: 'Read-only demo.' })
  const url = new URL(req.url, 'http://localhost')
  const route = req.query.endpoint || url.pathname.slice(5)
  if (
    typeof route !== 'string' ||
    !/^(documents(\/[0-9]+)?|search|suggest|path|nodes|compare)$/.test(route)
  )
    return res.status(404).json({ error: 'Unknown demo route.' })
  const collection =
    url.searchParams.get('collection') === 'large' ? 'large' : 'notes'
  const params = new URLSearchParams()
  for (const key of [
    'q',
    'mode',
    'limit',
    'offset',
    'sort',
    'page',
    'from',
    'to',
    'ids',
    'filter',
  ]) {
    if (url.searchParams.has(key)) params.set(key, url.searchParams.get(key))
  }
  if (params.toString().length > 4096)
    return res.status(400).json({ error: 'Query too long.' })
  try {
    if (!engines.has(collection)) engines.set(collection, start(collection))
    const origin = await engines.get(collection)
    const response = await fetch(origin + '/api/' + route + '?' + params, {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    return res.status(response.status).json(await response.json())
  } catch (error) {
    console.error('Demo engine unavailable', error.message)
    return res
      .status(503)
      .json({ error: 'The search engine is starting. Please retry.' })
  }
}
