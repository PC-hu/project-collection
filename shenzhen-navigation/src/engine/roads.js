import { distance, midpoint, project, X, Y } from './geo.js'
import { TurnRules } from './turns.js'

const names = {
  motorway: '高速公路', trunk: '快速路', primary: '主干道', secondary: '次干道',
  tertiary: '支路', residential: '街巷', service: '内部道路', track: '小路',
  living_street: '生活街道', pedestrian: '步行街', footway: '人行道', path: '小径',
  cycleway: '自行车道', steps: '台阶', corridor: '通道',
}
export const MODES = { walk: 1, bike: 2, drive: 4 }
const CELL = 400 // 0.0025 degrees per cell
const key = (x, y) => y * 200000 + x

function pointAt(values, i) {
  return [values[2 * i] / 1e6, values[2 * i + 1] / 1e6]
}

export class Roads {
  constructor(graph) {
    this.g = graph
    this.count = graph.xy.length / 2
    this.head = new Int32Array(this.count).fill(-1)
    this.next = new Int32Array(graph.from.length * 2)
    this.length = new Float64Array(graph.from.length)
    this.roundabouts = new Set(graph.roundabouts)
    this.profiles = new Map()
    this.grid = new Map()
    for (let id = 0; id < graph.from.length; id++) {
      // Directed arc number = 2 * physical segment id + reverse bit.
      const a = graph.from[id], b = graph.to[id]
      this.next[2 * id] = this.head[a]
      this.head[a] = 2 * id
      this.next[2 * id + 1] = this.head[b]
      this.head[b] = 2 * id + 1
      const line = this.line(id)
      for (let i = 1; i < line.length; i++) {
        const p = line[i - 1], q = line[i]
        this.length[id] += distance(p, q)
        const left = Math.floor(CELL * Math.min(p[0], q[0]))
        const right = Math.floor(CELL * Math.max(p[0], q[0]))
        const bottom = Math.floor(CELL * Math.min(p[1], q[1]))
        const top = Math.floor(CELL * Math.max(p[1], q[1]))
        for (let y = bottom; y <= top; y++) {
          for (let x = left; x <= right; x++) {
            const k = key(x, y)
            const bucket = this.grid.get(k)
            if (!bucket) this.grid.set(k, [id])
            else if (bucket[bucket.length - 1] !== id) bucket.push(id)
          }
        }
      }
    }
  }

  profile(mode) {
    if (this.profiles.has(mode)) return this.profiles.get(mode)
    const mask = MODES[mode]
    if (!mask) throw new Error('未知出行方式')
    const speed = new Uint8Array(this.length.length)
    let fastest = 0
    for (let id = 0; id < speed.length; id++) {
      const kind = this.kind(id)
      if (mode === 'drive') speed[id] = this.g.speed[id]
      else if (mode === 'walk') speed[id] = kind === 'steps' ? 2 : kind === 'path' ? 4 : 5
      else speed[id] = kind === 'steps' ? 3 : kind === 'cycleway' ? 18
        : ['track', 'path', 'footway', 'pedestrian'].includes(kind) ? 10 : 15
      fastest = Math.max(fastest, speed[id])
    }
    const virtualSpeed = { walk: 5, bike: 15, drive: 120 }[mode]
    const profile = {
      mask, speed, virtualSpeed, fastest: Math.max(fastest, virtualSpeed),
      rules: new TurnRules(this.g, mask),
    }
    this.profiles.set(mode, profile)
    return profile
  }

  point(node) {
    return pointAt(this.g.xy, node)
  }

  line(id) {
    const g = this.g
    const line = [this.point(g.from[id])]
    for (let i = g.offsets[id]; i < g.offsets[id + 1]; i++) line.push(pointAt(g.shape, i))
    line.push(this.point(g.to[id]))
    return line
  }

  kind(id) {
    return this.g.kinds[this.g.kind[id]]
  }

  name(id) {
    const kind = this.kind(id)
    return this.g.names[this.g.name[id]] || names[kind] || (kind.endsWith('_link') ? '匝道' : '未命名道路')
  }

  get(type, id) {
    if (!Number.isInteger(id) || id < 0) return null
    if (type === 'road' && id < this.length.length) {
      const coordinates = this.line(id)
      return { type, id, coordinates, name: this.name(id), point: midpoint(coordinates, this.length[id]) }
    }
    if (type === 'node' && id < this.count) {
      const point = this.point(id)
      const names = new Set()
      for (let d = this.head[id]; d !== -1; d = this.next[d]) {
        const name = this.g.names[this.g.name[d >> 1]]
        if (name) names.add(name)
      }
      const name = names.size ? [...names].slice(0, 3).join(' / ') + ' 路口' : '路网节点'
      return { type, id, name, coordinates: [point], point }
    }
    return null
  }

  *candidates([west, south, east, north]) {
    if ((east - west) * CELL > 1000 || (north - south) * CELL > 1000) return
    for (let y = Math.floor(south * CELL); y <= north * CELL; y++) {
      for (let x = Math.floor(west * CELL); x <= east * CELL; x++) {
        const bucket = this.grid.get(key(x, y))
        if (bucket) yield* bucket
      }
    }
  }

  nodes(bounds, limit = 3000) {
    const [w, s, e, n] = bounds
    const result = [], seen = new Set()
    for (const id of this.candidates(bounds)) {
      for (const node of [this.g.from[id], this.g.to[id]]) {
        if (seen.has(node)) continue
        seen.add(node)
        const p = this.point(node)
        if (p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n) result.push(p)
        if (result.length >= limit) return result
      }
    }
    return result
  }

  // Explicitly drawn endpoints may be far off-road (e.g. a trailhead with no
  // nearby driving access). Cache their projections across GPS recalculations.
  anchors = new Map()

  anchor(point, mask) {
    const key = mask + ':' + point
    if (!this.anchors.has(key)) {
      if (this.anchors.size >= 6000) this.anchors.clear()
      this.anchors.set(key, this.nearest(point, 'road', mask, [45, 250, 1500, 5000, 15000, 40000, 100000]))
    }
    return this.anchors.get(key)
  }

  nearest(point, type = 'road', mask = 7, radii = [45, 250, 1500]) {
    const [x, y] = point
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 180 || Math.abs(y) > 90) return null
    for (const r of radii) {
      const bounds = [x - r / X, y - r / Y, x + r / X, y + r / Y]
      let best = null
      for (const id of this.candidates(bounds)) {
        if (!((this.g.forward[id] | this.g.backward[id]) & mask)) continue
        if (type === 'node') {
          for (const node of [this.g.from[id], this.g.to[id]]) {
            const p = this.point(node), d = distance(point, p)
            if (d <= r && (!best || d < best.distance)) best = { id: node, point: p, distance: d }
          }
        } else {
          const hit = project(point, this.line(id))
          if (hit.distance <= r && (!best || hit.distance < best.distance)) best = { ...hit, id }
        }
      }
      if (best) return best
    }
    return null
  }
}
