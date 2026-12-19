import { addPart, part, port, type CircuitPart, type Part, type Wire } from './circuit-parts'
import { circuitBuilder } from './cmos'
import { buildMemory, type MemoryCircuit } from './memory-netlist'
import { inverter, strength, type Mos } from './netlist'

export const instructions = [
  'NOP', 'LDA', 'LDB', 'LDI', 'ADD', 'SUB', 'AND', 'OR',
  'NOT', 'STA', 'JMP', 'JZ', 'JC', 'INC', 'DEC', 'HLT',
] as const
export type Mnemonic = typeof instructions[number]

const bits = (width: number) => Array.from({ length: width }, (_, bit) => bit)
const vector = (prefix: string, width = 8) => bits(width).map(bit => prefix + bit)
const vdd = 'VDD'

export interface ComputerCircuit {
  readonly nets: readonly Wire[]
  readonly mos: readonly Mos<Wire>[]
  readonly map: CircuitPart
  readonly memory: MemoryCircuit
  readonly pins: {
    reset: Wire; master: Wire; slave: Wire; charge: Wire; access: Wire; writePulse: Wire; busEnable: Wire
    switches: readonly Wire[]
  }
  readonly registers: Readonly<Record<'PC' | 'IR' | 'OP' | 'SC' | 'A' | 'B' | 'Z' | 'C' | 'HALT' | 'LED', readonly Wire[]>>
  readonly control: Readonly<Record<'fetch' | 'read' | 'write' | 'writeRam' | 'readRam' | 'writeLed' | 'readSwitch' |
    'loadA' | 'loadB' | 'loadZ' | 'loadC' | 'incPc' | 'jumpPc', Wire>>
  readonly timing: readonly Wire[]
  readonly decode: Readonly<Record<Mnemonic, Wire>>
  readonly alu: { result: readonly Wire[]; carry: readonly Wire[]; sum: readonly Wire[]; zero: Wire }
  readonly cold: readonly { q: Wire; qb: Wire }[]
}

export type OpenContact = { id: string; pin: 'a' | 'b' | 'gate' }

export function buildComputer(image: Uint8Array, open?: OpenContact): ComputerCircuit {
  const memory = buildMemory(image)
  const { address, data, preN, we, ramWordEnable, ramReadEnable, romReadEnable } = memory.pins
  const b = circuitBuilder(memory.nets, memory.mos)
  const root = part('computer', '8 位计算机', 'module')
  const cpu = addPart(root, 'cpu', 'CPU', 'module', [port('地址', ...address), port('数据', ...data)])
  const control = addPart(cpu, 'control', '硬布线控制', 'module')
  const clock = addPart(root, 'clock', '时钟 / 复位', 'module')
  const input = addPart(root, 'switches', '输入开关 · FE', 'module', [port('数据', ...data)])
  const led = addPart(root, 'led', 'LED 锁存器 · FF', 'module', [port('数据', ...data)])
  root.children.push(...memory.hierarchy)
  const pins = {
    reset: 'RESET', master: 'CLOCK_MASTER', slave: 'CLOCK_SLAVE', charge: 'CLOCK_PRECHARGE',
    access: 'CLOCK_ACCESS', writePulse: 'CLOCK_WRITE', busEnable: 'CLOCK_BUS', switches: vector('SW'),
  }
  clock.ports.push(port('复位', pins.reset), port('时钟', pins.master, pins.slave),
    port('存储时序', pins.charge, pins.access, pins.writePulse, pins.busEnable))
  input.ports.push(port('开关', ...pins.switches))

  const registers = {
    PC: vector('PC.Q'), IR: vector('IR.Q'), OP: vector('OP.Q'), SC: vector('SC.Q', 2),
    A: vector('A.Q'), B: vector('B.Q'), Z: ['Z.Q'], C: ['C.Q'], HALT: ['HALT.Q'], LED: vector('LED.Q'),
  }
  const regs = {
    PC: addPart(cpu, 'pc', 'PC · 程序计数器', 'module'),
    IR: addPart(cpu, 'ir', 'IR · 操作码', 'module'),
    OP: addPart(cpu, 'op', 'OP · 操作数', 'module'),
    SC: addPart(cpu, 'sc', 'SC · 微步骤', 'module'),
    A: addPart(cpu, 'acc', 'A · 累加器', 'module'),
    B: addPart(cpu, 'regb', 'B · 操作寄存器', 'module'),
    Z: addPart(cpu, 'zero', 'Z · 零标志', 'module'),
    C: addPart(cpu, 'carry', 'C · 进位标志', 'module'),
    HALT: addPart(cpu, 'halt', '停机锁存器', 'module'),
    LED: led,
  }
  const alu = addPart(cpu, 'alu', 'ALU · 逐位进位', 'module')
  const mux = addPart(cpu, 'datapath', '地址与数据通路', 'module', [port('地址', ...address), port('数据', ...data)])
  const io = addPart(control, 'mmio', '地址片选', 'group', [port('地址', ...address)])
  const cold: { q: Wire; qb: Wire }[] = []

  const not = (owner: Part, id: string, a: Wire, out?: Wire) => b.gate(owner, id, 'NOT', [a], out)
  const and = (owner: Part, id: string, ...a: Wire[]) => b.gate(owner, id, 'AND', a)
  const or = (owner: Part, id: string, ...a: Wire[]) => b.gate(owner, id, 'OR', a)
  const xor = (owner: Part, id: string, a: Wire, c: Wire, out?: Wire) => b.gate(owner, id, 'XOR', [a, c], out)

  const resetBar = not(clock, 'clock.resetBar', pins.reset)
  const slaveBar = not(clock, 'clock.slaveBar', pins.slave)
  const running = b.gate(control, 'cu.run', 'NOR', [pins.reset, registers.HALT[0]], 'CU.RUN')

  function latch(owner: Part, id: string, d: Wire, dBar: Wire, enable: Wire, enableBar: Wire, q: Wire) {
    const qb = q + '_N'
    const stage = addPart(owner, id, 'D 锁存器', 'group', [port('D', d), port('开门', enable), port('Q / QB', q, qb)])
    for (const [stem, input, output] of [['q', qb, q], ['qb', q, qb]]) {
      const inv = addPart(stage, id + '.' + stem, '反馈反相器', 'gate', [port('输入', input), port('输出', output)])
      b.emit(inv, inverter(inv.id, input, output).map(device => ({
        ...device, strength: device.type === 'PMOS' ? strength.cellPullup : strength.cellPulldown,
      })))
    }
    b.transmission(stage, id + '.true', d, q, enable, enableBar)
    b.transmission(stage, id + '.inverse', dBar, qb, enable, enableBar)
    cold.push({ q, qb })
    return qb
  }

  function register(owner: Part, ds: readonly Wire[], outputs: readonly Wire[], load: Wire, columns?: readonly Part[]) {
    owner.ports.push(port('D', ...ds), port('Q', ...outputs), port('写使能', load))
    const prefix = owner.id
    const sample = or(owner, prefix + '.loadOrReset', load, pins.reset)
    const master = and(owner, prefix + '.masterGate', pins.master, sample)
    const masterBar = not(owner, prefix + '.masterBar', master)
    for (const [bit, q] of outputs.entries()) {
      const id = `${prefix}.b${bit}`
      const d = ds[bit]
      const cell = columns?.[bit] ?? addPart(owner, id, `bit ${bit}`, 'bit', [port('D', d), port('Q', q)])
      const desired = and(cell, id + '.resetMux', d, resetBar)
      const desiredBar = not(cell, id + '.dataBar', desired)
      const intermediate = q + '.M'
      const intermediateBar = latch(cell, id + '.master', desired, desiredBar, master, masterBar, intermediate)
      // The slave samples strongly buffered master nodes. Its opposite
      // stored value cannot feed back into the master through the switches.
      const copy = not(cell, id + '.copy', intermediateBar)
      const copyBar = not(cell, id + '.copyBar', intermediate)
      latch(cell, id + '.slave', copy, copyBar, pins.slave, slaveBar, q)
    }
  }

  // Both decoders are literal CMOS AND gates. Nothing in the clock driver
  // interprets an instruction or assigns the outputs of these gates.
  const opcode = addPart(control, 'opcode', '操作码译码', 'group', [port('IR', ...registers.IR.slice(0, 4))])
  const opcodeBars = registers.IR.slice(0, 4).map((q, i) => not(opcode, 'opcode.not' + i, q))
  const decode = Object.fromEntries(instructions.map((name, i) => [
    name, b.gate(opcode, 'opcode.' + name, 'AND', bits(4).map(bit =>
      (i & (1 << bit)) ? registers.IR[bit] : opcodeBars[bit]), 'OP.' + name),
  ])) as Record<Mnemonic, Wire>
  const timingPart = addPart(control, 'timing', '拍序译码', 'group', [port('SC', ...registers.SC)])
  const scBar = registers.SC.map((q, i) => not(timingPart, 'timing.not' + i, q))
  const timing = bits(4).map(i => b.gate(timingPart, 'timing.T' + i, 'AND', bits(2).map(bit =>
    (i & (1 << bit)) ? registers.SC[bit] : scBar[bit]), 'T' + i))
  const [t0, t1, , t3] = timing

  const f0 = and(control, 'cu.fetchIR', running, t0)
  const f1 = and(control, 'cu.fetchOP', running, t1)
  const fetch = or(control, 'cu.fetch', f0, f1)
  const exec = and(control, 'cu.execute', running, t3)
  const lda = and(control, 'cu.lda', exec, decode.LDA)
  const ldi = and(control, 'cu.ldi', exec, decode.LDI)
  const loadB = and(control, 'cu.ldb', exec, decode.LDB)
  const write = and(control, 'cu.sta', exec, decode.STA)
  const halt = and(control, 'cu.halt', exec, decode.HLT)
  const arithmetic = or(control, 'cu.arithmetic', decode.ADD, decode.SUB, decode.INC, decode.DEC)
  const logical = or(control, 'cu.logic', decode.AND, decode.OR, decode.NOT)
  const loadC = and(control, 'cu.loadC', exec, arithmetic)
  const loadZ = and(control, 'cu.loadZ', exec, or(control, 'cu.anyALU', arithmetic, logical))
  const loadA = or(control, 'cu.loadA', lda, ldi, loadZ)
  const read = or(control, 'cu.read', fetch, lda, loadB)
  const jz = and(control, 'cu.jz', decode.JZ, registers.Z[0])
  const jc = and(control, 'cu.jc', decode.JC, registers.C[0])
  const jumpPc = and(control, 'cu.jump', exec, or(control, 'cu.takeBranch', decode.JMP, jz, jc))
  control.ports.push(port('拍序', ...timing), port('读 / 写', read, write), port('写使能', loadA, loadB, loadZ, loadC),
    port('PC', fetch, jumpPc))

  // Reuse the complete ROM/SRAM transistor arrays and their physical address
  // decoder. This layer arbitrates who may drive the one shared data bus.
  const addressBar = address.map((net, i) => not(io, 'io.addressBar' + i, net))
  const ramHit = and(io, 'io.ram', address[7], ...addressBar.slice(4, 7))
  const romHit = and(io, 'io.rom', ...addressBar.slice(6))
  const switchHit = and(io, 'io.fe', addressBar[0], ...address.slice(1))
  const ledHit = and(io, 'io.ff', ...address)
  const readRam = and(io, 'io.readRam', read, ramHit)
  const writeRam = and(io, 'io.writeRam', write, ramHit)
  const writeLed = and(io, 'io.writeLed', write, ledHit)
  const selectRead = and(io, 'io.readWindow', read, pins.access)
  const readSwitch = and(io, 'io.readSwitch', selectRead, switchHit)
  const readLed = and(io, 'io.readLed', selectRead, ledHit)
  b.gate(io, 'io.romEnable', 'AND', [selectRead, romHit], romReadEnable)
  b.gate(io, 'io.ramOutput', 'AND', [readRam, pins.access], ramReadEnable)
  b.gate(io, 'io.precharge', 'NAND', [readRam, pins.charge], preN)
  b.gate(io, 'io.ramWrite', 'AND', [writeRam, pins.busEnable], we)
  b.gate(io, 'io.wordEnable', 'OR', [
    ramReadEnable, and(io, 'io.ramWordWrite', writeRam, pins.writePulse),
  ], ramWordEnable)

  function output(owner: Part, src: readonly Wire[], enable: Wire) {
    const bar = not(owner, owner.id + '.outputBar', enable)
    for (const [bit, from] of src.entries()) {
      const id = `${owner.id}.out${bit}`
      const buffered = not(owner, id + '.buffer', not(owner, id + '.invert', from))
      b.transmission(owner, id, buffered, data[bit], enable, bar)
    }
  }
  output(input, pins.switches, readSwitch)
  output(led, registers.LED, readLed)
  const store = addPart(mux, 'store', 'A → 数据总线', 'group', [port('A', ...registers.A), port('数据', ...data)])
  output(store, registers.A, and(mux, 'datapath.storeEnable', write, pins.busEnable))

  const fetching = or(mux, 'datapath.fetchAddress', t0, t1)
  const operating = not(mux, 'datapath.operandAddress', fetching)
  for (const [bit, net] of address.entries()) {
    b.select(mux, 'datapath.address' + bit, [
      { value: registers.PC[bit], enable: fetching }, { value: registers.OP[bit], enable: operating },
    ], net)
  }

  const sum = vector('ALU.S')
  const result = vector('ALU.OUT')
  const carry = vector('ALU.C', 9)
  const useB = or(alu, 'alu.useB', decode.ADD, decode.SUB)
  const invertB = or(alu, 'alu.invertB', decode.SUB, decode.DEC)
  b.gate(alu, 'alu.carryIn', 'OR', [decode.SUB, decode.INC], carry[0])
  alu.ports.push(port('A', ...registers.A), port('B', ...registers.B), port('结果', ...result), port('进位', ...carry))
  for (const [bit, a] of registers.A.entries()) {
    const id = 'alu.b' + bit
    const bitPart = addPart(alu, id, `bit ${bit}`, 'bit', [
      port('A / B', a, registers.B[bit]), port('进位', carry[bit], carry[bit + 1]), port('结果', result[bit]),
    ])
    const rawB = and(bitPart, id + '.rhsSelect', registers.B[bit], useB)
    const rhs = xor(bitPart, id + '.rhsXor', rawB, invertB)
    b.fullAdder(bitPart, id + '.adder', a, rhs, carry[bit], sum[bit], carry[bit + 1])
    const both = and(bitPart, id + '.and', a, registers.B[bit])
    const either = or(bitPart, id + '.or', a, registers.B[bit])
    const opposite = not(bitPart, id + '.not', a)
    b.select(bitPart, id + '.result', [
      { value: sum[bit], enable: arithmetic }, { value: both, enable: decode.AND },
      { value: either, enable: decode.OR }, { value: opposite, enable: decode.NOT },
    ], result[bit])
  }
  const zero = b.gate(alu, 'alu.zero', 'NOR', result, 'ALU.ZERO')

  const accBits = result.map((net, bit) => addPart(regs.A, 'acc.b' + bit, `bit ${bit}`, 'bit', [
    port('ALU', net), port('Q', registers.A[bit]),
  ]))
  const nextA = accBits.map((group, bit) => b.select(group, group.id + '.input', [
    { value: result[bit], enable: loadZ }, { value: data[bit], enable: lda }, { value: registers.OP[bit], enable: ldi },
  ]))
  register(regs.A, nextA, registers.A, loadA, accBits)
  register(regs.B, data, registers.B, loadB)
  register(regs.Z, [zero], registers.Z, loadZ)
  register(regs.C, [carry[8]], registers.C, loadC)
  register(regs.IR, data, registers.IR, f0)
  register(regs.OP, data, registers.OP, f1)
  register(regs.LED, data, registers.LED, writeLed)
  register(regs.HALT, [vdd], registers.HALT, halt)
  const scNext = [scBar[0], xor(regs.SC, 'sc.increment', registers.SC[0], registers.SC[1])]
  register(regs.SC, scNext, registers.SC, running)

  const incrementer = addPart(regs.PC, 'pc.increment', 'PC + 1', 'group')
  let propagate = vdd
  const pcIncrement = registers.PC.map((q, bit) => {
    const out = xor(incrementer, 'pc.inc' + bit, q, propagate)
    propagate = and(incrementer, 'pc.carry' + bit, q, propagate)
    return out
  })
  const pcNext = pcIncrement.map((value, bit) => b.select(regs.PC, 'pc.next' + bit, [
    { value, enable: fetch }, { value: registers.OP[bit], enable: jumpPc },
  ]))
  register(regs.PC, pcNext, registers.PC, or(regs.PC, 'pc.load', fetch, jumpPc))
  // A lifted contact leaves one pin floating. The hierarchy and the solver
  // reference the same freshly built device. Never mutate the previous ROM.
  if (open) {
    const device = b.mos.find(item => item.id === open.id)
    if (!device) throw new Error('找不到器件 ' + open.id)
    const isolated = 'OPEN.' + open.id + '.' + open.pin
    b.nets.add(isolated)
    device[open.pin] = isolated
  }
  return {
    nets: [...b.nets], mos: b.mos, map: root, memory, pins, registers, timing, decode, cold,
    control: { fetch, read, write, writeRam, readRam, writeLed, readSwitch, loadA, loadB, loadZ, loadC, incPc: fetch, jumpPc },
    alu: { result, carry, sum, zero },
  }
}
