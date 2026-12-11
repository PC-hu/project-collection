import { bitOf, type MemoryCircuit, type NetId } from './memory-netlist'
import { isBit, type Bit, type Level } from './netlist'
import { compileCircuit, type MosState, type Signal, type Solution } from './solver'

export { buildMemory, type MemoryCircuit, type MemoryDevice, type NetId } from './memory-netlist'

export type Target = { kind: 'rom' | 'ram'; offset: number } | { kind: 'unmapped' | 'reserved' }
export type MemoryCommand = { op: 'read'; address: number } | { op: 'write'; address: number; value: number }

function assertByte(value: number, name: string) {
  if (!Number.isInteger(value) || value < 0 || value > 255) throw new RangeError(`${name} must be an integer from 0 to 255`)
}

export function decodeAddress(address: number): Target {
  assertByte(address, 'Address')
  if (address < 0x40) return { kind: 'rom', offset: address }
  if (address >= 0x80 && address <= 0x8f) return { kind: 'ram', offset: address - 0x80 }
  return { kind: address >= 0xfe ? 'reserved' : 'unmapped' }
}

const controls = (preN: Bit = 1, we: Bit = 0, ramWord: Bit = 0, ramRead: Bit = 0, romRead: Bit = 0) =>
  ({ preN, we, ramWord, ramRead, romRead })

const phases = {
  idle: controls(),
  ignored: controls(),
  'write-data': controls(1, 1),
  'write-select': controls(1, 1, 1),
  'write-isolate': controls(1, 1),
  'write-release': controls(),
  'read-precharge': controls(0),
  'read-release': controls(),
  'read-select': controls(1, 0, 1, 1),
  'read-sample': controls(1, 0, 1, 1),
  'read-isolate': controls(),
  'rom-sample': controls(1, 0, 0, 0, 1),
  'rom-release': controls(),
}

type Phase = keyof typeof phases
type Sample = Readonly<{ address: number; value: number; sequence: number }>
type SampleIssue = {
  kind: 'word'; net: NetId; expected: Bit; actual: Level
} | {
  kind: 'column'; bit: number; signals: Readonly<Record<NetId, Level>>
}

export interface MemorySnapshot {
  readonly phase: Phase
  readonly sequence: number
  readonly busy: boolean
  readonly step: number
  readonly total: number
  readonly command: Readonly<MemoryCommand> | null
  readonly sample: Sample | null
  readonly issue: SampleIssue | null
  readonly signals: Readonly<Record<NetId, Signal>>
  readonly mos: Readonly<Record<string, MosState>>
  readonly unstable: readonly NetId[]
}

function phaseList(command: MemoryCommand, target: Target): readonly Phase[] {
  if (target.kind === 'ram') return command.op === 'read'
    ? ['read-precharge', 'read-release', 'read-select', 'read-sample', 'read-isolate']
    : ['write-data', 'write-select', 'write-isolate', 'write-release']
  if (target.kind === 'rom' && command.op === 'read') return ['rom-sample', 'rom-release']
  return ['ignored']
}

function capture(circuit: MemoryCircuit, snapshot: MemorySnapshot, target: Target, address: number) {
  const { signals, phase } = snapshot
  const { pins, ram, rom } = circuit
  const ramRead = phase === 'read-sample'
  let issue: SampleIssue | null = null

  // Check select lines on both chips before trusting the shared bus.
  for (const [lines, selected] of [[ram.word, ramRead], [rom.word, !ramRead]] as const) {
    for (const [row, net] of lines.entries()) {
      const expected = Number(selected && 'offset' in target && row === target.offset) as Bit
      const actual = signals[net].level
      if (actual !== expected) return { issue: { kind: 'word', net, expected, actual } as const }
    }
  }
  let value = 0
  for (const [bit, data] of pins.data.entries()) {
    const bus = signals[data]
    const { bl, blb, dout } = ram.columns[bit]
    const output = ramRead ? dout : rom.columns[bit]
    if (!isBit(bus.level) || bus.source !== 'driven'
      || bus.level !== signals[output].level || signals[output].source !== 'driven'
      || (ramRead && (signals[bl].level !== bus.level || signals[blb].level !== 1 - bus.level))) {
      const observed = ramRead ? [bl, blb, dout, data] : [output, data]
      issue = { kind: 'column', bit, signals: Object.fromEntries(observed.map(net => [net, signals[net].level])) }
      break
    }
    value |= bus.level << bit
  }

  return issue ? { issue } : { sample: { value, address, sequence: snapshot.sequence } }
}

export function createMemory(circuit: MemoryCircuit) {
  const { nets, mos, pins, ram } = circuit
  const solve = compileCircuit(nets, mos)
  const bitlines = ram.columns.flatMap(({ bl, blb }) => [bl, blb])
  const initial = Object.fromEntries(ram.cells.flatMap(row => row.flatMap(({ q, qb }) => [[q, 0], [qb, 1]] as const)))
  let levels: Record<NetId, Level> = {}
  let charge: Partial<Record<NetId, Bit>> = {}
  let stable: { phase: Phase; command: Readonly<MemoryCommand> | null } = { phase: 'idle', command: null }
  let snapshot: MemorySnapshot

  function settle(phase: Phase, command: Readonly<MemoryCommand> | null, previous = levels): Solution<NetId> {
    const control = phases[phase]
    const inputs: Record<NetId, Bit> = {
      [pins.vdd]: 1, [pins.gnd]: 0, [pins.preN]: control.preN, [pins.we]: control.we,
      [pins.ramWordEnable]: control.ramWord, [pins.ramReadEnable]: control.ramRead, [pins.romReadEnable]: control.romRead,
    }
    for (const [bit, net] of pins.address.entries()) inputs[net] = bitOf(command?.address ?? 0, bit)
    if (control.we && command?.op === 'write') {
      for (const [bit, net] of pins.data.entries()) inputs[net] = bitOf(command.value, bit)
    }
    return solve(previous, inputs, charge)
  }

  function remember(solution: Solution<NetId>, phase: Phase, command: Readonly<MemoryCommand> | null) {
    if (solution.unstable.length) return
    levels = Object.fromEntries(nets.map(net => [net, solution.signals[net].level]))
    charge = {}
    for (const net of bitlines) {
      const level = levels[net]
      if (isBit(level)) charge[net] = level
    }
    stable = { phase, command }
  }

  function resetControls(): MemorySnapshot {
    // Keep the address and write drive in place until the selected row is closed.
    if (stable.phase === 'write-select') {
      const isolated = settle('write-isolate', stable.command)
      remember(isolated, 'write-isolate', stable.command)
    }
    const idle = settle('idle', stable.command)
    remember(idle, 'idle', null)
    snapshot = { ...idle, phase: 'idle', sequence: 0, busy: false, step: 0, total: 0, command: null, sample: null, issue: null }
    return snapshot
  }

  function advance(request: MemoryCommand): MemorySnapshot {
    assertByte(request.address, 'Address')
    if (request.op === 'write') assertByte(request.value, 'Write data')
    if (snapshot.unstable.length) return snapshot

    const command = snapshot.busy && snapshot.command ? snapshot.command : { ...request }
    const target = decodeAddress(command.address)
    const list = phaseList(command, target)
    const step = snapshot.busy ? snapshot.step + 1 : 1
    const phase = list[step - 1]
    const sequence = snapshot.sequence + 1

    // RAM already starts with an unselected phase. ROM settles new address
    // pins with both chips disabled before asserting its read enable.
    let previous = levels
    let solution: Solution<NetId> | undefined
    if (phase === 'rom-sample') {
      const setup = settle('idle', command)
      if (setup.unstable.length) solution = setup
      else previous = Object.fromEntries(nets.map(net => [net, setup.signals[net].level]))
    }
    solution ??= settle(phase, command, previous)
    remember(solution, phase, command)
    snapshot = { ...solution, phase, sequence, step, total: list.length, busy: step < list.length,
      command, sample: snapshot.sample, issue: step > 1 ? snapshot.issue : null }
    if (!solution.unstable.length && (phase === 'read-sample' || phase === 'rom-sample')) {
      snapshot = { ...snapshot, ...capture(circuit, snapshot, target, command.address) }
    }
    return snapshot
  }

  // Let the powered, disabled decoder and bus switches settle before
  // seeding the teaching latch values. Unknown gates at power-up can
  // otherwise connect the cells to indeterminate peripheral drives.
  const powered = settle('idle', null)
  levels = { ...Object.fromEntries(nets.map(net => [net, powered.signals[net].level])), ...initial }
  resetControls()
  return { get snapshot() { return snapshot }, advance, resetControls }
}
