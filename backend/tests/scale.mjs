// Generates an isolated linked corpus and measures actual HTTP requests.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm, rename } from 'node:fs/promises'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const key = randomBytes(32).toString('hex')
const bundle = process.argv.includes('--bundle')
const keep = process.argv.includes('--keep')
const folder = await mkdtemp(
  join(bundle ? 'native' : keep ? 'data' : tmpdir(), 'seek-scale-'),
)
const size = 100000
let succeeded = false
let server, base

async function start() {
  const t = performance.now()
  server = spawn(process.argv[2], [folder, '0', '--empty'], {
    env: { ...process.env, SEEK_OWNER_KEY: key },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const [line] = await Promise.race([
    once(createInterface({ input: server.stdout }), 'line'),
    once(server, 'exit').then(() => {
      throw Error('Start failed')
    }),
  ])
  base = line.slice(8) + '/api/'
  console.log('Ready in ms', Math.round(performance.now() - t))
}
async function stop() {
  if (server?.exitCode === null && !server.killed) {
    let done = once(server, 'exit')
    server.kill()
    await done
  }
}
async function call(path, data, method = data ? 'POST' : 'GET', status = 200) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'X-Seek': '1',
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + key,
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(120000),
  })
  const json = await res.json()
  assert.equal(res.status, status, json.error ?? path)
  return json
}
const record = (id) => ({
  title: 'Field guide entry' + id,
  body:
    'Regional survey zone' +
    (id % 100) +
    ' area' +
    (id % 317) +
    ' ' +
    (id % 2 ? 'forest' : 'river') +
    ' ' +
    (id % 5 ? 'summer' : 'winter') +
    ' algorithm ' +
    Array.from(
      { length: 38 },
      (_, j) => 'species' + ((id * 17 + j * 107) % 10007),
    ).join(' '),
  links: id === 1 ? [] : id === 2 ? [1] : [id - 1, Math.floor(id / 2)],
})
try {
  await start()
  const begin = performance.now()
  for (let i = 0; i < size; i += 1000) {
    const res = await call(
      'batch',
      Array.from({ length: 1000 }, (_, j) => record(i + j + 1)),
    )
    assert.equal(res.total, i + 1000)
    if (res.total % 20000 === 0)
      console.log(
        'Indexed',
        res.total,
        'in',
        ((performance.now() - begin) / 1000).toFixed(2),
        's',
      )
  }
  await call('documents', record(size + 1), 'POST', 400)
  await stop()
  await start()
  let results = await call('documents?page=1&offset=99999')
  assert.equal(results.size, size)
  assert.equal(results.items[0].id, 1)
  for (const id of [1, 999, 1000, 1001, 75040, 100000])
    assert.equal((await call('documents/' + id)).body, record(id).body)
  const queries = [
    ['entry99999', 1],
    ['forest AND winter', 10000],
    ['zone1', 1000],
    ['river NOT winter', 40000],
    ['(forest OR river) AND winter', 20000],
    ['algorithm', size],
    ['missing', 0],
  ]
  let times = [],
    http = []
  for (let rep = 0; rep < 11; rep++)
    for (const [q, total] of queries) {
      const t = performance.now()
      const r = await call('search?page=1&q=' + encodeURIComponent(q))
      const elapsed = performance.now() - t
      assert.equal(r.total, total, q)
      assert.ok(r.items.length <= 24)
      if (!rep) console.log(q, total, r.stats.ms, 'ms')
      else {
        times.push(r.stats.ms)
        http.push(elapsed)
      }
    }
  for (const list of [times, http]) {
    list.sort((a, b) => a - b)
    console.log(
      list === times ? 'Engine' : 'HTTP',
      'median / p95 ms',
      list[35],
      list[66],
    )
  }
  const comparison = await call('compare?q=forest%20AND%20winter')
  assert.equal(comparison.count, 10000)
  console.log('forest AND winter comparison', comparison)
  assert.equal((await call('search?page=1&q=algoritm')).stats.fix, 'algorithm')
  assert.equal((await call('path?from=100000&to=1')).at(-1), 1)
  if (!bundle && !keep) {
    await call(
      'documents/100000',
      { ...record(size), body: 'editedentry' },
      'PUT',
    )
    assert.equal((await call('search?q=editedentry'))[0].id, size)
    await call('documents/1', null, 'DELETE')
    await call('documents', record(size + 1))
    await stop()
    await start()
    assert.equal((await call('search?page=1&q=editedentry')).total, 1)
    assert.equal((await call('search?page=1&q=entry1')).total, 0)
    assert.equal((await call('documents?page=1')).size, size)
  }
  succeeded = true
  console.log('Scale test passed')
} finally {
  await stop()
  if (bundle && succeeded) await rename(folder, 'native/demo')
  else if (keep && succeeded) console.log('Demo folder', folder)
  else await rm(folder, { recursive: true, force: true })
}
