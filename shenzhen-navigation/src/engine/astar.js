import { X, Y } from './geo.js'

class MinHeap {
  items = []

  push(item) {
    let i = this.items.length
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.items[p].estimate <= item.estimate) break
      this.items[i] = this.items[p]
      i = p
    }
    this.items[i] = item
  }

  pop() {
    const first = this.items[0], last = this.items.pop()
    if (!this.items.length) return first
    let i = 0
    while (i * 2 + 1 < this.items.length) {
      let child = i * 2 + 1
      const other = this.items[child + 1]
      if (other && other.estimate < this.items[child].estimate) child++
      if (last.estimate <= this.items[child].estimate) break
      this.items[i] = this.items[child]
      i = child
    }
    this.items[i] = last
    return first
  }
}

export function findPath(overlay, start, finish, byTime) {
  const { roads, profile, excluded, blocked, adjacency, arcs } = overlay
  if (blocked.has(start) || blocked.has(finish)) return null
  const { g, count, head, next, length } = roads
  const { speed, mask, rules } = profile
  const [lon, lat] = overlay.point(finish)
  const lowerBound = byTime ? 3.6 / profile.fastest : 1
  const size = count + overlay.nodes.length
  const open = new MinHeap()
  // Worker requests are synchronous and serial. Reuse the large label
  // buffers between GPS reroutes and between edited/original comparisons.
  if (!roads.workspace || roads.workspace.costs.length < size) {
    const capacity = size + 256
    roads.workspace = {
      costs: new Float64Array(capacity),
      previous: new Float64Array(capacity),
      link: new Int32Array(capacity),
    }
  }
  const { costs, previous, link } = roads.workspace
  costs.fill(Infinity, 0, size)
  link[start] = 0
  // Extra states are needed only on approaches to restricted turns. Keying
  // them by (node, automaton state) preserves valid, costlier approaches.
  const turns = new Map()
  const hasRules = rules.first.size > 0
  costs[start] = 0
  open.push({ key: start, cost: 0, estimate: 0 })

  function reconstruct(key) {
    const path = []
    while (key !== start) {
      const state = key >= size && turns.get(key)
      path.push(state ? state.step : link[key])
      key = state ? state.previous : previous[key]
    }
    return path.reverse()
  }

  let u, key, cost, context
  function visit(v, direction, step, weight) {
    if (blocked.size && blocked.has(v)) return
    let newContext = 0
    // A final off-road walk ends the drive at the junction. It is not a turn.
    if (hasRules && !(direction === -1 && v === finish)) {
      // A shape split is not an OSM junction. Carry a pending restriction
      // through all the pieces of the same road, even with many cuts.
      if (u < count) {
        newContext = rules.advance(context, direction)
        if (newContext === -1) return
      } else if (direction >= 0) {
        const incoming = key >= size ? turns.get(key).step : link[key]
        const previousDirection = incoming < 0 ? arcs[~incoming].direction : -1
        if (previousDirection === (direction ^ 1)) return
        newContext = previousDirection === direction ? context : rules.first.get(direction) ?? 0
      }
    }
    const candidate = cost + weight
    const id = v + size * newContext
    if (newContext) {
      if ((turns.get(id)?.cost ?? Infinity) <= candidate) return
      turns.set(id, { previous: key, step, cost: candidate })
    } else {
      if (costs[v] <= candidate) return
      costs[v] = candidate
      previous[v] = key
      link[v] = step
    }
    const x = ((v < count ? g.xy[2 * v] / 1e6 : overlay.nodes[v - count][0]) - lon) * X
    const y = ((v < count ? g.xy[2 * v + 1] / 1e6 : overlay.nodes[v - count][1]) - lat) * Y
    open.push({ key: id, cost: candidate, estimate: candidate + lowerBound * Math.sqrt(x * x + y * y) })
  }

  while (open.items.length) {
    const current = open.pop()
    key = current.key
    cost = current.cost
    if (cost > (key < size ? costs[key] : turns.get(key).cost)) continue
    u = key % size
    if (u === finish) return reconstruct(key)
    context = (key - u) / size
    if (u < count) {
      for (let d = head[u]; d !== -1; d = next[d]) {
        const id = d >> 1, reverse = d & 1
        const access = reverse ? g.backward[id] : g.forward[id]
        if (!(mask & access) || (excluded.size && excluded.has(id))) continue
        visit(reverse ? g.from[id] : g.to[id], d, d, byTime ? length[id] * 3.6 / speed[id] : length[id])
      }
    }
    const extra = adjacency.get(u)
    if (extra) {
      for (const i of extra) {
        const arc = arcs[i]
        visit(arc.to, arc.direction, ~i, byTime ? arc.duration : arc.distance)
      }
    }
  }
  return null
}
