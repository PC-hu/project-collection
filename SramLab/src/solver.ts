import { nets, strength, type Bit, type ByNet, type Level, type Mos, type Net } from './netlist'

export type MosState = 'on' | 'off' | 'unknown'
export type Signal = {
  level: Level
  source: 'external' | 'driven' | 'charge' | 'floating' | 'uncertain'
}

type Values<N extends string, T> = Partial<Record<N, T>>
export type Solution<N extends string = Net> = {
  signals: Record<N, Signal>
  mos: Record<string, MosState>
  unstable: N[]
}

const floating = 2
const uncertain = 3
const display: readonly Level[] = [0, 1, 'Z', 'X']
const encode = (level?: Level): number => level === 'Z' || level === undefined ? floating : level === 'X' ? uncertain : level

export function solve(
  netlist: readonly Mos[], previous: Partial<ByNet<Level>>, inputs: Partial<ByNet<Bit>>,
  charge: Partial<Record<'BL' | 'BLB', Bit>> = {},
): Solution {
  return solveCircuit<Net>(nets, netlist, previous, inputs, { BL: charge.BL, BLB: charge.BLB })
}

export function solveCircuit<N extends string>(
  names: readonly N[], netlist: readonly Mos<N>[], previous: Values<N, Level>,
  inputs: Values<N, Bit>, charge: Values<N, Bit>,
): Solution<N> {
  return compileCircuit(names, netlist)(previous, inputs, charge)
}

// Compile only the physical connectivity. Both guaranteed and possible paths
// still use the same bidirectional strength propagation at every settle.
export function compileCircuit<N extends string>(names: readonly N[], devices: readonly Mos<N>[], maxRounds = 40) {
  const index = new Map(names.map((net, i) => [net, i]))
  function pin(net: N) {
    const i = index.get(net)
    if (i === undefined) throw new Error(`Undeclared network ${net}`)
    return i
  }
  const gate = Int32Array.from(devices, device => pin(device.gate))
  const a = Int32Array.from(devices, device => pin(device.a))
  const b = Int32Array.from(devices, device => pin(device.b))
  const limit = Uint8Array.from(devices, device => device.strength)
  const active = Uint8Array.from(devices, device => device.type === 'NMOS' ? 1 : 0)
  const size = names.length

  return (previous: Values<N, Level>, inputs: Values<N, Bit>, charge: Values<N, Bit>): Solution<N> => {
    const fixed = Uint8Array.from(names, net => encode(inputs[net]))
    const initialDrives = new Uint8Array(size * 2)
    for (let i = 0; i < size; i++) {
      const bit = fixed[i]
      if (bit < 2) initialDrives[2 * i + bit] = strength.terminal
      else {
        const stored = charge[names[i]]
        if (stored !== undefined) initialDrives[2 * i + stored] = strength.charge
      }
    }

    const guaranteed = new Uint8Array(size * 2)
    const possible = new Uint8Array(size * 2)
    // Inputs and rails can source drives, but never relay another drive.
    function spread(drives: Uint8Array, from: number, to: number, capacity: number) {
      if (fixed[to] < 2) return false
      const lo = Math.min(drives[2 * from], capacity)
      const hi = Math.min(drives[2 * from + 1], capacity)
      if (lo <= drives[2 * to] && hi <= drives[2 * to + 1]) return false
      drives[2 * to] = Math.max(drives[2 * to], lo)
      drives[2 * to + 1] = Math.max(drives[2 * to + 1], hi)
      return true
    }

    const states = new Uint8Array(devices.length)
    function propagate(drives: Uint8Array, includeUnknown: boolean) {
      drives.set(initialDrives)
      let changed: boolean
      do {
        changed = false
        for (let i = 0; i < states.length; i++) {
          if (states[i] === 0 || (states[i] === 2 && !includeUnknown)) continue
          if (spread(drives, a[i], b[i], limit[i])) changed = true
          if (spread(drives, b[i], a[i], limit[i])) changed = true
        }
      } while (changed)
    }

    const sources: Signal['source'][] = new Array(size)
    let levels = Uint8Array.from(names, (net, i) => fixed[i] < 2 ? fixed[i] : encode(previous[net]))
    const history = [levels]
    const key = (values: Uint8Array) => String.fromCharCode(...values)
    let currentKey = key(levels)
    const visited = new Map([[currentKey, 0]])

    function result(values: Uint8Array, cycle: readonly Uint8Array[] = []): Solution<N> {
      const unstable: N[] = []
      const signals = Object.fromEntries(names.map((net, i): [N, Signal] => {
        if (cycle.some(earlier => earlier[i] !== values[i])) {
          values[i] = uncertain
          sources[i] = 'uncertain'
          unstable.push(net)
        }
        return [net, { level: display[values[i]], source: sources[i] }]
      })) as Record<N, Signal>
      const mos = Object.fromEntries(devices.map(({ id }, i): [string, MosState] => {
        const level = values[gate[i]]
        return [id, level >= 2 ? 'unknown' : level === active[i] ? 'on' : 'off']
      }))
      return { signals, mos, unstable }
    }

    for (let round = 0; round < maxRounds; round++) {
      let hasUnknown = false
      for (let i = 0; i < states.length; i++) {
        const level = levels[gate[i]]
        states[i] = level >= 2 ? 2 : Number(level === active[i])
        if (states[i] === 2) hasUnknown = true
      }
      propagate(guaranteed, false)
      if (hasUnknown) propagate(possible, true)
      const potential = hasUnknown ? possible : guaranteed
      const next = new Uint8Array(size)

      for (let i = 0; i < size; i++) {
        const low = guaranteed[2 * i], high = guaranteed[2 * i + 1]
        const value = Number(high > low)
        const winning = guaranteed[2 * i + value]
        if (fixed[i] < 2) {
          next[i] = fixed[i]
          sources[i] = 'external'
        } else if (winning === 0 && potential[2 * i] === 0 && potential[2 * i + 1] === 0) {
          next[i] = floating
          sources[i] = 'floating'
        } else if (low === high || potential[2 * i + 1 - value] >= winning) {
          next[i] = uncertain
          sources[i] = 'uncertain'
        } else {
          next[i] = value
          sources[i] = winning === strength.charge ? 'charge' : 'driven'
        }
      }

      const signature = key(next)
      if (signature === currentKey) return result(next)
      const repeat = visited.get(signature)
      if (repeat !== undefined) return result(next, history.slice(repeat))
      visited.set(signature, history.length)
      history.push(next)
      levels = next
      currentKey = signature
    }
    return result(levels.slice(), history.slice(-8))
  }
}
