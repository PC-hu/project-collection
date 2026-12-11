import { cellRoles, inverter, sramCell, sramColumn, strength, transferGate, type Bit, type Mos } from './netlist'

export type NetId = string
export type MemoryDevice = Mos<NetId>
type Role = typeof cellRoles[number]
type Cell = { q: NetId; qb: NetId; mos: Readonly<Record<Role, string>> }
type Column = { bl: NetId; blb: NetId; dout: NetId }

export interface MemoryCircuit {
  readonly nets: readonly NetId[]
  readonly mos: readonly MemoryDevice[]
  readonly pins: {
    vdd: NetId; gnd: NetId; preN: NetId; we: NetId
    ramWordEnable: NetId; ramReadEnable: NetId; romReadEnable: NetId
    address: readonly NetId[]; data: readonly NetId[]
  }
  readonly ram: {
    word: readonly NetId[]; columns: readonly Column[]
    cells: readonly (readonly Cell[])[]
  }
  readonly rom: {
    word: readonly NetId[]; columns: readonly NetId[]
    taps: readonly (readonly string[])[]
  }
}

export const bitOf = (byte: number, bit: number): Bit => ((byte >>> bit) & 1) as Bit
const range = (size: number) => Array.from({ length: size }, (_, i) => i)

export function buildMemory(image: Uint8Array): MemoryCircuit {
  if (image.length !== 64) throw new RangeError('ROM image must contain exactly 64 bytes')

  const nets: NetId[] = []
  const mos: MemoryDevice[] = []
  function net(name: NetId) {
    nets.push(name)
    return name
  }

  const bits = range(8)
  const pins = {
    vdd: net('VDD'), gnd: net('GND'), preN: net('PRE_N'), we: net('WE'),
    ramWordEnable: net('RAM_WORD_EN'), ramReadEnable: net('RAM_READ_EN'), romReadEnable: net('ROM_READ_EN'),
    address: bits.map(bit => net('A' + bit)), data: bits.map(bit => net('D' + bit)),
  }

  function complement(input: NetId) {
    const output = net(input + '_N')
    mos.push(...inverter('INV_' + input, input, output))
    return output
  }

  // Parallel PMOS and series NMOS form NAND, followed by an inverter for AND.
  function and(output: NetId, inputs: readonly NetId[]) {
    const inverted = net(output + '_N')
    let upper = inverted
    for (const [index, gate] of inputs.entries()) {
      const lower = index + 1 === inputs.length ? pins.gnd : net(`${output}_STACK${index}`)
      mos.push(
        { id: `${output}_P${index}`, type: 'PMOS', gate, a: pins.vdd, b: inverted, strength: strength.peripheral },
        { id: `${output}_N${index}`, type: 'NMOS', gate, a: upper, b: lower, strength: strength.peripheral },
      )
      upper = lower
    }
    mos.push(...inverter('INV_' + output, inverted, output))
  }

  const addressBar = pins.address.map(complement)

  // Each decoded prefix feeds only its two branches. A leaf can rise only
  // when the enable, chip select and every address literal match.
  function decode(prefix: string, select: NetId, word: readonly NetId[], bit: number, offset = 0) {
    for (const value of [0, 1]) {
      const index = offset + (value << bit)
      const output = bit === 0 ? word[index] : net(`${prefix}_DEC${bit}_${index}`)
      and(output, [select, (value ? pins.address : addressBar)[bit]])
      if (bit > 0) decode(prefix, output, word, bit - 1, index)
    }
  }

  const ramSelect = net('RAM_SELECT')
  and(ramSelect, [pins.ramWordEnable, pins.address[7], ...addressBar.slice(4, 7)])
  const romSelect = net('ROM_SELECT')
  and(romSelect, [pins.romReadEnable, addressBar[7], addressBar[6]])
  const ramWord = range(16).map(row => net('WL' + row))
  const romWord = range(64).map(row => net('ROM_WL' + row))
  decode('RAM', ramSelect, ramWord, 3)
  decode('ROM', romSelect, romWord, 5)

  const writeBar = complement(pins.we)
  const ramReadBar = complement(pins.ramReadEnable)
  const romReadBar = complement(pins.romReadEnable)
  const ramColumns = bits.map(bit => {
    const column = { bl: net('BL' + bit), blb: net('BLB' + bit), dout: net('DOUT' + bit) }
    const data = pins.data[bit]
    mos.push(...sramColumn(`C${bit}_`, {
      ...column, data, dataBar: net(data + '_N'), blBar: net(column.bl + '_N'), norPullup: net('NOR_P' + bit),
      preN: pins.preN, we: pins.we, weBar: writeBar,
    }))
    mos.push(...transferGate(`RAM_OUT${bit}`, column.dout, data, pins.ramReadEnable, ramReadBar))
    return column
  })

  const cells = ramWord.map((word, row) => ramColumns.map(({ bl, blb }, bit) => {
    const prefix = `R${row}C${bit}_`
    const q = net(prefix + 'Q'), qb = net(prefix + 'QB')
    mos.push(...sramCell(prefix, { word, q, qb, bl, blb }))
    const ids = Object.fromEntries(cellRoles.map(role => [role, prefix + role])) as Record<Role, string>
    return { q, qb, mos: ids }
  }))

  const romColumns = bits.map(bit => {
    const column = net('ROM_BL' + bit)
    mos.push(...transferGate(`ROM_OUT${bit}`, column, pins.data[bit], pins.romReadEnable, romReadBar))
    return column
  })
  const taps = romWord.map((gate, row) => romColumns.map((column, bit) => {
    const id = `ROM_R${row}C${bit}`
    const rail = bitOf(image[row], bit) ? pins.vdd : pins.gnd
    mos.push({ id, gate, type: 'NMOS', a: rail, b: column, strength: strength.peripheral })
    return id
  }))

  return { nets, mos, pins, ram: { word: ramWord, columns: ramColumns, cells }, rom: { word: romWord, columns: romColumns, taps } }
}
