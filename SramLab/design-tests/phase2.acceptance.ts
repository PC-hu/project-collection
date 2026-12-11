import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildMemory, createMemory, decodeAddress,
  type MemoryCircuit, type MemoryCommand, type MemorySnapshot,
} from '../src/memory'

const range = (size: number) => Array.from({ length: size }, (_, i) => i)
const rows = range(16)
const bits = range(8)
const words = range(64)
const bitOf = (byte: number, bit: number) => (byte >>> bit) & 1
const image = () => Uint8Array.from(words, n => (n * 73 + 0x96) & 255)
const read = (address: number): MemoryCommand => ({ op: 'read', address })
const write = (address: number, value: number): MemoryCommand => ({ op: 'write', address, value })
const writePhases = ['write-data', 'write-select', 'write-isolate', 'write-release'] as const
const readPhases = ['read-precharge', 'read-release', 'read-select', 'read-sample', 'read-isolate'] as const
type Memory = ReturnType<typeof createMemory>
const level = (s: MemorySnapshot, net: string) => s.signals[net].level

// The test owns the phase counts. A controller stuck in busy or ending early must fail.
function steps(m: Memory, cmd: MemoryCommand, phases: readonly MemorySnapshot['phase'][]) {
  const start = m.snapshot.sequence
  return phases.map((phase, i) => {
    const s = m.advance(cmd)
    assert.equal(s.phase, phase)
    assert.equal(s.sequence, start + i + 1)
    assert.equal(s.busy, i + 1 < phases.length)
    assert.deepEqual(s.command, cmd)
    assert.deepEqual(s.unstable, [])
    return s
  })
}

function checkWordLines(s: MemorySnapshot, lines: readonly string[], active = -1) {
  assert.deepEqual(lines.map(net => level(s, net)), lines.map((_, i) => Number(i === active)))
  if (active >= 0) assert.equal(s.signals[lines[active]].source, 'driven')
}

function checkCells(c: MemoryCircuit, s: MemorySnapshot, expected: readonly number[]) {
  for (const row of rows) for (const bit of bits) {
    const { q, qb } = c.ram.cells[row][bit]
    const value = bitOf(expected[row], bit)
    assert.deepEqual([level(s, q), level(s, qb)], [value, 1 - value], `row ${row}, bit ${bit}, ${s.phase}`)
  }
}

function checkByte(s: MemorySnapshot, lines: readonly string[], byte: number) {
  assert.deepEqual(lines.map(net => level(s, net)), bits.map(b => bitOf(byte, b)))
}

function checkReleasedBus(c: MemoryCircuit, s: MemorySnapshot) {
  assert.deepEqual(c.pins.data.map(net => level(s, net)), Array(8).fill('Z'))
}

function checkSample(s: MemorySnapshot, address: number, value: number) {
  assert.deepEqual(s.sample, { address, value, sequence: s.sequence })
}

test('128 distinct 6T cells attach to 16 word lines and eight differential columns', () => {
  const c = buildMemory(image())
  const byId = new Map(c.mos.map(m => [m.id, m]))
  assert.equal(byId.size, c.mos.length)
  const nets = new Set(c.nets)
  assert.equal(nets.size, c.nets.length)
  for (const m of c.mos) for (const pin of [m.gate, m.a, m.b]) assert.ok(nets.has(pin), m.id)
  assert.equal(c.ram.word.length, 16)
  assert.equal(c.ram.cells.length, 16)
  assert.equal(c.ram.columns.length, 8)
  const observed = [...c.ram.word, ...c.ram.columns.flatMap(col => [col.bl, col.blb, col.dout])]
  const cellDevices = new Set<string>()
  for (const row of rows) {
    assert.equal(c.ram.cells[row].length, 8)
    for (const bit of bits) {
      const { q, qb, mos } = c.ram.cells[row][bit]
      const { bl, blb } = c.ram.columns[bit]
      const wl = c.ram.word[row]
      observed.push(q, qb)
      const connections = [
        ['P_Q', 'PMOS', qb, c.pins.vdd, q], ['N_Q', 'NMOS', qb, q, c.pins.gnd],
        ['P_QB', 'PMOS', q, c.pins.vdd, qb], ['N_QB', 'NMOS', q, qb, c.pins.gnd],
        ['A_Q', 'NMOS', wl, bl, q], ['A_QB', 'NMOS', wl, blb, qb],
      ] as const
      assert.equal(Object.keys(mos).length, 6)
      // The fixture accepts either orientation of a bidirectional MOS channel.
      for (const [role, type, gate, a, b] of connections) {
        const id = mos[role]
        const m = byId.get(id)
        assert.ok(m, id)
        assert.deepEqual([m.type, m.gate, [m.a, m.b].sort()], [type, gate, [a, b].sort()], id)
        cellDevices.add(id)
      }
    }
  }
  assert.equal(cellDevices.size, 768)
  assert.equal(new Set(observed).size, observed.length)
})

test('every address decodes once; ROM and unused addresses cannot alias writable RAM', () => {
  const bytes = image()
  const c = buildMemory(bytes)
  const m = createMemory(c)
  bytes.fill(0) // Loading made the fixed connections independent of the caller's buffer.
  const ram = rows.map(row => (0x51 + 29 * row) & 255)
  for (const row of rows) steps(m, write(0x80 + row, ram[row]), writePhases)
  assert.equal(c.rom.word.length, 64)
  assert.equal(c.rom.columns.length, 8)
  assert.equal(c.rom.taps.length, 64)
  assert.equal(new Set(c.rom.taps.flat()).size, 64 * 8)
  assert.equal(c.pins.address.length, 8)
  assert.equal(c.pins.data.length, 8)
  const expected = image()
  const devices = new Map(c.mos.map(mos => [mos.id, mos]))
  for (const word of words) {
    assert.equal(c.rom.taps[word].length, 8)
    for (const bit of bits) {
      const tap = devices.get(c.rom.taps[word][bit])
      const rail = bitOf(expected[word], bit) ? c.pins.vdd : c.pins.gnd
      assert.ok(tap)
      assert.deepEqual([tap.gate, [tap.a, tap.b].sort()],
        [c.rom.word[word], [rail, c.rom.columns[bit]].sort()])
    }
  }
  for (const address of range(256)) {
    const target = address < 0x40 ? { kind: 'rom', offset: address }
      : address >= 0x80 && address <= 0x8f ? { kind: 'ram', offset: address - 0x80 }
      : { kind: address >= 0xfe ? 'reserved' : 'unmapped' }
    assert.deepEqual(decodeAddress(address), target, `address ${address}`)
    if (target.kind === 'ram') continue
    if (target.kind === 'rom') {
      const [sample, end] = steps(m, read(address), ['rom-sample', 'rom-release'])
      checkWordLines(sample, c.rom.word, address)
      checkWordLines(sample, c.ram.word)
      checkByte(sample, c.pins.address, address)
      checkByte(sample, c.rom.columns, expected[address])
      checkByte(sample, c.pins.data, expected[address])
      checkSample(sample, address, expected[address])
      assert.deepEqual(end.sample, sample.sample)
      checkWordLines(end, c.rom.word)
      checkReleasedBus(c, end)
    }
    const previous = structuredClone(m.snapshot.sample)
    const commands = target.kind === 'rom' ? [write(address, expected[address] ^ 255)]
      : [write(address, (address * 19 + 7) & 255), read(address)]
    for (const cmd of commands) {
      const [s] = steps(m, cmd, ['ignored'])
      checkWordLines(s, c.ram.word)
      checkWordLines(s, c.rom.word)
      assert.deepEqual([level(s, c.pins.preN), level(s, c.pins.we)], [1, 0])
      checkReleasedBus(c, s)
      assert.deepEqual(s.sample, previous)
      checkCells(c, s, ram)
    }
  }
  const inverted = expected.map(byte => byte ^ 255)
  const second = createMemory(buildMemory(inverted))
  for (const address of words) {
    const [s] = steps(m, read(address), ['rom-sample', 'rom-release'])
    checkSample(s, address, expected[address])
    const [other] = steps(second, read(address), ['rom-sample', 'rom-release'])
    checkSample(other, address, inverted[address])
  }
})

test('two opposing patterns in all 16 rows; every phase exposes the actual eight bits', () => {
  const c = buildMemory(image())
  const m = createMemory(c)
  let expected = rows.map(() => 0)
  checkCells(c, m.snapshot, expected)
  assert.equal(m.snapshot.sample, null)
  for (const xorMask of [0, 255]) {
    for (const i of rows) {
      const row = (5 * i + 7) % 16
      const address = 0x80 + row
      const value = ((row * 43 + 0xa5) & 255) ^ xorMask
      const after = expected.slice()
      after[row] = value
      const prior: MemorySnapshot['sample'] = structuredClone(m.snapshot.sample)
      const writeCycle = steps(m, write(address, value), writePhases)
      for (const [i, s] of writeCycle.entries()) {
        checkCells(c, s, i === 0 ? expected : after)
        checkWordLines(s, c.ram.word, i === 1 ? row : -1)
        checkWordLines(s, c.rom.word)
        assert.deepEqual([level(s, c.pins.preN), level(s, c.pins.we)], [1, Number(i < 3)])
        checkByte(s, c.pins.address, address)
        checkByte(s, c.ram.columns.map(col => col.bl), value)
        checkByte(s, c.ram.columns.map(col => col.blb), value ^ 255)
        if (i < 3) checkByte(s, c.pins.data, value)
        else checkReleasedBus(c, s)
        for (const r of rows) for (const cell of c.ram.cells[r]) {
          const state = r === row && i === 1 ? 'on' : 'off'
          assert.deepEqual([s.mos[cell.mos.A_Q], s.mos[cell.mos.A_QB]], [state, state])
        }
        assert.deepEqual(s.sample, prior)
      }
      expected = after
    }
    for (const row of [...rows].reverse()) {
      const address = 0x80 + row
      for (let repeat = 0; repeat < 2; repeat++) {
        const before: MemorySnapshot['sample'] = structuredClone(m.snapshot.sample)
        const cycle = steps(m, read(address), readPhases)
        for (const [i, s] of cycle.entries()) {
          checkCells(c, s, expected)
          checkWordLines(s, c.ram.word, i === 2 || i === 3 ? row : -1)
          checkWordLines(s, c.rom.word)
          assert.deepEqual([level(s, c.pins.preN), level(s, c.pins.we)], [Number(i > 0), 0])
          if (i < 2) {
            checkReleasedBus(c, s)
            for (const { bl, blb } of c.ram.columns) for (const net of [bl, blb]) {
              assert.deepEqual(s.signals[net], { level: 1, source: i === 0 ? 'driven' : 'charge' })
            }
          } else if (i < 4) {
            checkByte(s, c.ram.columns.map(col => col.bl), expected[row])
            checkByte(s, c.ram.columns.map(col => col.blb), expected[row] ^ 255)
            checkByte(s, c.ram.columns.map(col => col.dout), expected[row])
            checkByte(s, c.pins.data, expected[row])
          }
          if (i < 3) assert.deepEqual(s.sample, before)
        }
        checkSample(cycle[3], address, expected[row])
        assert.deepEqual(cycle[4].sample, cycle[3].sample)
        checkReleasedBus(c, cycle[4])
      }
    }
  }
})

test('changing physical connections changes ROM output and disables only one SRAM bit', () => {
  const bytes = image()
  const c = buildMemory(bytes)
  const row = 15, bit = 7, romAddress = 0x3e, romBit = 2
  const cell = c.ram.cells[row][bit]
  const removed = [cell.mos.A_Q, cell.mos.A_QB]
  const tap = c.rom.taps[romAddress][romBit]
  const rail = bitOf(bytes[romAddress], romBit) ? c.pins.vdd : c.pins.gnd
  const other = rail === c.pins.vdd ? c.pins.gnd : c.pins.vdd
  const changed = c.mos.filter(m => !removed.includes(m.id)).map(m => {
    if (m.id !== tap) return m
    assert.equal(m.gate, c.rom.word[romAddress])
    assert.deepEqual([m.a, m.b].sort(), [rail, c.rom.columns[romBit]].sort())
    return { ...m, a: m.a === rail ? other : m.a, b: m.b === rail ? other : m.b }
  })
  assert.equal(changed.length, c.mos.length - 2)
  const m = createMemory({ ...c, mos: changed })
  const [, selected] = steps(m, write(0x8f, 255), writePhases)
  checkWordLines(selected, c.ram.word, row)
  checkByte(selected, c.ram.columns.map(col => col.bl), 255)
  checkCells(c, selected, rows.map(r => r === row ? 0x7f : 0))
  const [good] = steps(m, read(romAddress), ['rom-sample', 'rom-release'])
  checkSample(good, romAddress, bytes[romAddress] ^ (1 << romBit))
  const [adjacent] = steps(m, read(romAddress + 1), ['rom-sample', 'rom-release'])
  checkSample(adjacent, romAddress + 1, bytes[romAddress + 1])
  const lastGood = structuredClone(adjacent.sample)
  const invalid = steps(m, read(0x8f), readPhases)[3]
  const { bl, blb } = c.ram.columns[bit]
  assert.deepEqual([level(invalid, bl), level(invalid, blb)], [1, 1])
  for (const col of c.ram.columns.slice(0, bit)) {
    assert.deepEqual([level(invalid, col.bl), level(invalid, col.blb), level(invalid, col.dout)], [1, 0, 1])
  }
  assert.deepEqual(invalid.sample, lastGood)
})

test('invalid input is atomic; a latched command and retained RAM survive control changes', () => {
  for (const length of [0, 63, 65]) assert.throws(() => buildMemory(new Uint8Array(length)), RangeError)
  const c = buildMemory(image())
  const m = createMemory(c)
  const [lastRead] = steps(m, read(0x13), ['rom-sample', 'rom-release'])
  checkSample(lastRead, 0x13, image()[0x13])
  for (const value of [-1, 256, 1.5, NaN, Infinity]) {
    const before = structuredClone(m.snapshot)
    assert.throws(() => decodeAddress(value), RangeError)
    assert.throws(() => m.advance(read(value)), RangeError)
    assert.throws(() => m.advance(write(0x80, value)), RangeError)
    assert.deepEqual(m.snapshot, before)
  }
  const begin = m.advance(write(0x8a, 0xc3))
  assert.equal(begin.phase, 'write-data')
  const selected = m.advance(write(0x80, 0))
  assert.equal(selected.phase, 'write-select')
  assert.deepEqual(selected.command, write(0x8a, 0xc3))
  checkWordLines(selected, c.ram.word, 10)
  checkByte(selected, c.pins.address, 0x8a)
  const expected = rows.map(row => row === 10 ? 0xc3 : 0)
  checkCells(c, selected, expected)
  const idle = m.resetControls()
  assert.deepEqual([idle.phase, idle.busy, idle.sequence, idle.sample, idle.command], ['idle', false, 0, null, null])
  checkWordLines(idle, c.ram.word)
  checkCells(c, idle, expected)
  const cycle = steps(m, read(0x8a), readPhases)
  checkSample(cycle[3], 0x8a, 0xc3)
})
