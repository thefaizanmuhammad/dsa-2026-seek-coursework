import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, appendFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const folder = await mkdtemp(join(tmpdir(), 'seek-'))
const file = folder
const key = randomBytes(32).toString('hex')
async function withServer(run, mode = 'owner') {
  const server = spawn(
    process.argv[2],
    [file, '0', ...(mode === 'public' ? ['--public'] : [])],
    {
      env: { ...process.env, SEEK_OWNER_KEY: mode === 'unset' ? '' : key },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  )
  const exit = once(server, 'exit')
  try {
    const lines = createInterface({ input: server.stdout })
    const [line] = await Promise.race([
      once(lines, 'line'),
      exit.then(() => {
        throw Error('Server stopped before binding')
      }),
    ])
    assert.match(line, /^SEEK at http:\/\/127\.0\.0\.1:\d+$/)
    const base = line.slice(8)
    const built = existsSync(
      new URL('../../frontend/dist/index.html', import.meta.url),
    )
    if (built || mode !== 'owner') {
      for (const route of ['/admin', '/admin/']) {
        const page = await fetch(base + route)
        assert.equal(page.status, mode === 'owner' ? 200 : 404)
        if (mode === 'owner') {
          assert.equal(page.headers.get('cache-control'), 'no-store')
          assert.match(page.headers.get('x-robots-tag'), /noindex/)
          assert.ok(!(await page.text()).includes(key))
        }
      }
    }
    async function request(path, method = 'GET', data, status = 200) {
      const res = await fetch(base + '/api/' + path, {
        method,
        headers: {
          'X-Seek': '1',
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + key,
        },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(6000),
      })
      assert.equal(res.status, status, path)
      return res.json()
    }
    const access = await request('access')
    assert.equal(access.owner, mode === 'owner')
    assert.equal(access.readOnly, mode !== 'owner')
    for (const token of [
      '',
      randomBytes(32).toString('hex'),
      ...(mode === 'owner' ? [] : [key]),
    ]) {
      for (const [method, path] of [
        ['DELETE', 'documents/1'],
        ['POST', 'batch'],
        ['POST', 'documents'],
        ['PUT', 'documents/1'],
        ['PATCH', 'documents/1'],
        ['GET', 'documents/1/original'],
        ['GET', 'documents?saved=1'],
      ]) {
        const res = await fetch(base + '/api/' + path, {
          method,
          headers: {
            'X-Seek': '1',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
          },
        })
        assert.equal(res.status, 403, method + ' ' + path)
      }
    }
    await run(request)
  } finally {
    server.kill()
    await exit
  }
}
try {
  for (const mode of ['public', 'unset'])
    await withServer(async (request) => {
      assert.equal((await request('documents')).length, 12)
      assert.equal((await request('documents/1')).id, 1)
      assert.ok((await request('search?q=graph')).length)
    }, mode)
  let id
  await withServer(async (request) => {
    const docs = await request('documents')
    assert.equal(docs.length, 12)
    await request('search?q=graph%20AND', 'GET', undefined, 400)
    await request('search?q=%28graph', 'GET', undefined, 400)
    const ranked = await request(
      'search?page=1&q=graph%20AND%20%28queue%20OR%20stack%29',
    )
    assert.ok(ranked.total > 0)
    for (const hit of ranked.items)
      assert.ok(
        Math.abs(
          hit.details.reduce((sum, d) => sum + d.value, 0) * hit.factor -
            hit.score,
        ) < 1e-6,
      )
    assert.equal(
      (await request('search?page=1&q=algoritm')).stats.fix,
      'algorithm',
    )
    assert.equal(
      (await request('search?page=1&q=NOT%20graph')).total +
        (await request('search?page=1&q=graph')).total,
      docs.length,
    )
    assert.deepEqual(await request('documents?filter=traversal'), [docs[0]])
    assert.equal((await request('documents?page=1&offset=11')).items.length, 1)
    const note = {
      title: 'Test document',
      body: 'OrchidRiver graph',
      links: [12],
    }
    await request('documents', 'POST', { ...note, links: [9999] }, 400)
    await request('documents', 'POST', note)
    id = (await request('documents'))[0].id
    assert.deepEqual(await request('suggest?q=orchidr'), ['orchidriver'])
    assert.equal(
      (await request('search?q=graph%20orchidriver&mode=all'))[0].id,
      id,
    )
    assert.deepEqual(await request('path?from=' + id + '&to=7'), [id, 12, 7])
    await request('documents/' + id, 'PATCH', { saved: true })
    await request('documents/' + id, 'PUT', { ...note, title: 'Updated title' })
    // An edit with a missing destination must leave the saved revision intact.
    await request(
      'documents/' + id,
      'PUT',
      { title: 'Rejected edit', body: 'Discarded text', links: [9999] },
      400,
    )
  })
  await appendFile(join(folder, 'metadata.bin'), 'unpublished tail')
  await withServer(async (request) => {
    const [note] = await request('documents')
    assert.equal(note.title, 'Updated title')
    assert.equal(note.saved, true)
    const restored = await request('documents/' + id)
    assert.equal(restored.body, 'OrchidRiver graph')
    assert.deepEqual(restored.links, [12])
    await request('documents/12', 'DELETE')
    assert.deepEqual((await request('documents'))[0].links, [])
    await request('documents/' + id, 'DELETE')
    assert.deepEqual(await request('search?q=orchidriver'), [])
    await request('documents/' + id, 'DELETE', undefined, 404)
  })
} finally {
  await rm(folder, { recursive: true, force: true })
}
