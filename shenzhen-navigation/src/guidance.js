import { distance, X, Y } from './engine/geo.js'

// Speeds are generous upper bounds for rejecting GPS jumps, in m/s.
const limits = {
  walk: { speed: 5, deviation: 25, arrival: 12 },
  bike: { speed: 18, deviation: 30, arrival: 15 },
  drive: { speed: 55, deviation: 40, arrival: 20 },
}

function coordinates({ coords }) {
  return [coords.longitude, coords.latitude]
}

export function isUsableFix(fix) {
  if (!fix?.coords || !Number.isFinite(fix.timestamp)) return false
  const { longitude, latitude, accuracy } = fix.coords
  return Number.isFinite(longitude) && Math.abs(longitude) <= 180
    && Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 60
}

export function createFixFilter(mode) {
  const { speed } = limits[mode]
  let last, suspect
  function plausible(a, b) {
    const seconds = (b.timestamp - a.timestamp) / 1000
    const slack = Math.max(12, a.coords.accuracy + b.coords.accuracy)
    return seconds > 0 && distance(coordinates(a), coordinates(b)) <= speed * seconds + slack
  }
  return fix => {
    if (!isUsableFix(fix) || (last && fix.timestamp <= last.timestamp)) return false
    // A second consistent observation can re-establish the position after a tunnel.
    if (last && !plausible(last, fix) && !(suspect && plausible(suspect, fix))) {
      suspect = fix
      return false
    }
    last = fix
    suspect = null
    return true
  }
}

function angleDelta(from, to) {
  return (to - from + 540) % 360 - 180
}

// Geolocation reports speed in m/s. Discard low-speed noise and small changes
// around a steady course, including when the heading crosses north.
export function gpsHeading({ heading, speed }, previous) {
  if (!Number.isFinite(heading) || heading < 0 || heading >= 360) return previous
  if (speed != null && (!Number.isFinite(speed) || speed < 1)) return previous
  if (previous != null && Math.abs(angleDelta(previous, heading)) < 3) return previous
  return heading
}

// Use the geometry near the junction, not the chord across an entire curved road.
function bearing(points, end = false) {
  const first = end ? points.at(-1) : points[0]
  let other
  for (let i = 1; i < points.length; ++i) {
    other = end ? points.at(-1 - i) : points[i]
    if (distance(first, other) >= 10) break
  }
  const angle = Math.atan2((other[0] - first[0]) * X, (other[1] - first[1]) * Y)
  return (angle * 180 / Math.PI + (end ? 540 : 360)) % 360
}

const directions = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
const turns = {
  straight: '直行', left: '左转', right: '右转', uturn: '掉头',
  'slight-left': '稍向左转', 'slight-right': '稍向右转',
}

function maneuver(prev, edge, last) {
  const out = bearing(edge.coordinates)
  const name = edge.type === 'virtual' ? '自定义道路' : edge.name
  if (!prev) {
    const direction = directions[Math.round(out / 45) % 8]
    return { type: 'start', text: `向${direction}出发${name ? '，沿' + name + '前行' : ''}` }
  }
  if (edge.roundabout) {
    return prev.roundabout ? null : { type: 'straight', text: '进入环岛' }
  }
  if (prev.roundabout) return { type: 'straight', text: '离开环岛' + (name ? '进入' + name : '') }
  if (edge.type === 'connector') {
    if (edge.distance < 5) return null
    return { type: 'straight', text: last ? '前往目的地' : '沿接驳线前行' }
  }

  const delta = angleDelta(bearing(prev.coordinates, true), out)
  const angle = Math.abs(delta)
  const side = delta < 0 ? 'left' : 'right'
  const type = angle >= 150 ? 'uturn' : angle >= 55 ? side
    : angle >= 25 ? 'slight-' + side : 'straight'
  if (prev.type === edge.type && (prev.name === edge.name || !name) && angle < 45) return null
  return { type, text: turns[type] + (name ? '进入' + name : '') }
}

function prepare(route) {
  const segments = [], steps = []
  let at = 0, elapsed = 0, prev
  for (const edge of route.edges) {
    const points = edge.coordinates
    let length = 0
    for (let i = 1; i < points.length; ++i) length += distance(points[i - 1], points[i])
    if (!length) continue

    // A tiny initial snap from GPS to the road has no reliable travel direction.
    if (prev?.type === 'connector' && prev.distance < 5 && prev === route.edges[0]) {
      Object.assign(steps[0], maneuver(null, edge))
    } else {
      const action = maneuver(prev, edge, edge === route.edges.at(-1))
      if (action) steps.push({ ...action, at, point: points[0], distance: 0, seconds: 0 })
    }
    const step = steps.at(-1)
    step.distance += edge.distance
    step.seconds += edge.duration

    // Preserve the router's costs, including virtual roads and connectors, when
    // interpolating progress along the simplified polyline of an edge.
    let offset = 0
    for (let i = 1; i < points.length; ++i) {
      const a = points[i - 1], b = points[i]
      const size = distance(a, b)
      if (!size) continue
      segments.push({
        a, dx: (b[0] - a[0]) * X, dy: (b[1] - a[1]) * Y,
        at: at + edge.distance * offset / length,
        elapsed: elapsed + edge.duration * offset / length,
        meters: edge.distance * size / length, seconds: edge.duration * size / length,
      })
      offset += size
    }
    at += edge.distance
    elapsed += edge.duration
    prev = edge
  }
  const end = route.coordinates.at(-1)
  steps.push({ type: 'arrive', text: '到达目的地', at, point: end, distance: 0, seconds: 0 })
  return { steps, segments, end }
}

function match(segments, point, progress, window) {
  let best, score = Infinity
  for (const { a, dx, dy, at, elapsed, meters, seconds } of segments) {
    const x = (point[0] - a[0]) * X, y = (point[1] - a[1]) * Y
    const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)))
    const error = Math.hypot(x - t * dx, y - t * dy)
    const along = at + t * meters
    // A crossing or parallel road can be closer in space but far ahead on
    // the itinerary. Prefer reachable segments while allowing a new GPS lock.
    const jump = Math.max(0, Math.abs(along - progress) - window)
    const backtrack = Math.max(0, progress - along)
    const candidate = error + Math.min(30, jump * 0.5) + Math.min(2, backtrack * 0.2)
    if (candidate < score) {
      score = candidate
      best = {
        at: along, elapsed: elapsed + t * seconds, error,
        point: [a[0] + t * dx / X, a[1] + t * dy / Y],
      }
    }
  }
  return best
}

// Look a few metres ahead to skip tiny GPS-to-road snaps and exit a junction
// on the outgoing segment. Progress is monotonic even when fixes drift back.
function routeHeading(segments, progress) {
  const segment = segments.find(s => s.at + s.meters > progress + 5) ?? segments.at(-1)
  if (segment) return (Math.atan2(segment.dx, segment.dy) * 180 / Math.PI + 360) % 360
}

/** One tracker per routed path. Pass filtered=true if the session already called createFixFilter. */
export function createGuidance(route, mode) {
  const { steps, segments, end } = prepare(route)
  const { speed, deviation, arrival } = limits[mode]
  const accept = createFixFilter(mode)
  let progress = 0, elapsed = 0, timestamp, deviations = 0
  function update(fix, filtered = false) {
    if (!filtered && !accept(fix)) return null
    const raw = coordinates(fix)
    const accuracy = fix.coords.accuracy
    const dt = timestamp === undefined ? 0 : (fix.timestamp - timestamp) / 1000
    const window = Math.max(20, 2 * accuracy) + speed * dt
    const current = match(segments, raw, progress, window)
      ?? { at: 0, elapsed: 0, error: distance(raw, end), point: end }
    const tolerance = Math.max(deviation, accuracy * 1.3)
    const offRoute = current.error > tolerance || progress - current.at > tolerance
    deviations = offRoute ? deviations + 1 : 0
    if (!offRoute) {
      timestamp = fix.timestamp
      if (current.at >= progress) {
        progress = current.at
        elapsed = current.elapsed
      }
    }
    const arrived = !offRoute && accuracy <= 2 * arrival
      && route.distance - progress <= arrival && distance(raw, end) <= arrival
    const next = (!arrived && steps.find(step => step.type !== 'start' && step.at >= progress - 2))
      || steps.at(-1)
    return {
      point: offRoute ? raw : current.point, next, offRoute, arrived,
      heading: offRoute ? undefined : routeHeading(segments, progress),
      reroute: deviations === 3,
      metersToTurn: arrived ? 0 : Math.max(0, next.at - progress),
      remainingDistance: arrived ? 0 : Math.max(0, route.distance - progress),
      remainingSeconds: arrived ? 0 : Math.max(0, route.duration - elapsed),
    }
  }
  return { steps, update }
}
