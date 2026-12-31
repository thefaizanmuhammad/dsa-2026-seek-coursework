import { useLayoutEffect, useRef, useState } from 'react'
import { Activity, ChevronDown, Play } from 'lucide-react'
import { api, message, type Stats, type Doc } from './api'
import { reducedMotion } from './motion'
const time = (n: number) => n.toFixed(n < 1 ? 3 : 2) + ' ms'

type Comparison = { indexed: number; linear: number; count: number }

function Elapsed({ value, delay = 0 }: { value: number; delay?: number }) {
  const text = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const node = text.current!
    if (reducedMotion.matches || value === 0) return
    const begin = performance.now() + delay
    let frame: number
    function tick(now: number) {
      const t = reducedMotion.matches
        ? 1
        : Math.max(0, Math.min(1, (now - begin) / 440))
      node.textContent =
        t === 1
          ? time(value)
          : (value * (1 - (1 - t) ** 3)).toFixed(value < 1 ? 3 : 2) + ' ms'
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    tick(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [value, delay])
  return (
    <>
      <span className="sr-only">{time(value)}</span>
      <span aria-hidden="true" ref={text}>
        {time(value)}
      </span>
    </>
  )
}

function Benchmark({ result }: { result: Comparison }) {
  const longest = Math.max(result.indexed, result.linear)
  return (
    <div className="comparison">
      {(
        [
          ['Indexed search', result.indexed],
          ['Full scan', result.linear],
        ] as const
      ).map(([label, duration]) => (
        <div key={label}>
          <p>
            {label} <Elapsed value={duration} />
          </p>
          <div className="track">
            <i
              style={{
                width: (longest ? (100 * duration) / longest : 0) + '%',
              }}
            />
          </div>
        </div>
      ))}
      <p role="status">Both found {result.count.toLocaleString()} matches.</p>
      <p>
        The scan reads and tokenizes every document. Indexed search also ranks
        results and can reuse cached lists.
      </p>
    </div>
  )
}
export function Insights({
  request,
  stats: s,
  size,
  total,
}: {
  request: string
  stats: Stats
  size: number
  total: number
}) {
  const [run, replay] = useState(0)
  const [open, show] = useState(false)
  const [comparison, report] = useState<Comparison | string>()
  const [running, setRunning] = useState(false)
  async function compare() {
    setRunning(true)
    report(undefined)
    try {
      report(await api<Comparison>(request))
    } catch (e) {
      report(message(e))
    } finally {
      setRunning(false)
    }
  }
  const stages = [
    ['Split query', s.parse, s.terms.join(' · ')],
    [
      'Read index',
      s.lookup,
      s.visited.toLocaleString() + ' postings · ' + s.cached + ' cached terms',
    ],
    ['Prepare graph', s.graph, 'Reuse or calculate PageRank'],
    [
      'Rank matches',
      s.ranking,
      total.toLocaleString() + ' matches in the heap',
    ],
  ] as const
  return (
    <section className="metrics">
      <button
        className="summary"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <Activity size={18} />
        Search performance{' '}
        <strong>
          <Elapsed value={s.ms} />
        </strong>
        <ChevronDown size={17} />
      </button>
      {open && (
        <div className="trace">
          <div className="traceHead">
            <h3>Inside this search</h3>
            <button onClick={() => replay(run + 1)}>
              <Play size={15} />
              Replay
            </button>
          </div>
          <p>
            {s.checked.toLocaleString()} of {size.toLocaleString()} documents
            checked against the query. Index files use{' '}
            {s.bytes < 1000000
              ? (s.bytes / 1000).toFixed(1) + ' KB'
              : (s.bytes / 1000000).toFixed(2) + ' MB'}
            .
          </p>
          <ol key={run}>
            {[stages[0], stages[2], stages[1], stages[3]].map(
              ([title, duration, desc], i) => (
                <li key={title} style={{ animationDelay: i * 85 + 'ms' }}>
                  <strong>{title}</strong>
                  <small>
                    <Elapsed value={duration} delay={i * 85} />
                  </small>
                  <div>
                    <i
                      style={{
                        width:
                          (s.ms ? Math.min(100, (100 * duration) / s.ms) : 0) +
                          '%',
                        animationDelay: i * 85 + 'ms',
                      }}
                    />
                  </div>
                  <p>{desc}</p>
                </li>
              ),
            )}
          </ol>
          <div className="terms">
            {s.terms.map((w, i) => (
              <span key={w}>
                {w} <b>{s.counts[i].toLocaleString()} docs</b>
              </span>
            ))}
          </div>
          <p>
            Engine time excludes loading previews, network time and rendering.
            Replay shows the steps at a slower pace.
          </p>
          <button className="textAction" disabled={running} onClick={compare}>
            {running ? 'Scanning the library…' : 'Compare with a full scan'}
          </button>
          {typeof comparison === 'string' ? (
            <p role="status">{comparison}</p>
          ) : (
            comparison && <Benchmark result={comparison} />
          )}
        </div>
      )}
    </section>
  )
}
export function Explanation({ doc }: { doc: Doc }) {
  return (
    <details className="explain">
      <summary>Why this result?</summary>
      {doc.details?.map((d) => (
        <p key={d.word}>
          <strong>{d.word}</strong> · weighted count {d.weight} ·{' '}
          {d.value.toFixed(3)} points
        </p>
      ))}
      <p>
        Each title occurrence counts five times. Rare words earn more points.
        PageRank multiplies the text score by {doc.factor?.toFixed(3)} for a
        final score of <b>{doc.score?.toFixed(3)}</b>.
      </p>
    </details>
  )
}
