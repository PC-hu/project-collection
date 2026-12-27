import { decode } from '../../scripts/decode.js'
import { distance } from './geo.js'
import { MODES, Roads } from './roads.js'
import { Overlay } from './overlay.js'
import { findPath } from './astar.js'

function normalize(s) {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
}

export class Router {
  constructor(buffer) {
    const graph = buffer instanceof ArrayBuffer ? decode(buffer) : buffer
    this.roads = new Roads(graph)
    this.placeNames = graph.places.map(([name]) => normalize(name))
  }

  search(query, limit = 8) {
    const q = normalize(query)
    if (!q) return []
    // Prefer a place's own name over a nearby facility: some entries omit
    // the city name, e.g. 人才公园 versus 深圳人才公园停车场.
    const keys = [q]
    if (q.startsWith('深圳') && q.length >= 4) keys.push(q.slice(2))
    if (q.startsWith('深圳市') && q.length >= 5) keys.push(q.slice(3))
    const buckets = Array.from({ length: 3 * keys.length }, () => [])
    for (let i = 0; i < this.placeNames.length; i++) {
      const text = this.placeNames[i]
      for (let k = 0; k < keys.length; k++) {
        const index = text.indexOf(keys[k])
        if (index < 0) continue
        const rank = text === keys[k] ? k : keys.length + k * 2 + Number(index > 0)
        if (buckets[rank].length < limit * 5) buckets[rank].push(this.roads.g.places[i])
        break
      }
    }
    const results = []
    for (const bucket of buckets) {
      for (const [name, lon, lat] of bucket) {
        const point = [lon, lat]
        if (results.some(p => p.name === name && distance(p.point, point) < 200)) continue
        results.push({ name, point })
        if (results.length === limit) return results
      }
    }
    return results
  }

  nodes(bounds, limit) {
    return this.roads.nodes(bounds, limit)
  }

  get(type, id) {
    return this.roads.get(type, id)
  }

  pick(point, type) {
    const hit = this.roads.nearest(point, type)
    if (!hit) return null
    return { ...this.get(type, hit.id), point: hit.point, distance: hit.distance }
  }

  virtual(from, to, mode = 'walk') {
    const length = distance(from, to)
    if (length <= 0.01) return null
    const a = this.roads.anchor(from, MODES[mode])
    const b = this.roads.anchor(to, MODES[mode])
    if (!a || !b) return null
    return {
      type: 'virtual', name: '自定义道路', from, to, coordinates: [a.point, from, to, b.point],
      distance: a.distance + length + b.distance,
    }
  }

  route({ from, to, mode = 'walk', strategy = 'distance', edits = [] }) {
    const roads = this.roads
    const profile = roads.profile(mode)
    const overlay = new Overlay(roads, profile, edits)
    const start = overlay.attach(from)
    if (start == null) return null
    if (distance(from, to) < 0.01) return { distance: 0, duration: 0, coordinates: [from, to], edges: [] }
    const finish = overlay.attach(to)
    if (finish == null) return null
    overlay.build()
    const path = findPath(overlay, start, finish, strategy === 'time')
    if (!path) return null
    const result = { coordinates: [], distance: 0, duration: 0, edges: [] }
    for (const step of path) {
      let edge
      if (step >= 0) {
        const id = step >> 1
        const coordinates = roads.line(id)
        if (step & 1) coordinates.reverse()
        const distance = roads.length[id]
        edge = { type: 'road', id, distance, duration: distance * 3.6 / profile.speed[id], coordinates }
      } else {
        const { type, id, distance, duration, coordinates } = overlay.arcs[~step]
        edge = { type, id, distance, duration, coordinates }
      }
      if (edge.type === 'road') {
        edge.name = roads.name(edge.id)
        edge.kind = roads.kind(edge.id)
        edge.roundabout = roads.roundabouts.has(edge.id)
      } else {
        edge.name = edge.type === 'virtual' ? '自定义道路' : '接驳线'
        edge.kind = edge.type
      }
      result.distance += edge.distance
      result.duration += edge.duration
      result.edges.push(edge)
      for (const point of edge.coordinates) {
        if (!result.coordinates.length || distance(result.coordinates.at(-1), point) > 0) result.coordinates.push(point)
      }
    }
    if (result.coordinates.length < 2) result.coordinates = [from, to]
    return result
  }
}
