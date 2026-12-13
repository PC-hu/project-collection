import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assemble, examplePrograms } from '../src/assembler'
import { buildComputerLayout, type Point, type Rect, type Segment } from '../src/computer-layout'
import { buildComputer } from '../src/computer-netlist'

const circuit = buildComputer(assemble(examplePrograms.increment.source).image)
const map = buildComputerLayout(circuit)
const touches = ([a, b]: Segment, [c, d]: Segment) => a.x <= d.x && c.x <= b.x && a.y <= d.y && c.y <= b.y
const contains = (path: Segment, p: Point) => touches(path, [p, p])
const through = ([a, b]: Segment, box: Rect) => a.x < box.x + box.width && b.x > box.x
  && a.y < box.y + box.height && b.y > box.y

test('each probe follows one continuous network across the whole hierarchy, with no open stubs', () => {
  assert.equal(map.root.mosCount, circuit.mos.length)
  assert.equal(map.networks.size, circuit.nets.length)
  const pins = new Set<string>()
  for (const [net, { paths, terminals }] of map.networks) {
    assert.ok(terminals.some(t => t.point === map.wireLocations.get(net)), net + ' must locate a physical pin')
    for (const { symbol, point, pin } of terminals) {
      pins.add(symbol.device.id + '/' + pin)
      assert.equal(symbol.device[pin], net)
      assert.equal(symbol.pins[pin], point)
      assert.ok(paths.some(path => contains(path, point)), symbol.device.id + '/' + pin)
    }
    // Supply rails are repeated power symbols, not a single sheet-wide wire.
    if (net === 'VDD' || net === 'GND') continue
    const ends = terminals.map(t => t.point).concat(map.root.children.flatMap(n => n.pads.get(net) ?? []))
    const remaining = new Set(paths)
    const visit = [paths[0]]
    remaining.delete(paths[0])
    while (visit.length) {
      const path = visit.pop()!
      for (const other of remaining) if (touches(path, other)) {
        remaining.delete(other)
        visit.push(other)
      }
      for (const point of path) {
        assert.ok(ends.some(p => p.x === point.x && p.y === point.y) || paths.some(other => other !== path && contains(other, point)),
          `${net} stops at ${point.x}, ${point.y}`)
      }
    }
    assert.equal(remaining.size, 0, net)
  }
  assert.equal(pins.size, circuit.mos.length * 3)
  assert.equal(map.networks.get('WL0')!.terminals.filter(t => t.pin === 'gate').length, 16)
  assert.ok(map.networks.get('ALU.C4')!.terminals.some(t => t.symbol.device.id.startsWith('alu.b4.')))
})

test('each crossing touches both sides of the module, with separate tracks around other blocks and MOS', () => {
  for (const node of map.byPart.values()) {
    const obstacles = node.children.map(c => c.rect).concat(node.devices.map(({ center }) =>
      ({ x: center.x - 20, y: center.y - 21, width: 40, height: 42 })))
    const contacts = [...node.ports, ...node.pads, ...node.children.flatMap(c => [...c.ports])]
    for (const [net, point] of contacts) {
      const trace = node.wires.find(w => w.net === net)
      assert.ok(trace?.paths.some(path => contains(path, point)), node.part.id + ' ' + net)
    }
    const tracks = new Map<string, { net: string; from: number; to: number }[]>()
    for (const { net, paths } of node.wires) for (const path of paths) {
      const [a, b] = path
      const horizontal = a.y === b.y
      assert.ok(horizontal ? a.x < b.x : a.x === b.x && a.y < b.y)
      assert.ok(!obstacles.some(box => through(path, box)), node.part.id + ' ' + net)
      const key = horizontal ? 'y' + a.y : 'x' + a.x
      const from = horizontal ? a.x : a.y, to = horizontal ? b.x : b.y
      const others = tracks.get(key) ?? []
      assert.ok(!others.some(t => t.net !== net && t.from < to && t.to > from), node.part.id + ' ' + net)
      others.push({ net, from, to })
      tracks.set(key, others)
    }
  }
})
