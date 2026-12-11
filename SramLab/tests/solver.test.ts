import assert from 'node:assert/strict'
import { test } from 'node:test'
import { netlist, strength, type Mos } from '../src/netlist'
import { solve } from '../src/solver'

const inputs = { VDD: 1, GND: 0, WE: 1 } as const
const mos = (id: string, a: Mos['a'], b: Mos['b'], options: Partial<Mos> = {}): Mos => ({
  id, type: 'NMOS', gate: 'WE', a, b, strength: strength.peripheral, ...options,
})

test('digital readout implements BL AND NOT BLB using only the six reader MOS', () => {
  const reader = netlist.filter(device => /^(INV_BL_|NOR_)/.test(device.id))
  assert.equal(reader.length, 6)
  for (const BL of [0, 1] as const) {
    for (const BLB of [0, 1] as const) {
      const result = solve(reader, {}, { ...inputs, BL, BLB })
      assert.equal(result.signals.DOUT.level, BL & (1 - BLB))
      assert.deepEqual(result.unstable, [])
    }
  }
})

test('equal drives conflict without propagating through fixed inputs', () => {
  const solution = solve([
    mos('pullup', 'VDD', 'Q0'), mos('pulldown', 'Q0', 'GND'), mos('neighbor', 'VDD', 'Q1'),
  ], {}, inputs)
  assert.deepEqual(solution.signals.Q0, { level: 'X', source: 'uncertain' })
  assert.deepEqual(solution.signals.VDD, { level: 1, source: 'external' })
  assert.deepEqual(solution.signals.Q1, { level: 1, source: 'driven' })
  assert.deepEqual(solution.signals.QB0, { level: 'Z', source: 'floating' })
})

test('a path is limited by its weakest switch and can carry a drive in either direction', () => {
  const solution = solve([
    mos('weak', 'VDD', 'Q1', { strength: strength.cellPullup }),
    mos('link', 'Q0', 'Q1'),
    mos('ground', 'Q0', 'GND', { strength: strength.cellPulldown }),
  ], {}, inputs)
  assert.equal(solution.signals.Q0.level, 0)
  assert.equal(solution.signals.Q1.level, 0)
})

test('an unknown switch changes only nodes where its potential drive can matter', () => {
  const pullup = mos('pullup', 'VDD', 'Q0')
  const uncertain = mos('maybe', 'Q0', 'GND', { gate: 'Q1' })
  const solution = solve([pullup, uncertain], {}, inputs)
  assert.equal(solution.mos.maybe, 'unknown')
  assert.equal(solution.signals.Q0.level, 'X')
  assert.equal(solution.signals.Q1.level, 'Z')
  const weaker = solve([pullup, { ...uncertain, strength: strength.access }], {}, inputs)
  assert.equal(weaker.signals.Q0.level, 1)
})

test('oscillation reports the affected node and leaves fixed rails intact', () => {
  const solution = solve([
    mos('pullup', 'VDD', 'Q0', { type: 'PMOS', gate: 'Q0' }), mos('pulldown', 'GND', 'Q0', { gate: 'Q0' }),
  ], { Q0: 0 }, inputs)
  assert.deepEqual(solution.unstable, ['Q0'])
  assert.equal(solution.signals.Q0.level, 'X')
  assert.equal(solution.signals.VDD.level, 1)
  assert.equal(solution.mos.pullup, 'unknown')
})
