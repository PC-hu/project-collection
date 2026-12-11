import { byNet, cellNets, isBit, netlist, type Bit, type Mos, type Row } from './netlist'
import { solve, type Solution } from './solver'

export type Operation = 'read' | 'write-0' | 'write-1'
export type Command = { row: Row; operation: Operation }

type Phase = {
  id: string
  name: string
  hint: string
  precharge: Bit
  write: Bit
  word: Bit
  sample?: true
}

const idle: Phase = {
  id: 'idle', name: '空闲', hint: '选定一行与操作，再逐相观察电路。', precharge: 1, write: 0, word: 0,
}

const writePhases: readonly Phase[] = [
  { ...idle, id: 'write-data', name: '建立数据', hint: '写驱动在 BL / BLB 上建立互补电平，两条字线关闭。', write: 1 },
  { ...idle, id: 'write-select', name: '写入选通', hint: '所选字线打开，访问管把位线接到单元的 Q / QB。', write: 1, word: 1 },
  { ...idle, id: 'write-isolate', name: '单元隔离', hint: '字线关闭，交叉耦合的反相器继续保持单元状态。', write: 1 },
  { ...idle, id: 'write-release', name: '写入结束 · 空闲', hint: '写驱动断开，两行单元各自保持。' },
]

const readPhases: readonly Phase[] = [
  { ...idle, id: 'read-precharge', name: '位线预充', hint: '两只预充 PMOS 导通，将 BL 和 BLB 拉高。', precharge: 0 },
  { ...idle, id: 'read-release', name: '释放预充', hint: '预充管截止，位线暂时靠残余电荷保持高电平。' },
  { ...idle, id: 'read-select', name: '读取选通', hint: '访问管打开，单元通过一侧的下拉管将该位线拉低。', word: 1 },
  { ...idle, id: 'read-sample', name: '数字采样', hint: '位线电平互补时，实验台记录 DOUT 的值。', word: 1, sample: true },
  { ...idle, id: 'read-isolate', name: '读取结束 · 空闲', hint: '字线关闭，存储值和上次采样均已保留。' },
]

type Sample = { row: Row; value: Bit; sequence: number }

export type Snapshot = Solution & {
  phase: Phase
  sequence: number
  command: Command | null
  step: number
  total: number
  busy: boolean
  sample: Sample | null
}

export function createExperiment(devices: readonly Mos[] = netlist) {
  let snapshot: Snapshot
  let charge: Partial<Record<'BL' | 'BLB', Bit>>
  let data: Bit

  function inputs(phase: Phase, row: Row) {
    return {
      VDD: 1, GND: 0, D: data, PRE_N: phase.precharge, WE: phase.write,
      WL0: row === 0 ? phase.word : 0, WL1: row === 1 ? phase.word : 0,
    } as const
  }

  function reset(): Snapshot {
    charge = {}
    data = 0
    const initial = solve(devices, { Q0: 0, QB0: 1, Q1: 1, QB1: 0 }, inputs(idle, 0))
    snapshot = { ...initial, phase: idle, sequence: 0, command: null, step: 0, total: 0, busy: false, sample: null }
    return snapshot
  }

  function advance(request: Command): Snapshot {
    if (snapshot.unstable.length > 0) return snapshot
    const command = snapshot.busy ? snapshot.command! : { ...request }
    const phases = command.operation === 'read' ? readPhases : writePhases
    const step = snapshot.busy ? snapshot.step + 1 : 1
    const phase = phases[step - 1]
    const sequence = snapshot.sequence + 1
    const row = command.row
    if (command.operation !== 'read') data = command.operation === 'write-1' ? 1 : 0

    const previous = byNet(net => snapshot.signals[net].level)
    const solution = solve(devices, previous, inputs(phase, row), charge)
    let sample = snapshot.sample
    if (solution.unstable.length === 0) {
      const signals = solution.signals
      for (const net of ['BL', 'BLB'] as const) {
        const level = signals[net].level
        if (isBit(level)) charge[net] = level
        else delete charge[net]
      }
      const bl = signals.BL.level
      const blb = signals.BLB.level
      const dout = signals.DOUT.level
      if (phase.sample && signals[cellNets[row].word].level === 1 && signals[cellNets[row === 0 ? 1 : 0].word].level === 0
        && isBit(bl) && isBit(blb) && bl !== blb && isBit(dout)) {
        sample = { row, value: dout, sequence }
      }
    }
    snapshot = { ...solution, phase, sequence, command, step, total: phases.length, busy: step < phases.length, sample }
    return snapshot
  }

  reset()
  return { get snapshot() { return snapshot }, reset, advance }
}
