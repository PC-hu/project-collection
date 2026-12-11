import { byNet, isBit, nets, strength, type Bit, type ByNet, type Level, type Mos, type Net } from './netlist'

export type MosState = 'on' | 'off' | 'unknown'
export type Signal = {
  level: Level
  source: 'external' | 'driven' | 'charge' | 'floating' | 'uncertain'
}

type Inputs = Partial<ByNet<Bit>>
type Charge = Partial<Record<'BL' | 'BLB', Bit>>
type DrivePair = [low: number, high: number]

export type Solution = {
  signals: ByNet<Signal>
  mos: Record<string, MosState>
  unstable: Net[]
}

function switchState(mos: Mos, levels: ByNet<Level>): MosState {
  const level = levels[mos.gate]
  if (!isBit(level)) return 'unknown'
  return level === (mos.type === 'NMOS' ? 1 : 0) ? 'on' : 'off'
}

function propagate(switches: readonly Mos[], inputs: Inputs, charge: Charge): ByNet<DrivePair> {
  const drives = byNet<DrivePair>(() => [0, 0])
  for (const net of nets) {
    const fixed = inputs[net]
    if (fixed !== undefined) drives[net][fixed] = strength.terminal
  }
  for (const net of ['BL', 'BLB'] as const) {
    const stored = charge[net]
    if (inputs[net] === undefined && stored !== undefined) drives[net][stored] = strength.charge
  }

  function spread(from: Net, to: Net, limit: number): boolean {
    if (inputs[to] !== undefined) return false
    let changed = false
    for (const level of [0, 1] as const) {
      const available = Math.min(drives[from][level], limit)
      if (available > drives[to][level]) {
        drives[to][level] = available
        changed = true
      }
    }
    return changed
  }

  // A rail or input can source a branch, but it never relays another branch's drive.
  let changed = true
  while (changed) {
    changed = false
    for (const mos of switches) {
      if (spread(mos.a, mos.b, mos.strength)) changed = true
      if (spread(mos.b, mos.a, mos.strength)) changed = true
    }
  }
  return drives
}

function resolve(guaranteed: DrivePair, possible: DrivePair, fixed?: Bit): Signal {
  if (fixed !== undefined) return { level: fixed, source: 'external' }

  const [low, high] = guaranteed
  if (low === 0 && high === 0 && possible[0] === 0 && possible[1] === 0) {
    return { level: 'Z', source: 'floating' }
  }
  if (low === high) return { level: 'X', source: 'uncertain' }

  const level = low > high ? 0 : 1
  const winning = guaranteed[level]
  if (possible[1 - level] >= winning) return { level: 'X', source: 'uncertain' }
  return { level, source: winning === strength.charge ? 'charge' : 'driven' }
}

const maxRounds = 40

export function solve(netlist: readonly Mos[], previous: Partial<ByNet<Level>>, inputs: Inputs, charge: Charge = {}): Solution {
  let levels = byNet<Level>(net => inputs[net] ?? previous[net] ?? 'Z')
  const history = [levels]
  const signature = (values: ByNet<Level>) => nets.map(net => values[net]).join('')
  const visited = new Map([[signature(levels), 0]])
  let signals = byNet<Signal>(() => ({ level: 'Z', source: 'floating' }))

  function result(unstable: Net[] = []): Solution {
    for (const net of unstable) signals[net] = { level: 'X', source: 'uncertain' }
    const finalLevels = byNet(net => signals[net].level)
    const mos = Object.fromEntries(netlist.map(device => [device.id, switchState(device, finalLevels)]))
    return { signals, mos, unstable }
  }

  for (let round = 0; round < maxRounds; round++) {
    const on: Mos[] = []
    const unknown: Mos[] = []
    for (const mos of netlist) {
      const state = switchState(mos, levels)
      if (state === 'on') on.push(mos)
      if (state === 'unknown') unknown.push(mos)
    }
    const guaranteed = propagate(on, inputs, charge)
    const possible = unknown.length ? propagate([...on, ...unknown], inputs, charge) : guaranteed
    signals = byNet(net => resolve(guaranteed[net], possible[net], inputs[net]))
    const next = byNet(net => signals[net].level)
    const key = signature(next)
    if (key === signature(levels)) return result()

    const repeat = visited.get(key)
    if (repeat !== undefined) {
      const cycle = history.slice(repeat)
      return result(nets.filter(net => cycle.some(values => values[net] !== next[net])))
    }
    visited.set(key, history.length)
    history.push(next)
    levels = next
  }

  const recent = history.slice(-8)
  return result(nets.filter(net => recent.some(values => values[net] !== levels[net])))
}
