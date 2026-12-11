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

export type Mos<N extends string = Net> = {
  id: string
  type: 'PMOS' | 'NMOS'
  gate: N
  a: N
  b: N
  strength: typeof strength[keyof typeof strength]
}

export function inverter<N extends string>(id: string, gate: N, out: N): Mos<N | 'VDD' | 'GND'>[] {
  return [
    { id: `${id}_P`, type: 'PMOS', gate, a: 'VDD', b: out, strength: strength.peripheral },
    { id: `${id}_N`, type: 'NMOS', gate, a: out, b: 'GND', strength: strength.peripheral },
  ]
}

export function transferGate<N extends string>(id: string, data: N, out: N, enable: N, enableBar: N): Mos<N>[] {
  return [
    { id: `${id}_N`, type: 'NMOS', gate: enable, a: data, b: out, strength: strength.peripheral },
    { id: `${id}_P`, type: 'PMOS', gate: enableBar, a: data, b: out, strength: strength.peripheral },
  ]
}

export const cellRoles = ['P_Q', 'N_Q', 'P_QB', 'N_QB', 'A_Q', 'A_QB'] as const

export function sramCell<N extends string>(prefix: string, { word, q, qb, bl, blb }: {
  word: N; q: N; qb: N; bl: N; blb: N
}): Mos<N | 'VDD' | 'GND'>[] {
  return [
    { id: `${prefix}P_Q`, type: 'PMOS', gate: qb, a: 'VDD', b: q, strength: strength.cellPullup },
    { id: `${prefix}N_Q`, type: 'NMOS', gate: qb, a: q, b: 'GND', strength: strength.cellPulldown },
    { id: `${prefix}P_QB`, type: 'PMOS', gate: q, a: 'VDD', b: qb, strength: strength.cellPullup },
    { id: `${prefix}N_QB`, type: 'NMOS', gate: q, a: qb, b: 'GND', strength: strength.cellPulldown },
    { id: `${prefix}A_Q`, type: 'NMOS', gate: word, a: bl, b: q, strength: strength.access },
    { id: `${prefix}A_QB`, type: 'NMOS', gate: word, a: qb, b: blb, strength: strength.access },
  ]
}

export function sramColumn<N extends string>(prefix: string, { data, dataBar, bl, blb, dout, blBar, norPullup, preN, we, weBar }: {
  data: N; dataBar: N; bl: N; blb: N; dout: N; blBar: N; norPullup: N; preN: N; we: N; weBar: N
}): Mos<N | 'VDD' | 'GND'>[] {
  return [
    { id: `${prefix}PRE_BL`, type: 'PMOS', gate: preN, a: 'VDD', b: bl, strength: strength.peripheral },
    { id: `${prefix}PRE_BLB`, type: 'PMOS', gate: preN, a: 'VDD', b: blb, strength: strength.peripheral },
    ...inverter(`${prefix}INV_D`, data, dataBar),
    ...transferGate(`${prefix}TG_BL`, data, bl, we, weBar),
    ...transferGate(`${prefix}TG_BLB`, dataBar, blb, we, weBar),
    ...inverter(`${prefix}INV_BL`, bl, blBar),
    { id: `${prefix}NOR_PA`, type: 'PMOS', gate: blBar, a: 'VDD', b: norPullup, strength: strength.peripheral },
    { id: `${prefix}NOR_PB`, type: 'PMOS', gate: blb, a: norPullup, b: dout, strength: strength.peripheral },
    { id: `${prefix}NOR_NA`, type: 'NMOS', gate: blBar, a: dout, b: 'GND', strength: strength.peripheral },
    { id: `${prefix}NOR_NB`, type: 'NMOS', gate: blb, a: dout, b: 'GND', strength: strength.peripheral },
  ]
}

export const netlist: readonly Mos[] = [
  ...inverter('INV_WE', 'WE', 'WE_B'),
  ...sramColumn('', {
    data: 'D', dataBar: 'D_B', bl: 'BL', blb: 'BLB', dout: 'DOUT', blBar: 'BL_N', norPullup: 'NOR_P',
    preN: 'PRE_N', we: 'WE', weBar: 'WE_B',
  }),
  ...cellNets.flatMap((cell, row) => sramCell(`R${row}_`, { ...cell, bl: 'BL', blb: 'BLB' })),
]

export function byNet<T>(value: (net: Net) => T): ByNet<T> {
  return Object.fromEntries(nets.map(net => [net, value(net)])) as ByNet<T>
}

export function isBit(level: Level): level is Bit {
  return level === 0 || level === 1
}
