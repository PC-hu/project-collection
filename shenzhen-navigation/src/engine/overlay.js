import { distance, project } from './geo.js'

// A query owns the new vertices and arcs. The static index remains valid
// even if several edits, the user and the destination all split one road.
const EPSILON = 0.01 // metres
const USER_SPEED = 5 // km/h between an off-network point and the network

export class Overlay {
  constructor(roads, profile, edits) {
    this.roads = roads
    this.profile = profile
    this.nodes = []
    this.arcs = []
    this.adjacency = new Map()
    this.splits = new Map()
    this.excluded = new Set()
    this.blocked = new Set()
    this.virtuals = []
    for (const edit of edits) {
      if (edit.type === 'road') this.excluded.add(edit.id)
      if (edit.type === 'node') this.blocked.add(edit.id)
    }
    // Coincident user endpoints share a single off-road connector.
    const endpoints = new Map()
    const endpoint = point => {
      const key = String(point)
      if (!endpoints.has(key)) endpoints.set(key, this.attach(point, false))
      return endpoints.get(key)
    }
    for (const edit of edits) {
      if (edit.type === 'virtual' && distance(edit.from, edit.to) > EPSILON) {
        const from = endpoint(edit.from)
        const to = endpoint(edit.to)
        if (from == null || to == null) continue
        const id = -1 - this.virtuals.length
        const coordinates = [edit.from, edit.to]
        const line = { id, from, to, coordinates, distance: distance(...coordinates) }
        this.virtuals.push(line)
        this.splits.set(id, { ...line, cuts: [] })
      }
    }
  }

  addNode(point) {
    return this.roads.count + this.nodes.push(point) - 1
  }

  point(node) {
    return node < this.roads.count ? this.roads.point(node) : this.nodes[node - this.roads.count]
  }

  addArc(a, b, data) {
    if (!this.adjacency.has(a)) this.adjacency.set(a, [])
    const index = this.arcs.push({ ...data, to: b }) - 1
    this.adjacency.get(a).push(index)
  }

  // Snap against the unchanged map for this mode. In particular a blacklist
  // must not silently bridge a closure by snapping to a more distant road.
  attach(point, includeVirtual = true) {
    let hit = includeVirtual
      ? this.roads.nearest(point, 'road', this.profile.mask)
      : this.roads.anchor(point, this.profile.mask)
    if (includeVirtual) {
      for (const line of this.virtuals) {
        const candidate = project(point, line.coordinates)
        if (candidate.distance <= 1500 && (!hit || candidate.distance + EPSILON < hit.distance)) {
          hit = { ...candidate, id: line.id }
        }
      }
    }
    if (!hit) return null
    const node = this.split(hit)
    if (hit.distance <= EPSILON) return node
    const end = this.addNode(point)
    const arc = {
      id: -1, direction: -1, type: 'connector', distance: hit.distance,
      duration: hit.distance * 3.6 / USER_SPEED,
    }
    this.addArc(node, end, { ...arc, coordinates: [hit.point, point] })
    this.addArc(end, node, { ...arc, coordinates: [point, hit.point] })
    return end
  }

  split(hit) {
    const id = hit.id
    const road = this.roads
    const line = id < 0 ? this.virtuals[-id - 1] : {
      from: road.g.from[id], to: road.g.to[id], distance: road.length[id],
    }
    if (hit.offset <= EPSILON) return line.from
    if (line.distance - hit.offset <= EPSILON) return line.to
    if (!this.splits.has(id)) this.splits.set(id, { ...line, coordinates: road.line(id), cuts: [] })
    const cuts = this.splits.get(id).cuts
    const existing = cuts.find(c => Math.abs(c.offset - hit.offset) <= EPSILON)
    if (existing) return existing.node
    const node = this.addNode(hit.point)
    cuts.push({ ...hit, node })
    return node
  }

  build() {
    const g = this.roads.g
    for (const [id, line] of this.splits) {
      if (this.excluded.has(id)) continue
      const virtual = id < 0
      if (!virtual) this.excluded.add(id)
      const speed = virtual ? this.profile.virtualSpeed : this.profile.speed[id]
      const shape = line.coordinates
      const cuts = line.cuts.sort((a, b) => a.offset - b.offset)
      cuts.push({ node: line.to, offset: line.distance, point: shape.at(-1), index: shape.length - 1 })
      let a = { node: line.from, offset: 0, point: shape[0], index: 1 }
      for (const b of cuts) {
        const coordinates = [a.point, ...shape.slice(a.index, b.index), b.point]
        const distance = b.offset - a.offset
        const data = { id, distance, duration: distance * 3.6 / speed, type: virtual ? 'virtual' : 'road' }
        if (virtual || (g.forward[id] & this.profile.mask)) {
          this.addArc(a.node, b.node, { ...data, direction: virtual ? -1 : 2 * id, coordinates })
        }
        if (virtual || (g.backward[id] & this.profile.mask)) {
          this.addArc(b.node, a.node, {
            ...data, direction: virtual ? -1 : 2 * id + 1, coordinates: coordinates.slice().reverse(),
          })
        }
        a = b
      }
    }
  }
}
