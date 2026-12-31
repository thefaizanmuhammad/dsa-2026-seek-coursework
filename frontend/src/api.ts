export type Doc = {
  id: number
  title: string
  body: string
  links: number[]
  saved: boolean
  rank: number
  words: number
  filename: string
  incoming?: Doc[]
  outgoing?: Doc[]
  related?: Doc[]
  score?: number
  factor?: number
  details?: { word: string; weight: number; value: number }[]
}
export type Stats = {
  ms: number
  graph: number
  lookup: number
  ranking: number
  parse: number
  terms: string[]
  counts: number[]
  visited: number
  checked: number
  cached: number
  bytes: number
  miss: string
  fix: string
}
export type PageData = {
  items: Doc[]
  size: number
  total: number
  stats?: Stats
}
export const hosted = import.meta.env.VITE_PUBLIC_DEMO === 'true'
export const largeDemo =
  hosted && location.pathname.replace(/\/$/, '') === '/demo'
let credential = ''
function authorization(): Record<string, string> {
  return credential ? { Authorization: 'Bearer ' + credential } : {}
}
export async function unlock(key: string) {
  if (
    !['127.0.0.1', 'localhost'].includes(location.hostname) ||
    !/^[0-9a-f]{64}$/i.test(key)
  )
    throw Error('Select your local SEEK owner.key file.')
  const response = await fetch('/api/access', {
    headers: { Authorization: 'Bearer ' + key },
    redirect: 'error',
    cache: 'no-store',
  })
  if (!response.ok || (await response.json()).owner !== true)
    throw Error('The server did not accept this key.')
  credential = key
}
export function lock() {
  credential = ''
}
export async function download(doc: Doc) {
  const res = await fetch('/api/documents/' + doc.id + '/original', {
    headers: authorization(),
    redirect: 'error',
    cache: 'no-store',
  })
  if (!res.ok)
    throw Error('Could not download the original file. Check owner access.')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(await res.blob())
  link.download = doc.filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export async function api<T>(
  path: string,
  method = 'GET',
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const form = data instanceof FormData
  const url = new URL('/api/' + path, location.origin)
  if (largeDemo) url.searchParams.set('collection', 'large')
  const response = await fetch(url, {
    signal,
    method,
    redirect: 'error',
    headers: {
      ...authorization(),
      'X-Seek': '1',
      ...(form ? {} : { 'Content-Type': 'application/json' }),
    },
    body: form ? data : JSON.stringify(data),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || result === null)
    throw Error(result?.error ?? 'Check the local server and request size.')
  return result
}
export const message = (error: unknown) =>
  error instanceof TypeError
    ? 'Cannot reach SEEK. Check the local server.'
    : (error as Error).message
