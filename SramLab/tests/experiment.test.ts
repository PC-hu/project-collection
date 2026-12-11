import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createExperiment, type Command, type Snapshot } from '../src/experiment'
import { cellNets, netlist, type Bit, type Net, type Row } from '../src/netlist'

type Experiment = ReturnType<typeof createExperiment>
const levels = (snapshot: Snapshot, ...nets: Net[]) => nets.map(net => snapshot.signals[net].level)
const stored = (snapshot: Snapshot) => levels(snapshot, 'Q0', 'Q1')
const rows = [0, 1] as const

function complete(experiment: Experiment, command: Command): Snapshot {
  const phases = command.operation === 'read' ? 5 : 4
  for (let step = 1; step <= phases; step++) {
    const snapshot = experiment.advance(command)
    assert.equal(snapshot.step, step)
    assert.deepEqual(snapshot.unstable, [])
    assert.equal(snapshot.busy, step < phases)
    assert.equal(snapshot.signals[command.row === 0 ? 'WL1' : 'WL0'].level, 0)
    assert.ok(snapshot.signals.PRE_N.level !== 0 || snapshot.signals.WE.level === 0)
    assert.ok(snapshot.signals.PRE_N.level !== 0 || snapshot.signals[cellNets[command.row].word].level === 0)
  }
  return experiment.snapshot
}

function write(experiment: Experiment, row: Row, value: Bit) {
  return complete(experiment, { row, operation: value === 1 ? 'write-1' : 'write-0' })
}

test('two 6T cells have independent storage and share the peripheral bitlines', () => {
  assert.equal(netlist.length, 28)
  assert.equal(new Set(netlist.map(mos => mos.id)).size, 28)
  assert.equal(netlist.filter(mos => !mos.id.startsWith('R')).length, 16)
  for (const row of rows) {
    const { word, q, qb } = cellNets[row]
    const cell = netlist.filter(mos => mos.id.startsWith(`R${row}_`))
    assert.deepEqual(cell.map(({ type, gate, a, b }) => [type, gate, a, b]), [
      ['PMOS', qb, 'VDD', q], ['NMOS', qb, q, 'GND'],
      ['PMOS', q, 'VDD', qb], ['NMOS', q, qb, 'GND'],
      ['NMOS', word, 'BL', q], ['NMOS', word, qb, 'BLB'],
    ])
  }
})

test('the walkthrough derives all write and read phases from the circuit', () => {
  const experiment = createExperiment()
  const observedNets = ['PRE_N', 'WE', 'WL0', 'WL1', 'BL', 'BLB', 'Q0', 'QB0', 'Q1', 'QB1', 'DOUT'] as const
  const expect = (values: (Bit | 'X' | 'Z')[]) => {
    assert.deepEqual(levels(experiment.snapshot, ...observedNets), values, experiment.snapshot.phase.id)
  }
  expect([1, 0, 0, 0, 'Z', 'Z', 0, 1, 1, 0, 'X'])

  const writeOne: Command = { row: 0, operation: 'write-1' }
  const writeZero: Command = { row: 1, operation: 'write-0' }
  experiment.advance(writeOne)
  expect([1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1])
  assert.equal(experiment.snapshot.signals.BL.source, 'driven')
  assert.equal(experiment.snapshot.mos.R0_A_Q, 'off')
  experiment.advance(writeZero)
  assert.deepEqual(experiment.snapshot.command, writeOne)
  expect([1, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1])
  assert.equal(experiment.snapshot.mos.R0_A_Q, 'on')
  assert.equal(experiment.snapshot.mos.R0_A_QB, 'on')
  assert.equal(experiment.snapshot.mos.R1_A_Q, 'off')
  experiment.advance(writeOne)
  expect([1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1])
  assert.equal(experiment.snapshot.mos.R0_A_Q, 'off')
  assert.equal(experiment.snapshot.mos.R0_P_Q, 'on')
  assert.equal(experiment.snapshot.mos.R0_N_QB, 'on')
  experiment.advance(writeOne)
  expect([1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1])
  assert.equal(experiment.snapshot.signals.BL.source, 'charge')
  assert.equal(experiment.snapshot.sample, null)
  write(experiment, 1, 0)
  expect([1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0])

  const read: Command = { row: 1, operation: 'read' }
  experiment.advance(read)
  expect([0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0])
  assert.equal(experiment.snapshot.mos.PRE_BL, 'on')
  assert.equal(experiment.snapshot.signals.BL.source, 'driven')
  experiment.advance(read)
  expect([1, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0])
  assert.equal(experiment.snapshot.mos.PRE_BL, 'off')
  assert.equal(experiment.snapshot.signals.BL.source, 'charge')
  assert.equal(experiment.snapshot.signals.BLB.source, 'charge')
  experiment.advance(read)
  expect([1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0])
  assert.equal(experiment.snapshot.sample, null)
  experiment.advance(read)
  expect([1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0])
  const sample = { row: 1, value: 0, sequence: 12 }
  assert.deepEqual(experiment.snapshot.sample, sample)
  experiment.advance(read)
  expect([1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0])
  assert.deepEqual(experiment.snapshot.sample, sample)
  experiment.advance({ row: 0, operation: 'read' })
  assert.deepEqual(experiment.snapshot.sample, sample)
  assert.equal(experiment.snapshot.signals.D.level, 0)

  experiment.reset()
  expect([1, 0, 0, 0, 'Z', 'Z', 0, 1, 1, 0, 'X'])
  assert.equal(experiment.snapshot.sequence, 0)
  assert.equal(experiment.snapshot.sample, null)
})

for (const left of rows) {
  for (const right of rows) {
    test(`state ${left}${right}: read each row twice, flip or rewrite either row`, () => {
      const experiment = createExperiment()
      const bits = [left, right] as const
      write(experiment, 0, left)
      write(experiment, 1, right)
      assert.deepEqual(stored(experiment.snapshot), bits)

      for (const row of rows) {
        const operation: Command = { row, operation: 'read' }
        for (const value of [bits[row], (1 - bits[row]) as Bit, bits[row]]) {
          write(experiment, row, value)
          const expected = row === 0 ? [value, right] : [left, value]
          assert.deepEqual(stored(experiment.snapshot), expected)
          for (let count = 0; count < 2; count++) {
            const done = complete(experiment, operation)
            assert.deepEqual(done.sample, { row, value, sequence: done.sequence - 1 })
            assert.deepEqual(stored(done), expected)
            assert.deepEqual(levels(done, 'QB0', 'QB1'), expected.map(bit => 1 - bit))
          }
        }
      }
    })
  }
}

test('disconnecting row 0 access transistors prevents writes and valid read sampling', () => {
  const experiment = createExperiment(netlist.filter(mos => !['R0_A_Q', 'R0_A_QB'].includes(mos.id)))
  const request: Command = { row: 0, operation: 'write-1' }
  experiment.advance(request)
  const selected = experiment.advance(request)
  assert.deepEqual(levels(selected, 'WL0', 'BL', 'BLB', 'Q0', 'QB0'), [1, 1, 0, 0, 1])
  experiment.advance(request)
  experiment.advance(request)
  const goodRead = complete(experiment, { row: 1, operation: 'read' })
  assert.equal(goodRead.sample?.value, 1)
  const invalidRead = complete(experiment, { row: 0, operation: 'read' })
  assert.deepEqual(levels(invalidRead, 'BL', 'BLB'), [1, 1])
  assert.deepEqual(invalidRead.sample, goodRead.sample)
})
