import type { Wire } from './circuit-parts'
import type { Point, Rect, Segment, WireLayout } from './computer-layout'

export type Contact = { point: Point; block: Rect }
const right = (b: Rect) => b.x + b.width
const bottom = (b: Rect) => b.y + b.height

// Only a T or a cross on the SAME net is a junction. Crossing unrelated
// tracks never connects them. Combine coincident branches before drawing.
export function trace(net: Wire, segments: Segment[]): WireLayout {
  const paths: Segment[] = []
  for (let [a, b] of segments) {
    if (a.x === b.x && a.y === b.y) continue
    const horizontal = a.y === b.y
    const u = horizontal ? 'x' : 'y', v = horizontal ? 'y' : 'x'
    if (a[u] > b[u]) [a, b] = [b, a]
    for (let i = paths.length - 1; i >= 0; i--) {
      const [c, d] = paths[i]
      if (a[v] !== c[v] || a[v] !== d[v] || a[u] > d[u] || b[u] < c[u]) continue
      if (c[u] < a[u]) a = c
      if (d[u] > b[u]) b = d
      paths.splice(i, 1)
    }
    paths.push([a, b])
  }
  const junctions: Point[] = []
  for (const [a, b] of paths) {
    if (a.y !== b.y) continue
    for (const [c, d] of paths) {
      if (c.x !== d.x || a.y < c.y || a.y > d.y || c.x < a.x || c.x > b.x) continue
      if ((a.y > c.y && a.y < d.y) || (c.x > a.x && c.x < b.x)) junctions.push({ x: c.x, y: a.y })
    }
  }
  return { net, paths, junctions }
}

type Band = { from: number; to: number }
type Channel = Band & { nets: Map<Wire, number> }
const lane = ({ from, to }: Band, fraction: number) => from + (to - from) * (.08 + .84 * fraction)

// A node is laid out in rows. Fan out each contact normal to its block,
// then run along the gaps BETWEEN rows. Find a clear vertical track through
// the intervening rows, never through a nested gate or a MOS channel.
export function routeRows(bounds: Rect, blocks: Rect[], nets: Map<Wire, Contact[]>): WireLayout[] {
  const rows: { top: number; base: number; blocks: Rect[] }[] = []
  for (const block of blocks.sort((a, b) => a.y - b.y || a.x - b.x)) {
    let row = rows.at(-1)
    if (!row || row.top !== block.y) {
      row = { top: block.y, base: bottom(block), blocks: [] }
      rows.push(row)
    }
    row.blocks.push(block)
    row.base = Math.max(row.base, bottom(block))
  }
  const gaps: Channel[] = Array.from({ length: rows.length + 1 }, (_, i) => ({
    from: i ? rows[i - 1].base : bounds.y,
    to: i < rows.length ? rows[i].top : bottom(bounds),
    nets: new Map(),
  }))

  function lead({ point, block }: Contact, net: Wire, fraction: number) {
    const index = rows.findIndex(row => row.top === block.y)
    const inside = block === bounds
    let gap = point.y === block.y ? (inside ? 0 : index) : (inside ? rows.length : index + 1)
    let x = point.x
    if (point.x === block.x || point.x === right(block)) {
      const left = point.x === block.x
      if (inside) {
        // The parent pin faces into the free margin.
        const edge = left ? Math.min(...blocks.map(b => b.x)) : Math.max(...blocks.map(right))
        x = lane({ from: Math.min(point.x, edge), to: Math.max(point.x, edge) }, fraction)
        gap = gaps.reduce((chosen, g, i) => Math.abs(lane(g, .5) - point.y) <
          Math.abs(lane(gaps[chosen], .5) - point.y) ? i : chosen, 0)
      } else {
        const siblings = rows[index].blocks
        const next = siblings[siblings.indexOf(block) + (left ? -1 : 1)]
        const edge = left ? (next ? right(next) : bounds.x) : (next ? next.x : right(bounds))
        x = lane({ from: Math.min(point.x, edge), to: Math.max(point.x, edge) }, fraction)
        gap = index
      }
    }
    const channel = gaps[gap]
    const direction = point.y <= channel.from ? -1 : 1
    if (!channel.nets.has(net)) channel.nets.set(net, direction)
    else if (channel.nets.get(net) !== direction) channel.nets.set(net, 0)
    return { point, x, gap }
  }

  function spine(low: number, high: number, preferred: number, fraction: number) {
    const span = rows.slice(low, high).flatMap(row => row.blocks).sort((a, b) => a.x - b.x)
    let from = bounds.x
    const tracks: number[] = []
    for (const rect of span) {
      if (rect.x > from) tracks.push(lane({ from, to: rect.x }, fraction))
      from = Math.max(from, right(rect))
    }
    tracks.push(lane({ from, to: right(bounds) }, fraction))
    return tracks.reduce((a, b) => Math.abs(a - preferred) < Math.abs(b - preferred) ? a : b)
  }

  const wires: WireLayout[] = []
  const routes = []
  for (const [net, contacts] of nets) {
    if (contacts.length < 2) continue
    const [a, b] = contacts.map(c => c.point)
    // Adjacent aligned contacts (notably the carry chain, writeback,
    // and inverter drains) can share one straight segment.
    const aligned = a.x === b.x && contacts.every(({ point, block }) => point.y === block.y || point.y === bottom(block))
      || a.y === b.y && contacts.every(({ point, block }) => point.x === block.x || point.x === right(block))
    if (contacts.length === 2 && aligned && !blocks.some(r => Math.max(a.x, b.x) > r.x && Math.min(a.x, b.x) < right(r)
          && Math.max(a.y, b.y) > r.y && Math.min(a.y, b.y) < bottom(r))) {
      wires.push(trace(net, [[a, b]]))
      continue
    }
    const fraction: number = (routes.length + 1) / (nets.size + 1)
    routes.push({ net, fraction, ends: contacts.map(c => lead(c, net, fraction)) })
  }
  // Opposite contacts may share an x coordinate. Keep the tracks fed
  // from above nearer the top of the gap so the two drops never overlap.
  const tracks = gaps.map(gap => {
    const names = [...gap.nets.keys()].sort((a, b) => gap.nets.get(a)! - gap.nets.get(b)!)
    return new Map(names.map((net, i) => [net, lane(gap, (i + 1) / (names.length + 1))]))
  })
  for (const { net, fraction, ends } of routes) {
    const paths: Segment[] = []
    const xs = ends.map(end => end.x)
    const used = ends.map(end => end.gap)
    const low = Math.min(...used), high = Math.max(...used)
    const middle = (Math.min(...xs) + Math.max(...xs)) / 2
    const x = low === high ? middle : spine(low, high, middle, fraction)
    const ys = ends.map(end => {
      // When the escape is already on the trunk, stop at the contact.
      // A trip to the horizontal lane and back would leave a dangling stub.
      const y = end.x === x ? end.point.y : tracks[end.gap].get(net)!
      const elbow = { x: end.x, y: end.point.y }
      const tap = { x: end.x, y }
      paths.push([end.point, elbow], [elbow, tap], [tap, { x, y }])
      return y
    })
    paths.push([{ x, y: Math.min(...ys) }, { x, y: Math.max(...ys) }])
    wires.push(trace(net, paths))
  }
  return wires
}
