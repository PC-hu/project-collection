// Shared by the local tiles and data checks. The camera may move outside this box.
export const DATA_BOUNDS = [113.65, 22.24, 115.34, 23.07]

export function inDataBounds([lon, lat]) {
  const [west, south, east, north] = DATA_BOUNDS
  return lon >= west && lon <= east && lat >= south && lat <= north
}

// A local metric projection keeps the A* lower bound consistent with the
// polyline lengths, including the short segments created by the overlay.
export const Y = 6371008.8 * Math.PI / 180
export const X = Y * Math.cos(22.6 * Math.PI / 180)

export function distance(a, b) {
  const x = (a[0] - b[0]) * X
  const y = (a[1] - b[1]) * Y
  return Math.sqrt(x * x + y * y)
}

function interpolate(a, b, fraction) {
  return [
    a[0] + (b[0] - a[0]) * fraction,
    a[1] + (b[1] - a[1]) * fraction,
  ]
}

// offset is the distance along the polyline. index is the endpoint of the
// containing segment, so splitting preserves every intervening shape point.
export function project(point, line) {
  let best = null
  let offset = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i]
    const x = (b[0] - a[0]) * X, y = (b[1] - a[1]) * Y
    const length2 = x * x + y * y
    const length = Math.sqrt(length2)
    const dot = (point[0] - a[0]) * X * x + (point[1] - a[1]) * Y * y
    const t = length2 ? Math.max(0, Math.min(1, dot / length2)) : 0
    const hit = interpolate(a, b, t)
    const d = distance(point, hit)
    if (!best || d < best.distance) {
      best = { point: hit, distance: d, offset: offset + t * length, index: i }
    }
    offset += length
  }
  return best
}

export function midpoint(line, length) {
  let remaining = length / 2
  for (let i = 1; i < line.length; i++) {
    const size = distance(line[i - 1], line[i])
    if (size > 0 && remaining <= size) return interpolate(line[i - 1], line[i], remaining / size)
    remaining -= size
  }
  return line.at(-1)
}
