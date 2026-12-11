import { addPart, part, port, type CircuitPart, type Part } from './circuit-parts'
import { cellRoles, inverter, sramCell, sramColumn, strength, transferGate, type Bit, type Mos } from './netlist'

export type NetId = string
export type MemoryDevice = Mos<NetId>
type Role = typeof cellRoles[number]
type Cell = { q: NetId; qb: NetId; mos: Readonly<Record<Role, string>> }
type Column = { bl: NetId; blb: NetId; dout: NetId }

export interface MemoryCircuit {
  readonly nets: readonly NetId[]
  readonly mos: readonly MemoryDevice[]
  readonly hierarchy: readonly CircuitPart[]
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

  const bus = part('memory-decode', '存储地址译码', 'module', [port('地址', ...pins.address)])
  const ram = part('ram', '6T SRAM', 'module', [
    port('地址', ...pins.address), port('数据', ...pins.data), port('预充 / 写', pins.preN, pins.we),
  ])
  const rom = part('rom', '固定连线 ROM', 'module', [port('地址', ...pins.address), port('数据', ...pins.data)])
  const ramDecoder = addPart(ram, 'ram.decode', '行译码', 'group')
  const romDecoder = addPart(rom, 'rom.decode', '字线译码', 'group')

  function emit(owner: Part, devices: readonly MemoryDevice[]) {
    owner.devices.push(...devices)
    mos.push(...devices)
  }

  function complement(input: NetId) {
    const output = net(input + '_N')
    const inv = addPart(bus, output, 'NOT', 'gate', [port('输入', input), port('输出', output)])
    emit(inv, inverter('INV_' + input, input, output))
    return output
  }

  // Parallel PMOS and series NMOS form NAND, followed by an inverter for AND.
  function and(owner: Part, output: NetId, inputs: readonly NetId[]) {
    const node = addPart(owner, output, 'AND', 'gate', [port('输入', ...inputs), port('输出', output)])
    const inverted = net(output + '_N')
    let upper = inverted
    for (const [index, gate] of inputs.entries()) {
      const lower = index + 1 === inputs.length ? pins.gnd : net(`${output}_STACK${index}`)
      emit(node, [
        { id: `${output}_P${index}`, type: 'PMOS', gate, a: pins.vdd, b: inverted, strength: strength.peripheral },
        { id: `${output}_N${index}`, type: 'NMOS', gate, a: upper, b: lower, strength: strength.peripheral },
      ])
      upper = lower
    }
    emit(node, inverter('INV_' + output, inverted, output))
  }

  const addressBar = pins.address.map(complement)

  // Each decoded prefix feeds only its two branches. A leaf can rise only
  // when the enable, chip select and every address literal match.
  function decode(owner: Part, prefix: string, select: NetId, word: readonly NetId[], bit: number, offset = 0) {
    for (const value of [0, 1]) {
      const index = offset + (value << bit)
      const output = bit === 0 ? word[index] : net(`${prefix}_DEC${bit}_${index}`)
      and(owner, output, [select, (value ? pins.address : addressBar)[bit]])
      if (bit > 0) decode(owner, prefix, output, word, bit - 1, index)
    }
  }

  const ramSelect = net('RAM_SELECT')
  and(ramDecoder, ramSelect, [pins.ramWordEnable, pins.address[7], ...addressBar.slice(4, 7)])
  const romSelect = net('ROM_SELECT')
  and(romDecoder, romSelect, [pins.romReadEnable, addressBar[7], addressBar[6]])
  const ramWord = range(16).map(row => net('WL' + row))
  const romWord = range(64).map(row => net('ROM_WL' + row))
  decode(ramDecoder, 'RAM', ramSelect, ramWord, 3)
  decode(romDecoder, 'ROM', romSelect, romWord, 5)

  const writeBar = complement(pins.we)
  const ramReadBar = complement(pins.ramReadEnable)
  const romReadBar = complement(pins.romReadEnable)
  const ramIo = addPart(ram, 'ram.io', '位线读写外围', 'group')
  const ramArray = addPart(ram, 'ram.array', '16 × 8 存储单元', 'group', [port('字线', ...ramWord)])
  const romIo = addPart(rom, 'rom.io', '输出门', 'group')
  const romArray = addPart(rom, 'rom.array', '64 × 8 固定接点', 'group', [port('字线', ...romWord)])

  const ramColumns = bits.map(bit => {
    const column = { bl: net('BL' + bit), blb: net('BLB' + bit), dout: net('DOUT' + bit) }
    const data = pins.data[bit]
    const node = addPart(ramIo, `ram.io.${bit}`, `位线 ${bit}`, 'bit', [
      port('数据', data), port('位线', column.bl, column.blb), port('读出', column.dout),
    ])
    emit(node, sramColumn(`C${bit}_`, {
      ...column, data, dataBar: net(data + '_N'), blBar: net(column.bl + '_N'), norPullup: net('NOR_P' + bit),
      preN: pins.preN, we: pins.we, weBar: writeBar,
    }))
    emit(node, transferGate(`RAM_OUT${bit}`, column.dout, data, pins.ramReadEnable, ramReadBar))
    return column
  })

  const cells = ramWord.map((word, row) => {
    const rowPart = addPart(ramArray, `ram.row.${row}`, word, 'row', [port('字线', word)])
    return ramColumns.map(({ bl, blb }, bit) => {
      const prefix = `R${row}C${bit}_`
      const q = net(prefix + 'Q'), qb = net(prefix + 'QB')
      const cell = addPart(rowPart, `ram.cell.${row}.${bit}`, `bit ${bit} · 6T`, 'bit', [
        port('字线', word), port('位线', bl, blb), port('存储', q, qb),
      ])
      emit(cell, sramCell(prefix, { word, q, qb, bl, blb }))
      const ids = Object.fromEntries(cellRoles.map(role => [role, prefix + role])) as Record<Role, string>
      return { q, qb, mos: ids }
    })
  })

  const romColumns = bits.map(bit => {
    const column = net('ROM_BL' + bit)
    const node = addPart(romIo, `rom.out.${bit}`, `D${bit} 输出`, 'gate', [
      port('列线', column), port('数据', pins.data[bit]), port('使能', pins.romReadEnable),
    ])
    emit(node, transferGate(`ROM_OUT${bit}`, column, pins.data[bit], pins.romReadEnable, romReadBar))
    return column
  })
  const taps = romWord.map((gate, row) => {
    const word = addPart(romArray, `rom.row.${row}`, `0x${row.toString(16).toUpperCase().padStart(2, '0')}`, 'row', [port('字线', gate)])
    return romColumns.map((column, bit) => {
      const id = `ROM_R${row}C${bit}`
      const rail = bitOf(image[row], bit) ? pins.vdd : pins.gnd
      const tap = addPart(word, `rom.tap.${row}.${bit}`, `bit ${bit}`, 'bit', [port('列线', column), port('字线', gate)])
      emit(tap, [{ id, gate, type: 'NMOS', a: rail, b: column, strength: strength.peripheral }])
      return id
    })
  })

  return {
    nets, mos, pins, hierarchy: [bus, ram, rom],
    ram: { word: ramWord, columns: ramColumns, cells }, rom: { word: romWord, columns: romColumns, taps },
  }
}
