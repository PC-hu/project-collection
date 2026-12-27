import test from 'node:test'
import assert from 'node:assert/strict'
import { X, Y } from '../src/engine/geo.js'
import { createGuidance, createFixFilter, gpsHeading } from '../src/guidance.js'

const point = (x, y) => [114.05 + x / X, 22.55 + y / Y]
function fix(x, y, seconds, accuracy = 5) {
  const [longitude, latitude] = point(x, y)
  return { coords: { longitude, latitude, accuracy }, timestamp: seconds * 1000 }
}
function edge(name, distance, duration, ...points) {
  return { type: 'road', name, distance, duration, coordinates: points.map(([x, y]) => point(x, y)) }
}
function path(...edges) {
  return {
    distance: edges.reduce((sum, e) => sum + e.distance, 0),
    duration: edges.reduce((sum, e) => sum + e.duration, 0),
    coordinates: edges.flatMap(e => e.coordinates), edges,
  }
}
const route = path(
  edge('福中路', 100, 50, [0, 0], [50, 0], [100, 0]),
  edge('福中路', 50, 25, [100, 0], [150, 0]),
  edge('民田路', 100, 100, [150, 0], [150, 100]),
  edge('红荔路', 100, 50, [150, 100], [250, 100]),
)
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 0.01, `${actual} ≠ ${expected}`)
}

test('GPS course keeps the last good heading at low speed, through noise and signal loss', () => {
  assert.equal(gpsHeading({ heading: 42, speed: 0 }), undefined)
  assert.equal(gpsHeading({ heading: 0, speed: 2 }), 0)
  assert.equal(gpsHeading({ heading: 90, speed: 0.4 }, 0), 0)
  assert.equal(gpsHeading({ heading: 90, speed: 1.4 }, 0), 90)
  for (const heading of [null, undefined, NaN, Infinity, -1, 360]) {
    assert.equal(gpsHeading({ heading, speed: 12 }, 45), 45)
  }
  assert.equal(gpsHeading({ heading: 1, speed: 5 }, 359), 359)
  assert.equal(gpsHeading({ heading: 355, speed: 5 }, 1), 355)
})

test('route heading follows the local segment through a bend and ignores a tiny initial snap', () => {
  const snap = { ...edge('', 2, 1, [0, -2], [0, 0]), type: 'connector' }
  const curve = edge('弯路', 300, 60, [0, 0], [100, 0], [100, 100], [0, 100])
  const { update } = createGuidance(path(snap, curve), 'drive')
  near(update(fix(0, -2, 0)).heading, 90)
  near(update(fix(100, 0, 3)).heading, 0)
  near(update(fix(50, 100, 6)).heading, 270)
  assert.equal(update(fix(50, 200, 8)).heading, undefined)
})

test('snaps fixes to the polyline, advances turns and interpolates per-edge times', () => {
  const { steps, update } = createGuidance(route, 'walk')
  assert.deepEqual(steps.map(s => s.type), ['start', 'left', 'right', 'arrive'])
  assert.deepEqual(steps.map(s => s.distance), [150, 100, 100, 0])
  assert.deepEqual(steps.map(s => s.seconds), [75, 100, 50, 0])
  const first = update(fix(50, 4, 0))
  assert.deepEqual(first.point, point(50, 0))
  assert.equal(first.next.text, '左转进入民田路')
  near(first.metersToTurn, 100)
  near(first.remainingDistance, 300)
  near(first.remainingSeconds, 200)
  const second = update(fix(151, 50, 80))
  assert.equal(second.next.text, '右转进入红荔路')
  near(second.remainingDistance, 150)
  near(second.remainingSeconds, 100)
  near(second.metersToTurn, 50)
  assert.equal(update(fix(247, 102, 160, 50)).arrived, false)
  const end = update(fix(249, 103, 162))
  assert.ok(end.arrived)
  assert.equal(end.next.type, 'arrive')
  assert.equal(end.remainingSeconds, 0)
})

test('uses junction tangents and includes virtual and connector travel', () => {
  const curve = edge('弯路', 120, 60, [0, 0], [100, 0], [100, 0], [100, 20])
  const custom = { ...edge('', 60, 30, [100, 20], [160, 20]), type: 'virtual' }
  const connector = { ...edge('', 30, 30, [160, 20], [160, 50]), type: 'connector' }
  const { steps, update } = createGuidance(path(curve, custom, connector), 'bike')
  assert.deepEqual(steps.map(s => s.type), ['start', 'right', 'straight', 'arrive'])
  assert.match(steps[1].text, /自定义道路/)
  const now = update(fix(130, 21, 0))
  near(now.remainingDistance, 60)
  near(now.remainingSeconds, 45)
})

test('ignores duplicate and poor fixes, rejects a jump, reacquires a consistent position', () => {
  const accept = createFixFilter('drive')
  assert.equal(accept(fix(0, 0, 0)), true)
  assert.equal(accept(fix(1, 0, 0)), false)
  assert.equal(accept(fix(1, 0, 1, 90)), false)
  assert.equal(accept(fix(NaN, 0, 2)), false)
  assert.equal(accept(fix(500, 0, 3)), false)
  assert.ok(accept(fix(12, 0, 4)))
  assert.equal(accept(fix(1000, 1000, 5)), false)
  assert.ok(accept(fix(1005, 1001, 6)))
})

test('reroutes only after sustained deviation, using raw GPS away from the path', () => {
  const { update } = createGuidance(route, 'walk')
  update(fix(15, 0, 0))
  assert.equal(update(fix(800, 0, 1)), null)
  assert.equal(update(fix(15, 40, 10)).reroute, false)
  assert.equal(update(fix(20, 1, 20)).offRoute, false)
  const first = update(fix(25, 40, 30))
  assert.equal(first.offRoute, true)
  assert.deepEqual(first.point, point(25, 40))
  assert.equal(update(fix(25, 41, 31)).reroute, false)
  assert.equal(update(fix(25, 42, 32)).reroute, true)
  assert.equal(update(fix(25, 42, 33)).reroute, false)
})

test('detects wrong-way movement along a road', () => {
  const { update } = createGuidance(route, 'bike')
  update(fix(100, 0, 0))
  assert.equal(update(fix(68, 1, 4)).offRoute, true)
  update(fix(60, 1, 5))
  assert.equal(update(fix(55, 1, 6)).reroute, true)
})

test('passing near the destination at a crossing does not complete the route early', () => {
  const loop = path(
    edge('甲', 200, 100, [-100, 0], [100, 0]),
    edge('乙', 200, 100, [100, 0], [100, 100], [0, 100]),
    edge('丙', 100, 50, [0, 100], [0, 0]),
  )
  const { update } = createGuidance(loop, 'walk')
  update(fix(-10, 0, 0))
  const crossing = update(fix(0, 3, 5))
  assert.equal(crossing.arrived, false)
  near(crossing.remainingDistance, 400)
})

test('a short snap does not create a turn and the return leg wins after a U-turn', () => {
  const thereAndBack = path(
    { ...edge('接驳', 1, 1, [0, -1], [0, 0]), type: 'connector' },
    edge('滨河路', 100, 10, [0, 0], [100, 0]),
    edge('滨河路', 100, 10, [100, 0], [0, 0]),
  )
  const { steps, update } = createGuidance(thereAndBack, 'drive')
  assert.deepEqual(steps.map(s => s.type), ['start', 'uturn', 'arrive'])
  assert.equal(steps[0].distance, 101)
  assert.match(steps[0].text, /向东出发/)
  update(fix(100, 0, 10))
  const returning = update(fix(80, 0, 12))
  assert.equal(returning.next.type, 'arrive')
  near(returning.remainingDistance, 80)
})

test('a roundabout generates a single entry and exit, ignoring internal arcs', () => {
  const circle = path(
    edge('甲路', 50, 10, [-50, 0], [0, 0]),
    { ...edge('环岛', 20, 4, [0, 0], [10, 10]), roundabout: true },
    { ...edge('环岛', 20, 4, [10, 10], [20, 0]), roundabout: true },
    edge('乙路', 50, 10, [20, 0], [70, 0]),
  )
  const { steps } = createGuidance(circle, 'drive')
  assert.deepEqual(steps.slice(1, -1).map(s => s.text), ['进入环岛', '离开环岛进入乙路'])
  assert.equal(steps[1].seconds, 8)
})

test('when a replan starts exactly at the destination it can finish with no edges', () => {
  const same = { coordinates: [point(10, 10), point(10, 10)], edges: [], duration: 0, distance: 0 }
  const { update } = createGuidance(same, 'walk')
  const info = update(fix(10, 10, 0))
  assert.ok(info.arrived)
  assert.equal(info.heading, undefined)
})
