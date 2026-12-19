import type { Wire } from './circuit-parts'
import { buildComputer, type ComputerCircuit, type OpenContact } from './computer-netlist'
import { bitOf } from './memory-netlist'
import { isBit, type Bit, type Level } from './netlist'
import { compileCircuit, type Signal, type Solution } from './solver'

export type ComputerSnapshot = Solution<Wire> & {
  readonly cycle: number
  readonly step: number | null
  readonly halted: boolean
  readonly failure: string | null
}

export const clockPhaseLabels = {
  ready: '拍前准备',
  sample: '采样 / SRAM 写入脉冲',
  isolate: '关闭主锁存器 / 隔离 SRAM',
  release: '释放总线',
  edge: '上升沿写回',
  precharge: '总线建立 / 预充',
  discharge: '释放预充',
  select: '读取选通 / 下一拍准备',
} as const

type ClockPhase = keyof typeof clockPhaseLabels
export type ClockFrame = { readonly phase: ClockPhase; readonly snapshot: ComputerSnapshot }
export type ClockTrace = { readonly from: number; readonly frames: readonly ClockFrame[] }

export function readBits(signals: Readonly<Record<Wire, Signal>>, nodes: readonly Wire[]) {
  let number = 0
  for (const [bit, net] of nodes.entries()) {
    const level = signals[net].level
    if (!isBit(level)) return null
    number |= level << bit
  }
  return number
}

type Clock = { master: Bit; slave: Bit; charge: Bit; access: Bit; writePulse: Bit; busEnable: Bit }
const closed: Clock = { master: 0, slave: 0, charge: 0, access: 0, writePulse: 0, busEnable: 0 }
type LevelTable = Partial<Record<Wire, Level>>
const levelsOf = (solution: Solution<Wire>): LevelTable =>
  Object.fromEntries(Object.entries(solution.signals).map(([net, signal]) => [net, signal.level]))

export function createComputer(circuit: ComputerCircuit) {
  const { pins, memory, registers } = circuit
  let solve = compileCircuit(circuit.nets, circuit.mos, 256)
  const bitlines = memory.ram.columns.flatMap(({ bl, blb }) => [bl, blb])
  const latchSeed = [...circuit.cold, ...memory.ram.cells.flat()]
  const inputs: Record<Wire, Bit> = Object.fromEntries(pins.switches.map(net => [net, 0]))
  inputs[memory.pins.vdd] = 1
  inputs[memory.pins.gnd] = 0
  inputs[pins.reset] = 0
  let levels: LevelTable = {}
  let charge: Partial<Record<Wire, Bit>> = {}
  let clock = { ...closed }
  let solution: Solution<Wire>
  let snapshot: ComputerSnapshot
  let lastClock: ClockTrace | null = null
  let cycle = 0
  let failure: string | null = null

  function settle(label: string, stages: Partial<Clock>) {
    if (failure) return
    clock = { ...clock, ...stages }
    for (const [pin, level] of Object.entries(clock) as [keyof Clock, Bit][]) inputs[pins[pin]] = level
    solution = solve(levels, inputs, charge)
    if (solution.unstable.length) {
      failure = label
      return
    }
    levels = levelsOf(solution)
    charge = {}
    for (const net of bitlines) {
      const level = levels[net]
      if (level !== undefined && isBit(level)) charge[net] = level
    }
  }

  function currentSnapshot(): ComputerSnapshot {
    return {
      ...solution, cycle, failure,
      step: readBits(solution.signals, registers.SC),
      halted: solution.signals[registers.HALT[0]].level === 1,
    }
  }

  function settleClock(phase: ClockPhase, stages: Partial<Clock>) {
    settle(clockPhaseLabels[phase], stages)
  }

  function prepare(advance = settleClock) {
    // The clock always provides the same sequence. CMOS chip-select logic
    // decides whether an individual memory sees each pulse.
    advance('precharge', { slave: 0, charge: 1, busEnable: 1 })
    advance('discharge', { charge: 0 })
    advance('select', { access: 1 })
  }

  function reset() {
    failure = null
    lastClock = null
    // Break chip selection before changing any address, then apply reset
    // through the same master/slave latches as an ordinary clock edge.
    settle('复位前关闭存储器', { access: 0, writePulse: 0, master: 0, slave: 0 })
    inputs[pins.reset] = 1
    settle('复位建立', closed)
    settle('主锁存复位', { master: 1 })
    settle('关闭主锁存器', { master: 0 })
    settle('从锁存复位', { slave: 1 })
    settle('关闭从锁存器', { slave: 0 })
    inputs[pins.reset] = 0
    settle('释放复位', closed)
    cycle = 0
    prepare()
    return snapshot = currentSnapshot()
  }

  function tick() {
    if (snapshot.halted || failure) return snapshot
    const from = cycle
    const frames: ClockFrame[] = [{ phase: 'ready', snapshot }]
    function advance(phase: ClockPhase, stages: Partial<Clock>) {
      if (failure) return
      settleClock(phase, stages)
      if (!failure && phase === 'edge') cycle++
      frames.push({ phase, snapshot: currentSnapshot() })
    }
    // Setup is already visible. A pulse first captures D and opens a RAM
    // write wordline, then isolates the memory before the slave outputs
    // (PC, SC, data registers and LED) change together.
    advance('sample', { master: 1, writePulse: 1 })
    advance('isolate', { master: 0, writePulse: 0 })
    advance('release', { access: 0, busEnable: 0 })
    advance('edge', { slave: 1 })
    prepare(advance)
    lastClock = { from, frames }
    return snapshot = frames[frames.length - 1].snapshot
  }

  function stepInstruction(observe?: (snapshot: ComputerSnapshot) => void) {
    for (let i = 0; i < 4; i++) {
      const next = tick()
      observe?.(next)
      if (next.step === 0 || next.halted || next.failure) break
    }
    return snapshot
  }

  function setSwitches(byte: number) {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new RangeError('Switch value must be a byte')
    for (const [bit, net] of pins.switches.entries()) inputs[net] = bitOf(byte, bit)
    if (failure) return snapshot
    settle('输入开关', {})
    return snapshot = currentSnapshot()
  }

  function loadRom(image: Uint8Array, open?: OpenContact) {
    const replacement = buildComputer(image, open)
    const compiled = compileCircuit(replacement.nets, replacement.mos, 256)
    failure = null
    settle('替换 ROM 前释放总线', closed)
    circuit = replacement
    solve = compiled
    return reset()
  }

  // Cold power-up establishes the disconnected controls first. The starting
  // charge in the feedback latches is the teaching initial condition.
  settle('冷启动', closed)
  for (const { q, qb } of latchSeed) {
    levels[q] = 0
    levels[qb] = 1
  }
  reset()
  return {
    get snapshot() { return snapshot },
    get lastClock() { return lastClock },
    get circuit() { return circuit },
    tick, stepInstruction, reset, setSwitches, loadRom,
  }
}
