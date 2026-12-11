export const nets = [
  'VDD', 'GND', 'D', 'D_B', 'PRE_N', 'WE', 'WE_B', 'BL', 'BLB',
  'BL_N', 'NOR_P', 'DOUT', 'WL0', 'Q0', 'QB0', 'WL1', 'Q1', 'QB1',
] as const

export type Net = typeof nets[number]
export type Bit = 0 | 1
export type Level = Bit | 'X' | 'Z'
export type Row = 0 | 1
export type ByNet<T> = Record<Net, T>

export const cellNets = [
  { word: 'WL0', q: 'Q0', qb: 'QB0' },
  { word: 'WL1', q: 'Q1', qb: 'QB1' },
] as const

export const strength = {
  charge: 1,
  cellPullup: 2,
  access: 3,
  cellPulldown: 4,
  peripheral: 5,
  terminal: 6,
} as const

export type Mos = {
  id: string
  type: 'PMOS' | 'NMOS'
  gate: Net
  a: Net
  b: Net
  strength: typeof strength[keyof typeof strength]
}

function inverter(id: string, gate: Net, out: Net): Mos[] {
  return [
    { id: `${id}_P`, type: 'PMOS', gate, a: 'VDD', b: out, strength: strength.peripheral },
    { id: `${id}_N`, type: 'NMOS', gate, a: out, b: 'GND', strength: strength.peripheral },
  ]
}

function transferGate(bitline: 'BL' | 'BLB', data: 'D' | 'D_B'): Mos[] {
  return [
    { id: `TG_${bitline}_N`, type: 'NMOS', gate: 'WE', a: data, b: bitline, strength: strength.peripheral },
    { id: `TG_${bitline}_P`, type: 'PMOS', gate: 'WE_B', a: data, b: bitline, strength: strength.peripheral },
  ]
}

function cell(row: Row): Mos[] {
  const { word, q, qb } = cellNets[row]
  const prefix = `R${row}_`
  return [
    { id: `${prefix}P_Q`, type: 'PMOS', gate: qb, a: 'VDD', b: q, strength: strength.cellPullup },
    { id: `${prefix}N_Q`, type: 'NMOS', gate: qb, a: q, b: 'GND', strength: strength.cellPulldown },
    { id: `${prefix}P_QB`, type: 'PMOS', gate: q, a: 'VDD', b: qb, strength: strength.cellPullup },
    { id: `${prefix}N_QB`, type: 'NMOS', gate: q, a: qb, b: 'GND', strength: strength.cellPulldown },
    { id: `${prefix}A_Q`, type: 'NMOS', gate: word, a: 'BL', b: q, strength: strength.access },
    { id: `${prefix}A_QB`, type: 'NMOS', gate: word, a: qb, b: 'BLB', strength: strength.access },
  ]
}

export const netlist: readonly Mos[] = [
  { id: 'PRE_BL', type: 'PMOS', gate: 'PRE_N', a: 'VDD', b: 'BL', strength: strength.peripheral },
  { id: 'PRE_BLB', type: 'PMOS', gate: 'PRE_N', a: 'VDD', b: 'BLB', strength: strength.peripheral },
  ...inverter('INV_WE', 'WE', 'WE_B'),
  ...inverter('INV_D', 'D', 'D_B'),
  ...transferGate('BL', 'D'),
  ...transferGate('BLB', 'D_B'),
  ...inverter('INV_BL', 'BL', 'BL_N'),
  { id: 'NOR_PA', type: 'PMOS', gate: 'BL_N', a: 'VDD', b: 'NOR_P', strength: strength.peripheral },
  { id: 'NOR_PB', type: 'PMOS', gate: 'BLB', a: 'NOR_P', b: 'DOUT', strength: strength.peripheral },
  { id: 'NOR_NA', type: 'NMOS', gate: 'BL_N', a: 'DOUT', b: 'GND', strength: strength.peripheral },
  { id: 'NOR_NB', type: 'NMOS', gate: 'BLB', a: 'DOUT', b: 'GND', strength: strength.peripheral },
  ...cell(0),
  ...cell(1),
]

export function byNet<T>(value: (net: Net) => T): ByNet<T> {
  return Object.fromEntries(nets.map(net => [net, value(net)])) as ByNet<T>
}

export function isBit(level: Level): level is Bit {
  return level === 0 || level === 1
}
