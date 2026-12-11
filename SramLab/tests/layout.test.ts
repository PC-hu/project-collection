import assert from 'node:assert/strict'
import { test } from 'node:test'
import { devices, junctions, terminal, traces, type Point } from '../src/layout'
import { netlist, type Net } from '../src/netlist'

function covers(net: Net, [x, y]: Point): boolean {
  return traces.some(trace => trace.net === net && trace.path.slice(1).some(([toX, toY], index) => {
    const [fromX, fromY] = trace.path[index]
    return (x === fromX && x === toX && y >= Math.min(fromY, toY) && y <= Math.max(fromY, toY))
      || (y === fromY && y === toY && x >= Math.min(fromX, toX) && x <= Math.max(fromX, toX))
  }))
}

test('every MOS appears once and its three drawn pins touch their actual nets', () => {
  assert.equal(devices.length, netlist.length)
  assert.deepEqual(new Set(devices.map(device => device.mos.id)), new Set(netlist.map(mos => mos.id)))
  for (const device of devices) {
    for (const pin of ['a', 'b', 'gate'] as const) {
      assert.ok(covers(device.mos[pin], terminal(device, pin)), `${device.mos.id}.${pin}`)
    }
  }
  for (const junction of junctions) assert.ok(covers(junction.net, junction.at), `${junction.net} at ${junction.at}`)
})
