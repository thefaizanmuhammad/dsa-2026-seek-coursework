import { useRef, useState, useLayoutEffect, useEffect, useMemo } from 'react'
import type { PointerEvent, RefObject } from 'react'
import {
  FileText,
  Maximize,
  Minimize,
  Plus,
  Minus,
  Scan,
  ArrowRight,
} from 'lucide-react'
import type { Doc } from './api'
import {
  layout,
  connector,
  type View,
  type Point,
  type GraphNode,
} from './graphLayout'
import { reducedMotion } from './motion'

type Props = {
  docs: Doc[]
  context: Doc[]
  mode: View
  source: number
  target?: number
  replay: number
  loading: boolean
  switchView: (direct: boolean) => void
  start: (doc: Doc) => void
}
const origin = { x: 0, y: 0 }
type Snapshot = {
  mode: View
  width: number
  height: number
  nodes: GraphNode[]
}
type Drag = { id?: number; point: Point; offset: Point; moved: boolean }
export default function GraphCanvas(props: Props) {
  const { mode, switchView, loading, docs, source, target } = props
  const container = useRef<HTMLDivElement>(null)
  const previousRef = useRef<Snapshot | null>(null)
  const [full, setFull] = useState(false)
  const [bounds, resize] = useState({ width: 0, height: 0 })
  const viewport = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect))
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const change = () =>
      setFull(document.fullscreenElement === container.current)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false)
    }
    document.addEventListener('fullscreenchange', change)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (full) setFull(false)
    else if (container.current?.requestFullscreen)
      void container.current.requestFullscreen().catch(() => setFull(true))
    else setFull(true)
  }
  const key = [
    mode,
    source,
    target,
    docs.map((d) => d.id).join(','),
    bounds.width,
    bounds.height,
  ].join('-')
  return (
    <div
      className={'map' + (full ? ' expanded' : '')}
      ref={container}
      role="region"
      aria-label="Directed document links"
    >
      <div className="mapTop">
        <div className="graphModes">
          <button
            aria-pressed={mode === 'all'}
            onClick={() => switchView(false)}
          >
            All documents
          </button>
          <button
            aria-pressed={mode === 'direct'}
            onClick={() => switchView(true)}
          >
            Direct links
          </button>
        </div>
        <button
          aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
          title={full ? 'Exit fullscreen' : 'Fullscreen'}
          onClick={toggleFull}
        >
          {full ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      </div>
      <div ref={viewport} className="mapViewport">
        {loading ? (
          <span role="status">Loading connections…</span>
        ) : (
          bounds.width > 0 &&
          docs.length > 0 && (
            <Drawing
              {...props}
              key={key}
              previousRef={previousRef}
              width={bounds.width}
              height={bounds.height}
            />
          )
        )}
      </div>
    </div>
  )
}

function Drawing({
  docs,
  context,
  mode,
  source,
  target,
  start,
  replay,
  width,
  height,
  previousRef,
}: Props & {
  width: number
  height: number
  previousRef: RefObject<Snapshot | null>
}) {
  const [scale, setScale] = useState(1)
  const [pan, setPan] = useState(origin)
  const [positions, move] = useState<Record<number, Point>>({})
  const [hover, setHover] = useState<number>()
  const drag = useRef<Drag | null>(null)
  const direct = mode === 'direct',
    route = mode === 'path'
  const goal = useMemo(
    () => layout(docs, context, mode, width, height),
    [docs, context, mode, width, height],
  )
  const [frame, setFrame] = useState<GraphNode[]>()
  // Use the same coordinates for arrows and nodes throughout a move.
  useLayoutEffect(() => {
    const last = previousRef.current
    const next = { mode, width, height, nodes: goal }
    if (
      !last ||
      last.mode !== mode ||
      mode === 'path' ||
      width !== last.width ||
      height !== last.height ||
      reducedMotion.matches
    ) {
      previousRef.current = next
      return
    }
    const from = goal.map(
      (node) => last.nodes.find((n) => n.doc.id === node.doc.id) ?? node,
    )
    if (goal.every((n, i) => n.x === from[i].x && n.y === from[i].y)) {
      previousRef.current = next
      return
    }
    const begin = performance.now()
    let id: number
    function draw(now: number) {
      const t = Math.max(0, (now - begin) / 430)
      if (t >= 1 || reducedMotion.matches) {
        previousRef.current = next
        setFrame(undefined)
        return
      }
      const remaining = (1 - t) ** 3
      const nodes = goal.map((n, i) => ({
        ...n,
        x: n.x + (from[i].x - n.x) * remaining,
        y: n.y + (from[i].y - n.y) * remaining,
      }))
      previousRef.current = { ...next, nodes }
      setFrame(nodes)
      id = requestAnimationFrame(draw)
    }
    draw(begin)
    return () => cancelAnimationFrame(id)
  }, [goal, mode, width, height, previousRef])
  const nodes = (frame ?? goal).map((node) => {
    const offset = positions[node.doc.id] ?? origin
    return { ...node, x: node.x + offset.x, y: node.y + offset.y }
  })
  const current = hover ?? source
  const focus =
    mode === 'all' && hover ? docs.find((doc) => doc.id === hover) : undefined
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    const button = (e.target as Element).closest('button')
    const id = Number(button?.dataset.doc) || undefined
    drag.current = {
      id,
      point: { x: e.clientX, y: e.clientY },
      offset: id ? (positions[id] ?? origin) : pan,
      moved: false,
    }
    ;(button ?? e.currentTarget).setPointerCapture(e.pointerId)
  }
  function shift(e: PointerEvent<HTMLDivElement>) {
    const action = drag.current
    if (!action || !e.isPrimary || !e.buttons) return
    const dx = e.clientX - action.point.x,
      dy = e.clientY - action.point.y
    if (!action.moved && Math.hypot(dx, dy) < 5) return
    action.moved = true
    const { id, offset } = action
    if (id)
      move({
        ...positions,
        [id]: { x: offset.x + dx / scale, y: offset.y + dy / scale },
      })
    else setPan({ x: offset.x + dx, y: offset.y + dy })
  }
  function reset() {
    setPan(origin)
    setScale(1)
    move({})
  }
  const edges = nodes
    .flatMap((a, i) =>
      nodes.flatMap((b, j) => {
        if (i === j || !a.doc.links.includes(b.doc.id)) return []
        const step = route && !a.context && !b.context && j === i + 1
        if (direct && i !== 0) return []
        if (route && !step && a.context === b.context) return []
        const strong = step || direct || (!route && a.doc.id === current)
        const skipsNode =
          Math.abs(a.y - b.y) < 2 && Math.abs(a.x - b.x) > width * 0.3
        const bend = direct ? 32 : step ? -18 : skipsNode ? -65 : 12
        return [{ a, b, i, strong, step, d: connector(a, b, direct, bend) }]
      }),
    )
    .sort((a, b) => Number(a.strong) - Number(b.strong))
  return (
    <>
      <div
        className="mapSurface"
        style={{ touchAction: scale > 1 ? 'none' : 'pan-y' }}
        onPointerDown={down}
        onPointerMove={shift}
        onPointerUp={(e) => {
          if (e.isPrimary && !drag.current?.moved) drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        onClickCapture={(e) => {
          if (drag.current?.moved && e.detail) {
            e.stopPropagation()
            drag.current = null
          }
        }}
      >
        <div
          className="mapScene"
          style={{
            transform:
              'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + scale + ')',
          }}
        >
          <svg className="graphEdges" aria-hidden="true" key={replay}>
            <defs>
              {['weak', 'strong'].map((id) => (
                <marker
                  key={id}
                  id={id}
                  markerWidth="9"
                  markerHeight="9"
                  refX="8"
                  refY="4"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path
                    d="M0 0L8 4L0 8L2 4Z"
                    fill={id === 'strong' ? 'var(--edge)' : 'var(--faint)'}
                  />
                </marker>
              ))}
            </defs>
            {edges.map(({ a, b, i, strong, step, d }) => (
              <path
                key={a.doc.id + '-' + b.doc.id}
                d={d}
                fill="none"
                pathLength={1}
                className={step ? 'travel' : ''}
                style={{ animationDelay: i * 400 + 'ms' }}
                stroke={strong ? 'var(--edge)' : 'var(--faint)'}
                strokeWidth={strong ? 2.5 : 1.2}
                opacity={focus && !strong && b.doc.id !== hover ? 0.32 : 1}
                markerEnd={strong ? 'url(#strong)' : 'url(#weak)'}
              />
            ))}
          </svg>
          {nodes.map(({ doc, x, y, w, h, context: muted }, index) => {
            const dim =
              focus &&
              doc.id !== focus.id &&
              !focus.links.includes(doc.id) &&
              !doc.links.includes(focus.id)
            const first = source === doc.id
            const last = route && target === doc.id
            const kind = muted
              ? 'faintNode'
              : first
                ? 'sourceNode'
                : last
                  ? 'endNode'
                  : route
                    ? 'routeNode'
                    : ''
            const above =
              mode === 'all' &&
              docs.length <= 12 &&
              width >= 540 &&
              y < height * 0.42
            const labelWidth = direct
              ? w
              : mode === 'all' && docs.length > 12
                ? Math.min(
                    126,
                    width / (width < 540 ? 3 : width < 680 ? 4 : 5) - 5,
                  )
                : Math.min(
                    146,
                    width / 3 - 6,
                    mode === 'all' && width >= 540 ? (width - 145) * 0.26 : 160,
                  )
            return (
              <button
                key={doc.id}
                type="button"
                className={
                  'mapNode ' +
                  kind +
                  (direct ? ' docTag' : above ? ' above' : '')
                }
                data-doc={doc.id}
                style={{
                  left: x,
                  top: y,
                  width: w,
                  height: h,
                  opacity: dim ? 0.5 : 1,
                }}
                title={doc.title}
                aria-label={doc.title}
                onFocus={() => setHover(doc.id)}
                onBlur={() => setHover(undefined)}
                onMouseEnter={() => setHover(doc.id)}
                onMouseLeave={() => setHover(undefined)}
                onClick={() => start(doc)}
              >
                {direct ? <FileText size={18} /> : !muted && doc.id}
                {route && !muted && (
                  <i
                    key={replay}
                    aria-hidden="true"
                    className="arrival"
                    style={{ animationDelay: index * 400 + 'ms' }}
                  />
                )}
                <span style={{ maxWidth: direct ? '100%' : labelWidth }}>
                  {doc.title}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="mapBottom">
        <div className="mapTools">
          <button
            title="Zoom in"
            aria-label="Zoom in"
            disabled={scale >= 2.5}
            onClick={() => setScale(scale + 0.25)}
          >
            <Plus size={19} />
          </button>
          <button
            title="Zoom out"
            aria-label="Zoom out"
            disabled={scale <= 0.5}
            onClick={() => setScale(scale - 0.25)}
          >
            <Minus size={19} />
          </button>
          <button title="Fit graph" aria-label="Fit graph" onClick={reset}>
            <Scan size={18} />
          </button>
        </div>
        <div className="mapKey">
          {mode === 'all' && (
            <span>
              <i />
              Start
            </span>
          )}
          <span>
            <ArrowRight size={21} />
            {route ? 'Shortest path' : 'Direct links'}
          </span>
        </div>
      </div>
    </>
  )
}
