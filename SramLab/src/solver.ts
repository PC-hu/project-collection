import { isBit, nets, strength, type Bit, type ByNet, type Level, type Mos, type Net } from './netlist'

export type MosState = 'on' | 'off' | 'unknown'
export type Signal = {
  level: Level
  source: 'external' | 'driven' | 'charge' | 'floating' | 'uncertain'
}

type Values<N extends string, T> = Partial<Record<N, T>>
type DrivePair = [low: number, high: number]

export type Solution<N extends string = Net> = {
  signals: Record<N, Signal>
  mos: Record<string, MosState>
  unstable: N[]
}

function mapNets<N extends string, T>(names: readonly N[], value: (net: N) => T): Record<N, T> {
  const values: Record<N, T> = Object.create(null)
  for (const net of names) values[net] = value(net)
  return values
}

function switchState<N extends string>(mos: Mos<N>, levels: Record<N, Level>): MosState {
  const level = levels[mos.gate]
  if (!isBit(level)) return 'unknown'
  return level === (mos.type === 'NMOS' ? 1 : 0) ? 'on' : 'off'
}

function propagate<N extends string>(
  names: readonly N[], switches: readonly Mos<N>[], inputs: Values<N, Bit>, charge: Values<N, Bit>,
): Record<N, DrivePair> {
  const drives = mapNets<N, DrivePair>(names, net => {
    const fixed = inputs[net]
    if (fixed !== undefined) return fixed === 0 ? [strength.terminal, 0] : [0, strength.terminal]
    const stored = charge[net]
    if (stored !== undefined) return stored === 0 ? [strength.charge, 0] : [0, strength.charge]
    return [0, 0]
  })

  function spread(from: N, to: N, limit: number): boolean {
    if (inputs[to] !== undefined) return false
    const source = drives[from]
    const target = drives[to]
    const low = Math.min(source[0], limit)
    const high = Math.min(source[1], limit)
    if (low <= target[0] && high <= target[1]) return false
    target[0] = Math.max(target[0], low)
    target[1] = Math.max(target[1], high)
    return true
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

export function solve(
  netlist: readonly Mos[], previous: Partial<ByNet<Level>>, inputs: Partial<ByNet<Bit>>,
  charge: Partial<Record<'BL' | 'BLB', Bit>> = {},
): Solution {
  return solveCircuit<Net>(nets, netlist, previous, inputs, { BL: charge.BL, BLB: charge.BLB })
}

// Only explicit charge entries are storage nodes. Other undriven nets resolve to Z.
export function solveCircuit<N extends string>(
  names: readonly N[], netlist: readonly Mos<N>[], previous: Values<N, Level>,
  inputs: Values<N, Bit>, charge: Values<N, Bit>,
): Solution<N> {
  let levels = mapNets<N, Level>(names, net => inputs[net] ?? previous[net] ?? 'Z')
  const history = [levels]
  const signature = (values: Record<N, Level>) => names.map(net => values[net]).join('')
  let currentKey = signature(levels)
  const visited = new Map([[currentKey, 0]])
  let signals = mapNets<N, Signal>(names, () => ({ level: 'Z', source: 'floating' }))

  function result(unstable: N[] = []): Solution<N> {
    for (const net of unstable) signals[net] = { level: 'X', source: 'uncertain' }
    const finalLevels = mapNets(names, net => signals[net].level)
    const mos = Object.fromEntries(netlist.map(device => [device.id, switchState(device, finalLevels)]))
    return { signals: { ...signals }, mos, unstable }
  }

  for (let round = 0; round < maxRounds; round++) {
    const on: Mos<N>[] = []
    const unknown: Mos<N>[] = []
    for (const mos of netlist) {
      const state = switchState(mos, levels)
      if (state === 'on') on.push(mos)
      if (state === 'unknown') unknown.push(mos)
    }
    const guaranteed = propagate(names, on, inputs, charge)
    const possible = unknown.length ? propagate(names, [...on, ...unknown], inputs, charge) : guaranteed
    signals = mapNets(names, net => resolve(guaranteed[net], possible[net], inputs[net]))
    const next = mapNets(names, net => signals[net].level)
    const key = signature(next)
    if (key === currentKey) return result()

    const repeat = visited.get(key)
    if (repeat !== undefined) {
      const cycle = history.slice(repeat)
      return result(names.filter(net => cycle.some(values => values[net] !== next[net])))
    }
    visited.set(key, history.length)
    history.push(next)
    levels = next
    currentKey = key
  }

  const recent = history.slice(-8)
  return result(names.filter(net => recent.some(values => values[net] !== levels[net])))
}
