import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { Router } from '../src/engine/index.js'
import { distance } from '../src/engine/geo.js'

function network(points, edges, props = {}) {
  const shape = [], offsets = [0]
  for (const edge of edges) {
    for (const [x, y] of edge.shape ?? []) shape.push(Math.round(x * 1e6), Math.round(y * 1e6))
    offsets.push(shape.length / 2)
  }
  return new Router({
    xy: points.flat().map(x => Math.round(x * 1e6)), offsets, shape,
    from: edges.map(e => e[0]), to: edges.map(e => e[1]),
    names: edges.map((_, i) => '道路' + i), name: edges.map((_, i) => i),
    kinds: ['residential', 'steps', 'cycleway'], kind: edges.map(e => e.kind ?? 0),
    speed: edges.map(e => e.speed ?? 25),
    forward: edges.map(e => e[2] ?? 7), backward: edges.map(e => e[3] ?? 7),
    places: [], turns: [], viaTurns: [], roundabouts: [], ...props,
  })
}

const a = [114, 22.5], b = [114.002, 22.5], c = [114.004, 22.5]
const d = [114.002, 22.501], e = [114.004, 22.501], f = [114.006, 22.5]
const ab = [114.001, 22.5], bc = [114.003, 22.5]
const de = [114.003, 22.501], cf = [114.005, 22.5]
const road = id => ({ type: 'road', id })
const node = id => ({ type: 'node', id })
const virtual = (from, to) => ({ type: 'virtual', from, to })
const ids = route => route?.edges.map(edge => edge.id)
function approx(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 0.01, actual + ' vs ' + expected)
}

test('nearest road and node reflect the actual shape; search prioritizes exact local matches', () => {
  const bend = Object.assign([0, 1], { shape: [ab, d] })
  const router = network([a, b], [bend], {
    places: [['深圳湾公园', ...a], ['深圳', ...b], ['深圳', ...ab], ['龙岗 SHENZHEN', ...c], ['图书馆', ...d]],
  })
  const hit = router.pick(d, 'road')
  assert.deepEqual(hit.coordinates, [a, ab, d, b])
  approx(hit.distance, 0)
  assert.equal(router.pick(d, 'node').id, 1)
  assert.equal(router.pick([0, 0], 'road'), null)
  assert.deepEqual(router.nodes([113.999, 22.499, 114.001, 22.501]), [a])
  assert.deepEqual(router.search(' 深圳 ').map(p => p.name), ['深圳', '深圳湾公园'])
  assert.deepEqual(router.search('shenzhen')[0].point, c)
  assert.deepEqual(router.search('深圳图书馆')[0].point, d)
  assert.equal(router.get('road', -1), null)
  assert.equal(router.get('node', 5), null)
})

test('node and segment closures apply in both directions to all modes and leave the base untouched', () => {
  const router = network([a, b, c, d], [[0, 1], [1, 2], [0, 3], [3, 2]])
  for (const mode of ['walk', 'bike', 'drive']) {
    for (const [from, to] of [[a, c], [c, a]]) {
      const args = { from, to, mode }
      const before = router.route(args)
      for (const edits of [[road(0)], [node(1)]]) {
        const after = router.route({ ...args, edits })
        assert.ok(after.distance > before.distance)
        assert.deepEqual(ids(after), from === a ? [2, 3] : [3, 2])
        assert.equal(router.route({ ...args, edits: [...edits, road(2)] }), null)
      }
      assert.deepEqual(router.route(args), before)
    }
  }
  assert.equal(router.route({ from: ab, to: c, edits: [road(0)] }), null)
  assert.equal(router.route({ from: a, to: c, edits: [node(2)] }), null)
})

test('one way, mode access and fastest/shortest costs are preserved on partial roads', () => {
  const slow = Object.assign([0, 1, 7, 1], { speed: 10, kind: 1 })
  const fast = (u, v) => Object.assign([u, v, 7, 0], { speed: 60, kind: 2 })
  const router = network([a, c, d], [slow, fast(0, 2), fast(2, 1)])
  for (const mode of ['drive', 'bike', 'walk']) {
    const args = { from: a, to: c, mode }
    const shortest = router.route(args), fastest = router.route({ ...args, strategy: 'time' })
    assert.deepEqual(ids(shortest), [0])
    assert.deepEqual(ids(fastest), [1, 2])
    assert.ok(fastest.duration < shortest.duration && fastest.distance > shortest.distance)
    const partial = { from: ab, to: bc, mode }
    approx(router.route(partial).distance, distance(ab, bc))
    assert.equal(Boolean(router.route({ ...partial, from: bc, to: ab })), mode === 'walk')
  }
  const bikeOnly = network([a, c], [[0, 1, 2, 2]])
  assert.equal(bikeOnly.route({ from: a, to: b, mode: 'drive' }), null)
})

test('a virtual shortcut actually bridges two separate roads in both directions and adds off-network costs', () => {
  const router = network([a, c, d, e], [[0, 1], [2, 3]])
  const x = [114.001, 22.5001], y = [114.003, 22.5009]
  const link = virtual(x, y)
  const edits = [link]
  for (const [mode, virtualSpeed] of Object.entries({ walk: 5, bike: 15, drive: 120 })) {
    for (const [from, to] of [[a, e], [e, a]]) {
      const args = { from, to, mode }
      assert.equal(router.route(args), null)
      const joined = router.route({ ...args, edits })
      assert.deepEqual(joined.edges.map(s => s.type), ['road', 'connector', 'virtual', 'connector', 'road'])
      approx(joined.edges[2].duration, distance(x, y) * 3.6 / virtualSpeed)
      for (const connector of [joined.edges[1], joined.edges[3]]) {
        approx(connector.duration, connector.distance * 3.6 / 5)
      }
      const length = distance(a, ab) + distance(ab, x) + distance(x, y) + distance(y, de) + distance(de, e)
      approx(joined.distance, length)
      approx(joined.duration, joined.edges.reduce((sum, s) => sum + s.duration, 0))
      approx(router.virtual(x, y, mode).distance, length - distance(a, ab) - distance(de, e))
      assert.equal(router.route({ ...args, edits: [...edits, road(0)] }), null)
      assert.equal(router.route(args), null)
    }
  }
  const mid = [114.002, 22.5005]
  const atMidpoint = router.route({ from: mid, to: e, edits })
  assert.equal(atMidpoint.edges[0].type, 'virtual')
  approx(atMidpoint.edges[0].distance, distance(mid, y))
})

test('two virtual roads can meet at a shared off-road endpoint without paying for a detour', () => {
  const router = network([a, b, c, f, d, e], [[0, 1], [2, 3], [4, 5]])
  const turn = [114.003, 22.5003]
  const route = router.route({ from: a, to: f, edits: [virtual(b, turn), virtual(turn, c)] })
  assert.deepEqual(route.edges.map(edge => edge.type), ['road', 'virtual', 'virtual', 'road'])
  approx(route.distance, distance(a, b) + distance(b, turn) + distance(turn, c) + distance(c, f))
})

test('multiple cuts preserve a bend, directions and ordinary costs; crossed roads never auto-connect', () => {
  const bend = Object.assign([0, 1, 7, 0], { shape: [b, d, e, c] })
  const router = network([a, f], [bend])
  const args = { from: ab, to: cf }
  assert.deepEqual(router.route(args).coordinates, [ab, b, d, e, c, cf])
  const edits = [virtual(b, c)]
  assert.deepEqual(router.route({ ...args, edits }).coordinates, [ab, b, c, cf])
  assert.equal(router.route({ from: cf, to: ab, edits }), null)
  const crossing = network([a, b, c, f, [114.003, 22.499], de], [[0, 1], [2, 3], [4, 5]])
  assert.equal(crossing.route({ from: a, to: de, edits }), null)
  assert.deepEqual(ids(crossing.route({ from: a, to: f, edits })), [0, -1, 1])
})

test('a longer detour using a virtual road wins only for fastest driving', () => {
  const highway = (u, v) => Object.assign([u, v], { speed: 80 })
  const router = network([a, c, d], [highway(0, 1), highway(0, 2)])
  const args = { from: a, to: c, mode: 'drive', edits: [virtual(d, c)] }
  const shortest = router.route(args)
  const fastest = router.route({ ...args, strategy: 'time' })
  assert.deepEqual(ids(shortest), [0])
  assert.deepEqual(ids(fastest), [1, -1])
  assert.ok(fastest.duration < shortest.duration && fastest.distance > shortest.distance)
  approx(shortest.duration, distance(a, c) * 3.6 / 80)
  approx(fastest.duration, distance(a, d) * 3.6 / 80 + distance(d, c) * 3.6 / 120)
  for (const mode of ['walk', 'bike']) {
    assert.deepEqual(ids(router.route({ ...args, mode, strategy: 'time' })), [0])
  }
})

test('duplicate off-network endpoints do not generate a round trip', () => {
  const router = network([a, c, d], [[0, 2], [2, 1]])
  assert.equal(router.route({ from: b, to: b }).distance, 0)
})

test('restricted turns preserve an alternative approach, mode exceptions and cuts on incoming roads', () => {
  const router = network([a, b, c, d], [[0, 1, 7, 0], [1, 2, 7, 0], [0, 3, 7, 0], [3, 1, 7, 0]], {
    turns: [{ from: 0, via: 1, to: 1, mask: 4, only: false }],
  })
  const args = { from: a, to: c }
  assert.deepEqual(ids(router.route(args)), [0, 1])
  assert.deepEqual(ids(router.route({ ...args, mode: 'drive' })), [2, 3, 1])
  assert.equal(router.route({ ...args, mode: 'drive', from: ab }), null)
})

test('mandatory turns still allow a trip to end at the restricted junction', () => {
  const router = network([a, b, c, d], [[0, 1, 7, 0], [1, 2, 7, 0], [1, 3, 7, 0]], {
    turns: [{ from: 0, via: 1, to: 1, mask: 4, only: true }],
  })
  assert.equal(router.route({ from: a, to: d, mode: 'drive' }), null)
  const destination = [114.002, 22.4999]
  const route = router.route({ from: a, to: destination, mode: 'drive' })
  assert.deepEqual(route.edges.map(edge => edge.type), ['road', 'connector'])
})

test('via-way restrictions apply only after matching the directed prefix, including artificial splits', () => {
  const island = [114.003, 22.503]
  const segments = [[0, 1, 7, 0], [1, 2, 7, 0], [2, 3, 7, 0], [2, 4, 7, 0], [4, 3, 7, 0], [5, 6]]
  for (const only of [true, false]) {
    const router = network([a, b, c, f, e, island, [114.004, 22.503]], segments, {
      viaTurns: [{ edges: [0, 2, only ? 6 : 4], mask: 4, only }],
    })
    const args = { from: a, to: f, mode: 'drive' }
    assert.deepEqual(ids(router.route(args)), [0, 1, 3, 4])
    assert.deepEqual(ids(router.route({ ...args, from: b })), [1, 2])
    assert.deepEqual(ids(router.route({ ...args, edits: [virtual(bc, island)] })), [0, 1, 1, 3, 4])
  }
})

let shenzhen
function realRouter() {
  if (!shenzhen) {
    const bytes = readFileSync(new URL('../public/data/graph.bin.gz', import.meta.url))
    shenzhen = new Router(gunzipSync(bytes).buffer)
  }
  return shenzhen
}

test('real Shenzhen graph: blocking a segment or junction changes the itinerary and undo restores it', () => {
  const router = realRouter()
  const from = router.search('市民中心')[0].point
  assert.ok(distance(router.search('深圳市民中心')[0].point, from) < 500)
  const to = router.search('深圳图书馆')[0].point
  for (const mode of ['walk', 'bike', 'drive']) {
    const args = { from, to, mode }
    const baseline = router.route(args)
    assert.ok(baseline.distance > distance(from, to) && baseline.distance < 4000)
    assert.ok(router.route({ ...args, strategy: 'time' }).duration <= baseline.duration + 0.001)
    const roads = baseline.edges.filter(edge => edge.type === 'road')
    const edge = roads[Math.floor(roads.length / 2)]
    const middle = router.get('road', edge.id).point
    const hit = router.pick(middle, 'road')
    assert.equal(hit.id, edge.id)
    const junction = router.pick(edge.coordinates.at(-1), 'node')
    approx(junction.distance, 0)
    const detour = router.route({ ...args, edits: [road(hit.id)] })
    assert.ok(!detour || !ids(detour).includes(hit.id))
    const withoutJunction = router.route({ ...args, edits: [node(junction.id)] })
    assert.ok(!withoutJunction || !withoutJunction.coordinates.some(p => distance(p, junction.point) < 0.01))
    assert.ok(!detour || detour.distance > baseline.distance)
    assert.deepEqual(router.route(args), baseline)
  }
})

test('real Shenzhen graph: bridge two disconnected service roads, then remove the link', () => {
  const router = realRouter()
  const west = [114.038781, 22.522443], south = [114.038959, 22.521616]
  const link = virtual([114.0391823, 22.5222721], [114.0391739, 22.521977])
  for (const mode of ['walk', 'bike', 'drive']) {
    for (const [from, to] of [[west, south], [south, west]]) {
      const args = { from, to, mode }
      assert.equal(router.route(args), null)
      const joined = router.route({ ...args, edits: [link] })
      assert.deepEqual(joined.edges.map(s => s.type), ['road', 'virtual', 'road'])
      approx(joined.edges[1].distance, distance(link.from, link.to))
      assert.ok(joined.distance > 120 && joined.distance < 130)
      assert.equal(router.route(args), null)
    }
  }
})

test('a drawn endpoint outside normal GPS snapping range still has a costed connection', () => {
  const router = network([a, b, c, f], [[0, 1], [2, 3]])
  const remote = [114.005, 22.519]
  for (const mode of ['walk', 'bike', 'drive']) {
    const item = router.virtual(ab, remote, mode)
    assert.ok(item.distance > 4000)
    const route = router.route({ from: ab, to: cf, edits: [item], mode })
    assert.deepEqual(route.edges.map(e => e.type), ['virtual', 'connector'])
    approx(route.distance, item.distance)
  }
})
