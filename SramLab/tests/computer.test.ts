import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assemble, AssemblyError, examplePrograms } from '../src/assembler'
import { part, type CircuitPart } from '../src/circuit-parts'
import { circuitBuilder } from '../src/cmos'
import { createComputer, readBits } from '../src/computer'
import { buildComputerLayout, findComputerLocation, type LayoutNode } from '../src/computer-layout'
import { buildComputer, instructions } from '../src/computer-netlist'
import type { Bit } from '../src/netlist'
import { compileCircuit } from '../src/solver'

test('CMOS gates and full adder follow all truth-table rows', () => {
  const builder = circuitBuilder()
  const root = part('test', 'Test', 'module')
  for (const type of ['NOT', 'NAND', 'NOR', 'AND', 'OR', 'XOR', 'XNOR'] as const) {
    builder.gate(root, type, type, type === 'NOT' ? ['a'] : ['a', 'b'], type + '.out')
  }
  builder.fullAdder(root, 'FA', 'a', 'b', 'cin', 'sum', 'cout')
  const solve = compileCircuit([...builder.nets], builder.mos)
  for (const a of [0, 1] as const) for (const b of [0, 1] as const) for (const cin of [0, 1] as const) {
    const s = solve({}, { VDD: 1, GND: 0, a, b, cin } as Record<string, Bit>, {})
    assert.deepEqual(s.unstable, [])
    const expected = {
      'NOT.out': 1 - a, 'NAND.out': 1 - (a & b), 'NOR.out': 1 - (a | b),
      'AND.out': a & b, 'OR.out': a | b, 'XOR.out': a ^ b, 'XNOR.out': 1 - (a ^ b),
      sum: (a + b + cin) & 1, cout: (a + b + cin) >>> 1,
    }
    for (const [net, value] of Object.entries(expected)) assert.equal(s.signals[net].level, value, net)
  }
})

test('every device and port in the hierarchy references the physical simulated circuit', () => {
  const c = buildComputer(new Uint8Array(64))
  const modules = new Map<string, CircuitPart>()
  const devices = new Map<string, typeof c.mos[number]>()
  const nets = new Set(c.nets)
  function visit(node: CircuitPart) {
    assert.ok(!modules.has(node.id), node.id)
    modules.set(node.id, node)
    for (const port of node.ports) for (const wire of port.nets) assert.ok(nets.has(wire), wire)
    for (const d of node.devices) {
      assert.ok(!devices.has(d.id), d.id)
      devices.set(d.id, d)
      for (const wire of [d.gate, d.a, d.b]) assert.ok(nets.has(wire), wire)
    }
    for (const child of node.children) visit(child)
  }
  visit(c.map)
  assert.equal(devices.size, c.mos.length)
  for (const device of c.mos) assert.equal(devices.get(device.id), device)
  const first = modules.get('alu.b3.adder')!
  const second = modules.get('alu.b4.adder')!
  const gate = modules.get('alu.b3.adder.carry.restore')!
  const link = c.alu.carry[4]
  for (const layer of [first, second, gate]) assert.ok(layer.ports.some(port => port.nets.includes(link)))
  assert.ok(gate.devices.every(device => device.a === link || device.b === link))
  assert.ok(modules.get('acc.b4')?.ports.some(port => port.nets.includes(c.alu.result[4])))
})

test('world geometry includes every MOS and connects identical carry and writeback anchors across parts', () => {
  const c = buildComputer(new Uint8Array(64))
  const layout = buildComputerLayout(c)
  assert.equal(layout.byDevice.size, c.mos.length)
  const visited = new Set<string>()
  function visit(node: LayoutNode) {
    const { x, y, width, height } = node.rect
    const contains = (p: { x: number; y: number }) => p.x >= x && p.x <= x + width && p.y >= y && p.y <= y + height
    for (const point of node.ports.values()) assert.ok(contains(point), node.part.id)
    for (const placement of node.devices) {
      assert.ok(!visited.has(placement.device.id))
      visited.add(placement.device.id)
      for (const [pin, point] of Object.entries(placement.pins)) {
        assert.ok(contains(point))
        const net = placement.device[pin as 'a' | 'b' | 'gate']
        const wire = node.wires.find(trace => trace.net === net)
        // A private one-terminal node can properly have no drawn wire.
        if (!wire) continue
        assert.ok(wire.paths.some(([a, b]) =>
          point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x) &&
          point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y)), placement.device.id + ' ' + pin)
      }
    }
    for (const child of node.children) {
      assert.ok(contains(child.rect), child.part.id)
      assert.ok(contains({ x: child.rect.x + child.rect.width, y: child.rect.y + child.rect.height }), child.part.id)
      visit(child)
    }
  }
  visit(layout.root)
  assert.equal(visited.size, c.mos.length)
  const carry = c.alu.carry[4]
  const alu = layout.byPart.get('alu')!
  const bit3 = layout.byPart.get('alu.b3')!
  const bit4 = layout.byPart.get('alu.b4')!
  const p0 = bit3.ports.get(carry)!
  const p1 = bit4.ports.get(carry)!
  assert.equal(p0.y, p1.y)
  assert.ok(alu.wires.find(wire => wire.net === carry)?.paths.some(([a, b]) => a.y === p0.y && a.x <= p0.x && b.x >= p1.x))
  const writeback = c.alu.result[4]
  const cpu = layout.byPart.get('cpu')!
  const aReg = layout.byPart.get('acc')!
  const from = alu.ports.get(writeback)!
  const to = aReg.ports.get(writeback)!
  assert.equal(from.x, to.x)
  assert.ok(cpu.wires.find(wire => wire.net === writeback)?.paths.some(([a, b]) => a.x === from.x && a.y <= from.y && b.y >= to.y))
})

test('exact WL0 lookup prefers the signal and can explicitly select the decoder or a MOS', () => {
  const layout = buildComputerLayout(buildComputer(new Uint8Array(64)))
  const wire = findComputerLocation(layout, 'WL0', 'auto')
  assert.deepEqual(wire, { kind: 'wire', point: layout.wireLocations.get('WL0') })
  assert.equal(findComputerLocation(layout, 'WL0', 'wire')?.kind, 'wire')
  const decoder = findComputerLocation(layout, 'WL0', 'part')
  assert.ok(decoder?.kind === 'part')
  assert.equal(decoder.node.part.id, 'WL0')
  assert.equal(findComputerLocation(layout, 'WL0', 'mos'), null)
  const access = findComputerLocation(layout, 'R0C0_A_Q', 'mos')
  assert.ok(access?.kind === 'mos')
  assert.equal(access.device.device.gate, 'WL0')
})

function machine(source: string, switches = 0) {
  const c = buildComputer(assemble(source).image)
  const m = createComputer(c)
  m.setSwitches(switches)
  const reg = (name: keyof typeof c.registers) => readBits(m.snapshot.signals, c.registers[name])
  const ram = (row: number) => readBits(m.snapshot.signals, c.memory.ram.cells[row].map(({ q }) => q))
  function clock() {
    assert.equal(m.tick().failure, null)
  }
  function instruction() {
    assert.equal(m.stepInstruction().failure, null)
  }
  return { c, m, reg, ram, clock, instruction }
}

test('moves, ALU operations and NOP/HLT preserve the documented register and flag semantics', () => {
  const x = machine(`LDI 15
STA 0x80
LDB 0x80
NOP
LDA 0xFE
ADD
INC
NOT
AND
OR
SUB
DEC
STA 0xFF
LDA 0xFF
HLT`, 0xf0)
  const states = [
    [15, 0, 0, 0], [15, 0, 0, 0], [15, 15, 0, 0], [15, 15, 0, 0], [240, 15, 0, 0],
    [255, 15, 0, 0], [0, 15, 1, 1], [255, 15, 0, 1], [15, 15, 0, 1], [15, 15, 0, 1],
    [0, 15, 1, 1], [255, 15, 0, 0], [255, 15, 0, 0], [255, 15, 0, 0], [255, 15, 0, 0],
  ]
  for (const [i, expected] of states.entries()) {
    x.instruction()
    assert.deepEqual(['A', 'B', 'Z', 'C'].map(name => x.reg(name as 'A' | 'B' | 'Z' | 'C')), expected, 'instruction ' + i)
    assert.equal(x.reg('PC'), 2 * (i + 1))
    assert.equal(x.reg('SC'), 0)
  }
  assert.equal(x.reg('LED'), 0xff)
  assert.equal(x.ram(0), 15)
  assert.equal(x.m.snapshot.halted, true)
  const stopped = x.m.snapshot
  assert.equal(x.m.tick(), stopped)
  x.m.reset()
  assert.equal(x.ram(0), 15)
  for (const register of ['PC', 'SC', 'Z', 'C', 'LED', 'HALT'] as const) assert.equal(x.reg(register), 0)
  assert.equal(readBits(x.m.snapshot.signals, x.c.memory.pins.address), 0)
  assert.equal(readBits(x.m.snapshot.signals, x.c.memory.pins.data), 3)
  x.m.loadRom(assemble('LDA 0x80\nSTA 0xFF\nHLT').image)
  assert.equal(x.ram(0), 15)
  x.instruction()
  x.instruction()
  assert.equal(x.reg('LED'), 15)
})

test('input plus one is sampled at ADD T3 and appears at LED only on the next STA edge', () => {
  for (const [input, value, flag] of [[15, 16, 0], [255, 0, 1]]) {
    const x = machine(examplePrograms.increment.source, input)
    x.instruction()
    x.clock()
    x.clock()
    x.clock()
    assert.equal(x.ram(0), 0)
    assert.equal(x.m.snapshot.signals[x.c.memory.ram.word[0]].level, 0)
    assert.equal(readBits(x.m.snapshot.signals, x.c.memory.pins.data), 1)
    x.clock()
    assert.equal(x.ram(0), 1)
    x.instruction()
    x.instruction()
    for (let i = 0; i < 3; i++) x.clock()
    const before = x.m.snapshot
    assert.equal(before.step, 3)
    assert.equal(before.cycle, 19)
    assert.equal(x.reg('A'), input)
    assert.equal(x.reg('B'), 1)
    assert.equal(x.reg('LED'), 0)
    assert.equal(readBits(before.signals, x.c.alu.result), value)
    assert.equal(before.signals[x.c.alu.carry[4]].level, 1)
    assert.equal(before.signals[x.c.control.loadA].level, 1)
    x.clock()
    assert.deepEqual([x.reg('A'), x.reg('Z'), x.reg('C'), x.reg('LED')], [value, flag, flag, 0])
    assert.equal(readBits(before.signals, x.c.registers.A), input)
    for (let i = 0; i < 3; i++) x.clock()
    assert.equal(x.m.snapshot.signals[x.c.control.writeLed].level, 1)
    assert.equal(readBits(x.m.snapshot.signals, x.c.memory.pins.address), 0xff)
    assert.equal(x.reg('LED'), 0)
    x.clock()
    assert.equal(x.reg('LED'), value)
    x.instruction()
    assert.equal(x.m.snapshot.halted, true)
  }
})

test('one macro tick retains the real ordered SRAM write subphases and MOS states', () => {
  const program = 'LDI 0\nSTA 0x80\nLDI 1\nSTA 0x80\nLDA 0x80\nHLT'
  const x = machine(program)
  for (let cycle = 0; cycle < 15; cycle++) x.clock()
  const setup = x.m.snapshot
  const cell = x.c.memory.ram.cells[0][0]
  const word = x.c.memory.ram.word[0]
  const nextWord = x.c.memory.ram.word[1]
  const pulse = x.c.pins.writePulse
  const { bl, blb } = x.c.memory.ram.columns[0]
  const { we } = x.c.memory.pins
  const signals = (s: typeof setup) =>
    [word, pulse, cell.q, cell.qb, bl, blb, we].map(net => s.signals[net].level)
  const access = (s: typeof setup) => [s.mos[cell.mos.A_Q], s.mos[cell.mos.A_QB]]

  assert.deepEqual([setup.cycle, setup.step, x.reg('PC')], [15, 3, 8])
  assert.deepEqual(signals(setup), [0, 0, 0, 1, 1, 0, 1])
  x.clock()
  const after = x.m.snapshot
  const trace = x.m.lastClock
  assert.ok(trace)
  assert.equal(trace.from, 15)
  assert.deepEqual(trace.frames.map(frame => frame.phase),
    ['ready', 'sample', 'isolate', 'release', 'edge', 'precharge', 'discharge', 'select'])
  assert.equal(trace.frames[0].snapshot, setup)
  assert.equal(trace.frames.at(-1)?.snapshot, after)
  assert.deepEqual(trace.frames.map(({ snapshot: s }) => [s.cycle, s.step]),
    [[15, 3], [15, 3], [15, 3], [15, 3], [16, 0], [16, 0], [16, 0], [16, 0]])
  const [, sample, isolation, release] = trace.frames
  assert.deepEqual(signals(sample.snapshot), [1, 1, 1, 0, 1, 0, 1])
  assert.deepEqual(signals(isolation.snapshot), [0, 0, 1, 0, 1, 0, 1])
  assert.equal(release.snapshot.signals[we].level, 0)
  assert.equal(sample.snapshot.signals[word].source, 'driven')
  assert.equal(sample.snapshot.signals[pulse].source, 'external')
  assert.equal(sample.snapshot.signals[nextWord].level, 0)
  assert.deepEqual(trace.frames.map(({ snapshot: s }) => access(s)),
    [['off', 'off'], ['on', 'on'], ...Array.from({ length: 6 }, () => ['off', 'off'])])
  x.instruction()
  assert.equal(x.reg('A'), 1)
  assert.deepEqual(signals(setup), [0, 0, 0, 1, 1, 0, 1])
  x.m.reset()
  assert.equal(x.m.lastClock, null)

  const disconnected = x.c.mos.filter(mos => mos.id !== cell.mos.A_Q && mos.id !== cell.mos.A_QB)
  const broken = createComputer({ ...x.c, mos: disconnected })
  for (let cycle = 0; cycle < 16; cycle++) assert.equal(broken.tick().failure, null)
  const attempt = broken.lastClock?.frames[1].snapshot
  assert.ok(attempt)
  assert.equal(attempt.signals[word].level, 1)
  assert.equal(attempt.signals[pulse].level, 1)
  assert.equal(attempt.signals[cell.q].level, 0)
})

test('DEC/JZ/JMP countdown and both JC paths use the physical PC select', () => {
  const x = machine(examplePrograms.countdown.source)
  const written: number[] = []
  const branches: [number, number][] = []
  for (let i = 0; i < 80 && !x.m.snapshot.halted; i++) {
    const s = x.m.snapshot
    const { jumpPc, writeLed } = x.c.control
    const branch = s.step === 3 && x.reg('IR') === 0x0b
    const taken = s.signals[jumpPc].level
    const store = s.signals[writeLed].level === 1
    x.clock()
    if (store) written.push(x.reg('LED')!)
    if (branch) branches.push([Number(taken), x.reg('PC')!])
  }
  assert.deepEqual(written, [3, 2, 1, 0])
  assert.deepEqual(branches, [[0, 8], [0, 8], [1, 10]])
  assert.equal(x.m.snapshot.halted, true)
  for (const [input, output] of [[0x0f, 1], [0xff, 2]]) {
    const c = machine(examplePrograms.carry.source, input)
    for (let i = 0; i < 14 && !c.m.snapshot.halted; i++) c.instruction()
    assert.equal(c.m.snapshot.halted, true)
    assert.equal(c.reg('LED'), output)
  }
})

test('cutting the A bit 4 slave input path leaves the ALU result intact but prevents writeback', () => {
  const c = buildComputer(assemble(examplePrograms.increment.source).image)
  const mos = c.mos.filter(({ id }) => !/^acc\.b4\.slave\.(true|inverse)_[NP]$/.test(id))
  assert.equal(mos.length, c.mos.length - 4)
  const m = createComputer({ ...c, mos })
  m.setSwitches(15)
  for (let i = 0; i < 19; i++) assert.equal(m.tick().failure, null)
  assert.equal(readBits(m.snapshot.signals, c.alu.result), 16)
  assert.equal(readBits(m.snapshot.signals, c.registers.A), 15)
  assert.equal(m.tick().failure, null)
  assert.equal(readBits(m.snapshot.signals, c.registers.A), 0)
  assert.equal(readBits(m.snapshot.signals, c.registers.LED), 0)
})

test('math examples fit ROM and handle zero inputs on the physical CPU', () => {
  for (const example of Object.values(examplePrograms)) assemble(example.source)
  const { multiply, divide, power, log2, exp } = examplePrograms
  for (const [source, switches, led, a] of [
    [multiply.source.replace('LDI 3', 'LDI 0'), 255, 0, 0],
    [divide.source.replace('LDI 5', 'LDI 0'), 17, 255, 255],
    [power.source, 0, 1, 255],
    [log2.source, 0, 255, 255],
    [exp.source, 0, 64, 255],
  ] as const) {
    const x = machine(source, switches)
    for (let step = 0; step < 16 && !x.m.snapshot.halted; step++) x.instruction()
    assert.ok(x.m.snapshot.halted, source)
    assert.deepEqual([x.reg('LED'), x.reg('A')], [led, a], source)
  }
})

test('two-pass assembler packs every opcode and validates labels, operands and ROM capacity', () => {
  const operand = new Set(['LDA', 'LDB', 'LDI', 'STA', 'JMP', 'JZ', 'JC'])
  const all = instructions.map(name => operand.has(name) ? name + ' 0b10101010' : name).join('\n')
  const { image } = assemble(all)
  for (const [opcode, name] of instructions.entries()) {
    assert.deepEqual([...image.slice(2 * opcode, 2 * opcode + 2)], [opcode, operand.has(name) ? 170 : 0])
  }
  const label = assemble('jmp Next ; forward\n NOP\nnext: HLT')
  assert.deepEqual([...label.image.slice(0, 6)], [10, 4, 0, 0, 15, 0])
  for (const source of ['LABEL: NOP\nlabel: HLT', 'JMP nowhere', 'ADD 1', 'LDI 256', 'LDI', '??', 'NOP\n'.repeat(33)]) {
    assert.throws(() => assemble(source), AssemblyError)
  }
})
