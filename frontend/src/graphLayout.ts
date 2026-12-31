import type { Doc } from './api'

export type View = 'all' | 'direct' | 'path'
export type Point = { x: number; y: number }
export type GraphNode = Point & {
  doc: Doc
  w: number
  h: number
  context: boolean
}

// Arrange nearby documents next to each other on the ring. The selected
// document stays in the middle with its outgoing links across the top.
function ring(docs: Doc[], width: number, height: number) {
  const count = docs.length - 1
  const fixed = Math.min(count, docs[0].links.length)
  const slots = docs.slice(1).map((doc, i) => {
    const angle = ((i - (fixed - 1) / 2) * 2 * Math.PI) / count
    return {
      doc,
      x: width / 2 + (width / 2 - 76) * Math.sin(angle),
      y: height / 2 - (height / 2 - 62) * Math.cos(angle),
    }
  })
  function cost() {
    let sum = 0
    for (const a of slots)
      for (const b of slots) {
        if (a.doc.links.includes(b.doc.id))
          sum += Math.hypot(a.x - b.x, a.y - b.y)
      }
    return sum
  }
  function swap(i: number, j: number) {
    const tmp = slots[i].doc
    slots[i].doc = slots[j].doc
    slots[j].doc = tmp
  }
  let best = cost()
  for (let i = fixed; i < count; i++)
    for (let j = i + 1; j < count; j++) {
      swap(i, j)
      const next = cost()
      if (next < best) best = next
      else swap(i, j)
    }
  return [{ doc: docs[0], x: width / 2, y: height / 2 }, ...slots]
}

function grid(docs: Doc[], width: number, height: number, cols: number) {
  const rows = Math.ceil(docs.length / cols)
  const points = docs.map((_, i) => {
    const row = Math.floor(i / cols)
    const n = Math.min(cols, docs.length - row * cols)
    return {
      x: (width * ((i % cols) + 0.5)) / n,
      y: (height * (row + 0.5)) / rows - 12,
    }
  })
  // Dense views follow the library order in alternating directions. Consecutive
  // notes stay close to each other across row boundaries.
  if (docs.length > 12) {
    return docs.map((doc, i) => {
      const point = points[i]
      const x = Math.floor(i / cols) % 2 ? width - point.x : point.x
      return { doc, x, y: point.y }
    })
  }
  const distance = (p: Point) =>
    Math.hypot(p.x - width / 2, p.y + 12 - height / 2)
  points.sort((a, b) => distance(a) - distance(b))
  return docs.map((doc, i) => ({ doc, ...points[i] }))
}

function neighbors(docs: Doc[], w: number, h: number) {
  const slots =
    docs.length === 1
      ? [[0.5, 0.5]]
      : docs.length === 2
        ? [
            [0.5, 0.7],
            [0.5, 0.3],
          ]
        : docs.length === 3
          ? [
              [0.5, 0.7],
              [0.25, 0.26],
              [0.75, 0.26],
            ]
          : [
              [0.5, 0.5],
              [0.25, 0.16],
              [0.75, 0.16],
              [0.5, 0.84],
            ]
  if (docs.length > 4) {
    slots[3] = [0.25, 0.84]
    slots.push([0.75, 0.84])
    if (docs.length > 5)
      return docs.map((doc, i) => ({
        doc,
        x: w * (i === 0 ? 0.5 : i % 2 ? 0.25 : 0.75),
        y: h * [0.5, 0.1, 0.1, 0.9, 0.9, 0.3, 0.7][i],
      }))
  }
  return docs.map((doc, i) => ({ doc, x: slots[i][0] * w, y: slots[i][1] * h }))
}

function pathPoints(docs: Doc[], w: number, h: number, small: boolean) {
  const count = docs.length
  const cols = small ? 2 : 3
  const rows = Math.ceil(count / cols)
  return docs.map((doc, i) => {
    if (count <= 3) {
      const t = i / Math.max(1, count - 1)
      return {
        doc,
        x: small ? w * [0.28, 0.67, 0.28][i] : w * (0.17 + t * 0.66),
        y: small ? h * (0.13 + t * 0.68) : h * (0.63 - t * 0.32),
      }
    }
    const row = Math.floor(i / cols)
    const pos = row % 2 ? cols - 1 - (i % cols) : i % cols
    return {
      doc,
      x: (w * (pos + 0.5)) / cols,
      y: (h * (row + 0.5)) / rows - 12,
    }
  })
}

export function layout(
  docs: Doc[],
  context: Doc[],
  mode: View,
  w: number,
  h: number,
) {
  const small = w < 540
  const points =
    mode === 'direct'
      ? neighbors(docs, w, h)
      : mode === 'path'
        ? pathPoints(docs, w, h, small)
        : !small && docs.length <= 12
          ? ring(docs, w, h)
          : grid(docs, w, h, small ? 3 : w < 680 ? 4 : 5)
  const nodes: GraphNode[] = points.map(({ doc, x, y }) => {
    const r = Math.round(
      (small ? 14 : 17) +
        Math.min(6, doc.rank * 45) +
        (mode === 'path' ? 4 : 0),
    )
    return {
      doc,
      x,
      y,
      w:
        mode === 'direct'
          ? Math.min(228, w * 0.45)
          : Math.max(2 * r, 16 + String(doc.id).length * 8),
      h: mode === 'direct' ? Math.min(58, h * 0.17) : r * 2,
      context: false,
    }
  })
  // Keep a few real neighbouring notes for context around a short route.
  if (mode === 'path' && docs.length <= 3 && !small) {
    const slots = [
      [0.22, 0.13],
      [0.78, 0.77],
      [0.53, 0.84],
      [0.49, 0.07],
    ]
    for (const doc of context) {
      if (!slots.length) break
      if (docs.some((d) => d.id === doc.id)) continue
      if (
        !docs.some((d) => d.links.includes(doc.id) || doc.links.includes(d.id))
      )
        continue
      const [x, y] = slots.shift()!
      nodes.push({ doc, x: x * w, y: y * h, w: 14, h: 14, context: true })
    }
  }
  return nodes
}

// Clip the curved connector at each node so the arrow tip remains visible.
export function connector(
  a: GraphNode,
  b: GraphNode,
  rect: boolean,
  bend: number,
) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const d = Math.hypot(dx, dy) || 1
  const cx = (a.x + b.x) / 2 - (dy / d) * bend,
    cy = (a.y + b.y) / 2 + (dx / d) * bend
  function end(node: GraphNode, gap: number) {
    const x = cx - node.x,
      y = cy - node.y
    const sx = (2 * x) / node.w,
      sy = (2 * y) / node.h
    const scale = rect
      ? Math.max(Math.abs(sx), Math.abs(sy))
      : Math.hypot(sx, sy)
    const factor = 1 / (scale || 1) + gap / (Math.hypot(x, y) || 1)
    return node.x + x * factor + ' ' + (node.y + y * factor)
  }
  return 'M' + end(a, 1) + ' Q' + cx + ' ' + cy + ' ' + end(b, 4)
}
