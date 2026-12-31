import { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
} from 'lucide-react'
import { api, message, type Doc } from './api'
import Picker from './Picker'
import GraphCanvas from './GraphCanvas'
import './graph.css'

const directCount = 6
const pathSteps = 5

function Pager({
  page,
  pages,
  change,
}: {
  page: number
  pages: number
  change: (p: number) => void
}) {
  if (pages <= 1) return null
  return (
    <div className="graphPager">
      {pages > 3 && (
        <button
          aria-label="First group"
          disabled={!page}
          onClick={() => change(0)}
        >
          <ChevronsLeft size={18} />
        </button>
      )}
      <button
        aria-label="Previous group"
        disabled={!page}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      {(page + 1).toLocaleString()} of {pages.toLocaleString()}
      <button
        aria-label="Next group"
        disabled={page + 1 >= pages}
        onClick={() => change(page + 1)}
      >
        <ChevronRight size={18} />
      </button>
      {pages > 3 && (
        <button
          aria-label="Last group"
          disabled={page + 1 >= pages}
          onClick={() => change(pages - 1)}
        >
          <ChevronsRight size={18} />
        </button>
      )}
    </div>
  )
}

export default function Graph({
  docs,
  size,
  open,
}: {
  docs: Doc[]
  size: number
  open: (id: number) => void
}) {
  const [chosen, setChosen] = useState<Doc>()
  const [target, setTarget] = useState<Doc>()
  const [direct, setDirect] = useState(false)
  const [page, setPage] = useState(0)
  const [replay, setReplay] = useState(0)
  const [error, setError] = useState('')
  const [path, setPath] = useState<number[]>()
  const [extra, setExtra] = useState<Doc[]>([])
  const source = chosen ?? docs[0]
  const route = Boolean(path?.length)
  const mode = route ? 'path' : direct ? 'direct' : 'all'

  function destination(doc?: Doc) {
    setPage(0)
    setTarget(doc)
    setPath(undefined)
    setError('')
  }
  function start(doc: Doc) {
    setChosen(doc)
    destination()
  }

  useEffect(() => {
    if (!source || !target) return
    const controller = new AbortController()
    api<number[]>(
      'path?from=' + source.id + '&to=' + target.id,
      'GET',
      undefined,
      controller.signal,
    )
      .then((ids) => {
        if (!controller.signal.aborted) setPath(ids)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e))
      })
    return () => controller.abort()
  }, [source, target])

  // Only fetch titles and link data for the current view, even on very long paths.
  const from = page * (route ? pathSteps : directCount)
  const group = route
    ? path!.slice(from, from + pathSteps + 1)
    : direct
      ? (source?.links.slice(from, from + directCount) ?? [])
      : (source?.links.slice(0, 17) ?? [])
  const known = new Map(docs.map((doc) => [doc.id, doc]))
  if (source) known.set(source.id, source)
  if (target) known.set(target.id, target)
  const missing = group.filter((id) => !known.has(id)).join(',')
  useEffect(() => {
    if (!missing) return
    const controller = new AbortController()
    api<Doc[]>('nodes?ids=' + missing, 'GET', undefined, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setExtra(rows)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e))
      })
    return () => controller.abort()
  }, [missing])
  if (!source) return <p>Add a document to explore the graph.</p>

  const all = new Map([...known, ...extra.map((d) => [d.id, d] as const)])
  const groupDocs = group
    .map((id) => all.get(id))
    .filter((d): d is Doc => Boolean(d))
  const loading = groupDocs.length !== group.length || (target && !path)
  const view = [
    source,
    ...groupDocs,
    ...docs.filter((d) => d.links.includes(source.id)),
    ...docs,
  ]
  const visible = route
    ? groupDocs
    : direct
      ? [source, ...groupDocs]
      : Array.from(new Map(view.map((d) => [d.id, d])).values()).slice(0, 18)
  const options = (exclude?: number) =>
    Array.from(all.values())
      .filter((d) => d.id !== exclude)
      .map((d) => (
        <option key={d.id} value={d.id}>
          {d.title}
        </option>
      ))
  const pages = route
    ? Math.ceil((path!.length - 1) / pathSteps)
    : Math.ceil(source.links.length / directCount)
  const pager = (
    <Pager
      page={page}
      pages={pages}
      change={(p) => {
        setPage(p)
        setError('')
      }}
    />
  )
  const switchView = (showDirect: boolean) => {
    setDirect(showDirect)
    destination()
  }
  return (
    <>
      <h2>Link graph</h2>
      <div className="graph">
        <GraphCanvas
          docs={visible}
          mode={mode}
          context={docs}
          start={start}
          source={source.id}
          target={target?.id}
          replay={replay}
          switchView={switchView}
          loading={Boolean(loading && !error)}
        />
        <aside>
          <div className="graphSource">
            <label htmlFor="graph-start">Starting document</label>
            <span>
              {size.toLocaleString()} {size === 1 ? 'document' : 'documents'}
            </span>
          </div>
          <select
            id="graph-start"
            value={source.id}
            onChange={(e) => start(all.get(Number(e.target.value))!)}
          >
            {options()}
          </select>
          {size > 24 && <Picker choose={start} />}
          <p>
            PageRank {(source.rank * 100).toFixed(2)}% · {source.links.length}{' '}
            outgoing {source.links.length === 1 ? 'link' : 'links'}
          </p>
          <button className="textAction" onClick={() => open(source.id)}>
            Open document <ArrowUpRight size={16} />
          </button>

          <div className="graphDestination">
            <label htmlFor="graph-end">Shortest path to</label>
            {target && (
              <button className="textAction" onClick={() => destination()}>
                <X size={15} />
                Clear
              </button>
            )}
          </div>
          <select
            id="graph-end"
            value={target?.id ?? 0}
            onChange={(e) => destination(all.get(Number(e.target.value)))}
          >
            <option value={0}>Choose a document</option>
            {options(source.id)}
          </select>
          {size > 24 && <Picker choose={destination} exclude={[source.id]} />}
          {error && <p role="alert">{error}</p>}
          <div aria-live="polite">
            {loading && !error ? (
              <p>Loading connections…</p>
            ) : target && path?.length === 0 ? (
              <p>No directed path connects these documents.</p>
            ) : route && path ? (
              <>
                <div className="graphSummary">
                  <strong>
                    {(path.length - 1).toLocaleString()}{' '}
                    {path.length === 2 ? 'step' : 'steps'}
                  </strong>
                  <button
                    className="textAction"
                    onClick={() => setReplay((v) => v + 1)}
                  >
                    <RotateCcw size={16} />
                    Replay {pages > 1 ? 'section' : 'path'}
                  </button>
                </div>
                <ol className="graphSteps" key={page + '-' + replay}>
                  {groupDocs.map((doc, i) => (
                    <li key={doc.id} style={{ animationDelay: i * 400 + 'ms' }}>
                      <button className="step" onClick={() => open(doc.id)}>
                        <span
                          className={
                            doc.id === source.id
                              ? 'first'
                              : doc.id === target?.id
                                ? 'last'
                                : ''
                          }
                        >
                          {doc.id}
                        </span>
                        {doc.title}
                      </button>
                    </li>
                  ))}
                </ol>
                {pages > 1 && (
                  <p>
                    Steps {(from + 1).toLocaleString()}–
                    {(from + groupDocs.length - 1).toLocaleString()} of{' '}
                    {(path.length - 1).toLocaleString()}
                  </p>
                )}
                {pager}
              </>
            ) : direct ? (
              <>
                <div className="graphSummary">
                  <strong>Direct links</strong>
                  {pager}
                </div>
                {groupDocs.length ? (
                  groupDocs.map((doc) => (
                    <button
                      key={doc.id}
                      className="graphLink"
                      onClick={() => start(doc)}
                    >
                      {doc.title}
                      <ArrowRight size={17} />
                    </button>
                  ))
                ) : (
                  <p>This document has no outgoing links.</p>
                )}
              </>
            ) : (
              !target && <p>Pick a destination to see the shortest path.</p>
            )}
          </div>
          {mode === 'all' && size > visible.length && (
            <p>
              Showing {visible.length} documents. Paths use the whole library.
            </p>
          )}
        </aside>
      </div>
    </>
  )
}
