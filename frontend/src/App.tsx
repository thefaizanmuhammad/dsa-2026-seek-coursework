import About from './About'
import { hosted, largeDemo } from './api'
import { Insights, Explanation } from './Insights'
import { Moon, Sun, Info, Lock } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { moveLandscape, reducedMotion, useNavIndicator } from './motion'
import './motion.css'
import {
  Search,
  Library,
  Bookmark,
  Waypoints,
  Plus,
  ArrowRight,
  Link2,
  X,
  BookOpen,
  ArrowUpRight,
  FileText,
} from 'lucide-react'
import { api, message, type Doc, type PageData } from './api'
import Graph from './Graph'
import Reader from './Reader'
import Cover from './Cover'

const pages = [
  ['Search', Search],
  ['Library', Library],
  ['Link graph', Waypoints],
  ['Saved', Bookmark],
  ['About', Info],
] as const
type Page = (typeof pages)[number][0]
export default function App({ signOut }: { signOut?: () => void }) {
  const owner = Boolean(signOut)
  const [page, setPage] = useState<Page>(
    location.hash === '#about' ? 'About' : 'Search',
  )
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState('any')
  const [sort, setSort] = useState('new')
  const [dark, setDark] = useState(
    () => localStorage.getItem('seek-theme') === 'dark',
  )
  const navigation = useNavIndicator(page)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('seek-theme', dark ? 'dark' : 'light')
  }, [dark])
  function toggleTheme() {
    const toggle = () => setDark((value) => !value)
    if (reducedMotion.matches || !document.startViewTransition) return toggle()
    document.startViewTransition(() => flushSync(toggle))
  }
  const [data, setData] = useState<PageData>({ items: [], total: 0, size: 0 })
  const [offset, setOffset] = useState(0)
  const [refresh, update] = useState(0)
  const [selected, setSelected] = useState<Doc>()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [active, change] = useState<number | null>(null)
  const [focused, focus] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const field = useRef<HTMLInputElement>(null)
  const home = page === 'Search' && !query
  const limit = home ? 4 : 24
  const endpoint =
    (query ? 'search' : 'documents') +
    '?page=1&q=' +
    encodeURIComponent(query) +
    '&mode=' +
    mode +
    '&sort=' +
    sort +
    '&saved=' +
    Number(page === 'Saved') +
    '&offset=' +
    offset +
    '&limit=' +
    limit
  const loading = status !== endpoint && !error
  const docs = data.items
  const shown = docs
  async function setActive(id: number | null) {
    if (id) {
      try {
        setSelected(await api<Doc>('documents/' + id))
      } catch (e) {
        setError(message(e))
        return
      }
    } else setSelected(undefined)
    change(id)
  }
  useEffect(() => {
    const controller = new AbortController()
    api<PageData>(endpoint, 'GET', undefined, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          if (offset && offset >= next.total) {
            setOffset(Math.max(0, offset - limit))
            return
          }
          setData(next)
          setStatus(endpoint)
          setError('')
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(message(e))
          setData({ items: [], size: 0, total: 0 })
        }
      })
    return () => controller.abort()
  }, [endpoint, refresh, limit, offset])
  function navigate(next: Page, term = '') {
    if (next === 'About' || location.hash === '#about')
      history.replaceState(
        null,
        '',
        location.pathname + (next === 'About' ? '#about' : ''),
      )
    setSuggestions([])
    setOffset(0)
    setError('')
    update((x) => x + 1)
    setPage(next)
    setInput(term)
    setQuery(term)
    focus(false)
    field.current?.blur()
    setSort('new')
    setMode('any')
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        active !== null ||
        e.key !== '/' ||
        document.activeElement === field.current
      )
        return
      e.preventDefault()
      if (field.current) {
        field.current.focus()
        return
      }
      navigate('Search')
      requestAnimationFrame(() => field.current?.focus())
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [active, page])
  async function reload() {
    update((x) => x + 1)
  }
  useEffect(() => {
    if (!focused || !input.trim() || /\s$/.test(input)) return
    let current = true
    const timer = setTimeout(
      () =>
        api<string[]>('suggest?q=' + encodeURIComponent(input))
          .then((list) => {
            if (current)
              setSuggestions(
                list
                  .map((word) => input.replace(/\S+$/, word))
                  .filter((t) => t !== input),
              )
          })
          .catch(() => {}),
      120,
    )
    return () => {
      clearTimeout(timer)
      current = false
    }
  }, [input, focused, docs])
  async function toggle(d: Doc) {
    try {
      await api('documents/' + d.id, 'PATCH', { saved: !d.saved })
      await reload()
    } catch (e) {
      setError(message(e))
    }
  }
  function search(term: string) {
    navigate('Search', term.trim())
  }
  const examples = docs.some((d) => /^Field guide entry\d+$/.test(d.title))
    ? ['forest AND winter', 'river NOT summer', 'zone1']
    : ['Graph traversal', 'Binary search', 'Hash tables']
  const searchbar = (
    <form
      className="searchBox"
      onSubmit={(e) => {
        e.preventDefault()
        search(input)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) focus(false)
      }}
    >
      <Search size={23} />
      <input
        ref={field}
        type="text"
        aria-label="Search documents"
        maxLength={120}
        placeholder="Search documents, topics, or keywords..."
        title="Use AND, OR, NOT and parentheses"
        value={input}
        onChange={(e) => {
          setInput(e.target.value)
          setSuggestions([])
          focus(true)
        }}
        onFocus={() => focus(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') focus(false)
        }}
      />
      {input ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            if (query) search('')
            setSuggestions([])
            setInput('')
            field.current?.focus()
          }}
        >
          <X size={19} />
        </button>
      ) : (
        <kbd>/</kbd>
      )}
      <button className="go" aria-label="Run search">
        <ArrowRight size={24} />
      </button>
      {focused && suggestions.length > 0 && (
        <div className="suggestions">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => search(s)}>
              <Search size={16} />
              {s}
            </button>
          ))}
        </div>
      )}
    </form>
  )
  return (
    <>
      <header>
        <div className="bar wrap">
          <button className="brand" onClick={() => navigate('Search')}>
            <img src="/seek.svg" alt="" />
            Seek
          </button>
          <nav ref={navigation}>
            {pages
              .filter(([name]) => owner || name !== 'Saved')
              .map(([name, Icon]) => (
                <button
                  key={name}
                  aria-current={page === name ? 'page' : undefined}
                  onClick={() => navigate(name)}
                >
                  <Icon size={18} />
                  {name}
                </button>
              ))}
          </nav>
          <div className="tools">
            {hosted && (
              <a className="primary add" href={largeDemo ? '/' : '/demo'}>
                {largeDemo ? 'Study notes' : '100k demo'}
              </a>
            )}
            <button
              className="theme"
              aria-label={dark ? 'Light mode' : 'Dark mode'}
              onClick={toggleTheme}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            {owner && (
              <button
                className="adminLock"
                aria-label="Lock library"
                title="Lock library"
                onClick={signOut}
              >
                <Lock size={16} />
                <span>Lock</span>
              </button>
            )}
            {owner && (
              <button className="primary add" onClick={() => setActive(0)}>
                <Plus size={19} />
                Add document
              </button>
            )}
          </div>
        </div>
      </header>
      <main key={home ? 'home' : page}>
        {home && (
          <section
            className="hero"
            onPointerMove={moveLandscape}
            onPointerLeave={moveLandscape}
          >
            <div className="landscape" aria-hidden="true" />
            <h1>Search your library</h1>
            {searchbar}
            {data.size > 0 && (
              <div className="examples">
                Try{' '}
                {examples.map((t) => (
                  <button key={t} onClick={() => search(t)}>
                    {t}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
        <div className="wrap content">
          {error && (
            <div role="alert">
              {error}
              <button
                onClick={() => reload().catch((e) => setError(message(e)))}
              >
                Retry
              </button>
            </div>
          )}
          {page === 'About' ? (
            <About search={search} />
          ) : page === 'Link graph' ? (
            <Graph
              key={refresh}
              docs={docs}
              size={data.size}
              open={setActive}
            />
          ) : (
            <>
              {query && (
                <>
                  {searchbar}
                  <p className="hint">
                    Combine terms with AND, OR, NOT and parentheses. Try{' '}
                    <button
                      onClick={() => search('graph AND (queue OR stack)')}
                    >
                      graph AND (queue OR stack)
                    </button>
                  </p>
                </>
              )}
              {query && data.stats && !loading && (
                <>
                  <Insights
                    key={endpoint}
                    request={endpoint.replace('search?', 'compare?')}
                    stats={data.stats}
                    size={data.size}
                    total={data.total}
                  />
                  {data.stats.fix && (
                    <button
                      className="correction"
                      onClick={() =>
                        search(
                          query.replace(
                            new RegExp('\\b' + data.stats!.miss + '\\b', 'i'),
                            data.stats!.fix,
                          ),
                        )
                      }
                    >
                      Did you mean <b>{data.stats.fix}</b>?
                    </button>
                  )}
                </>
              )}
              <div className="sectionHead">
                <h2>
                  {home ? 'Recently added' : query ? 'Search results' : page}
                  {!home && <small>{data.total.toLocaleString()}</small>}
                </h2>
                {home ? (
                  <button
                    className="textAction"
                    onClick={() => navigate('Library')}
                  >
                    View library{' '}
                    {data.size > 1000 && '(' + data.size.toLocaleString() + ')'}{' '}
                    <ArrowRight size={17} />
                  </button>
                ) : query ? (
                  <select
                    aria-label="Match terms"
                    value={mode}
                    onChange={(e) => {
                      setOffset(0)
                      setMode(e.target.value)
                    }}
                  >
                    <option value="any">Any word</option>
                    <option value="all">All words</option>
                  </select>
                ) : (
                  <select
                    aria-label="Sort documents"
                    value={sort}
                    onChange={(e) => {
                      setOffset(0)
                      setSort(e.target.value)
                    }}
                  >
                    <option value="new">Newest first</option>
                    <option value="rank">PageRank</option>
                    <option value="title">Title A–Z</option>
                  </select>
                )}
              </div>
              {loading ? (
                <p role="status">Loading…</p>
              ) : !shown.length ? (
                <div className="empty">
                  <BookOpen />
                  <h3>
                    {query
                      ? 'No documents found'
                      : page === 'Saved'
                        ? 'No saved documents'
                        : 'Your library is empty'}
                  </h3>
                  <p>
                    {query
                      ? 'Try another keyword or match any word.'
                      : page === 'Saved'
                        ? 'Select the bookmark on a document to save it here.'
                        : 'Add a document to start searching.'}
                  </p>
                </div>
              ) : (
                <div key={endpoint} className={query ? 'results' : 'cards'}>
                  {shown.map((doc, index) => (
                    <article
                      key={doc.id}
                      style={
                        query
                          ? { animationDelay: Math.min(index, 5) * 32 + 'ms' }
                          : undefined
                      }
                    >
                      <button
                        className="card"
                        onClick={() => setActive(doc.id)}
                      >
                        <Cover id={doc.id} />
                        <div className="details">
                          <h3>{doc.title}</h3>
                          {query && <p>{snippet(doc.body, query)}</p>}
                          <div className="meta">
                            <FileText />
                            {doc.words} words <span />
                            <Link2 />
                            {doc.links.length}{' '}
                            {doc.links.length === 1 ? 'link' : 'links'}
                            {query && (
                              <>
                                {' '}
                                <span />
                                Score {doc.score?.toFixed(2)}
                              </>
                            )}
                            {sort === 'rank' && (
                              <>
                                {' '}
                                <span />
                                {(doc.rank * 100).toFixed(1)}%
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                      {owner && (
                        <button
                          className="bookmark"
                          aria-label={
                            (doc.saved ? 'Unsave ' : 'Save ') + doc.title
                          }
                          aria-pressed={doc.saved}
                          onClick={() => toggle(doc)}
                        >
                          <Bookmark
                            size={17}
                            fill={doc.saved ? 'currentColor' : 'none'}
                          />
                        </button>
                      )}
                      {query && <Explanation doc={doc} />}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
          {!home &&
            page !== 'About' &&
            page !== 'Link graph' &&
            data.total > limit && (
              <div className="pager">
                <button
                  disabled={!offset}
                  onClick={() => {
                    setOffset(offset - limit)
                    window.scrollTo(0, 0)
                  }}
                >
                  Previous
                </button>
                <label>
                  Page{' '}
                  <input
                    key={offset}
                    type="number"
                    min="1"
                    max={Math.ceil(data.total / limit)}
                    defaultValue={1 + offset / limit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                    onBlur={(e) => {
                      if (
                        e.currentTarget.value &&
                        e.currentTarget.validity.valid
                      ) {
                        setOffset((Number(e.target.value) - 1) * limit)
                        window.scrollTo(0, 0)
                      }
                    }}
                  />{' '}
                  of {Math.ceil(data.total / limit)}
                </label>
                <button
                  disabled={offset + limit >= data.total}
                  onClick={() => {
                    setOffset(offset + limit)
                    window.scrollTo(0, 0)
                  }}
                >
                  Next
                </button>
              </div>
            )}
          {data.size > 0 && (
            <footer>
              <span>{data.size.toLocaleString()} documents indexed</span>
              <button
                onClick={() =>
                  navigate(page === 'Link graph' ? 'Library' : 'Link graph')
                }
              >
                {page === 'Link graph'
                  ? 'Browse library'
                  : 'Explore link graph'}
                <ArrowUpRight size={16} />
              </button>
            </footer>
          )}
        </div>
      </main>
      {active !== null && (
        <Reader
          owner={owner}
          key={active}
          doc={selected}
          docs={docs}
          open={setActive}
          reload={async (id?: number) => {
            await reload()
            if (id) await setActive(id)
          }}
        />
      )}
    </>
  )
}
function snippet(body: string, query: string) {
  const terms = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  const parts = body.split(/([\p{L}\p{N}]+)/u)
  const found = parts.findIndex((word) => terms.includes(word.toLowerCase()))
  const start = Math.max(0, found - 14)
  return (
    <>
      {start > 0 ? '…' : ''}
      {parts
        .slice(start, start + 50)
        .map((word, i) =>
          terms.includes(word.toLowerCase()) ? (
            <mark key={i}>{word}</mark>
          ) : (
            word
          ),
        )}
      {parts.length > start + 50 ? '…' : ''}
    </>
  )
}
