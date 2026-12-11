import { cellNets, netlist, type Mos, type Net, type cellRoles } from './netlist'

export type Point = readonly [x: number, y: number]
type Facing = 'left' | 'right' | 'up' | 'down'
type Pin = 'a' | 'b' | 'gate'
type Label = { at: Point; text: string; anchor?: 'start' | 'middle' | 'end' }

export type Device<N extends string = Net> = { mos: Mos<N>; at: Point; facing: Facing; label: Label }
type Trace<N extends string> = { net: N; path: readonly Point[]; overview: boolean }
type Terminal<N extends string> = { net: N; at: Point; overview: boolean }

export const board = { width: 1064, height: 644 }
export const modules = [
  { x: 12, y: 12, width: 426, height: 620, title: '共享读写外围' },
  { x: 454, y: 12, width: 598, height: 620, title: '两行 6T SRAM' },
]

export const blocks = [
  { x: 32, y: 97, width: 324, height: 94, title: '位线预充' },
  { x: 32, y: 205, width: 324, height: 175, title: '差分写入' },
  { x: 32, y: 394, width: 324, height: 221, title: '数字读出', formula: 'DOUT = BL ∧ ¬BLB' },
]

export const cellFrames = [
  { row: 0, x: 500, y: 100, width: 505, height: 248 },
  { row: 1, x: 500, y: 365, width: 505, height: 248 },
] as const

const ports: Record<Facing, Record<Pin, Point>> = {
  left: { a: [0, -20], b: [0, 20], gate: [-24, 0] },
  right: { a: [0, -20], b: [0, 20], gate: [24, 0] },
  up: { a: [-20, 0], b: [20, 0], gate: [0, -24] },
  down: { a: [-20, 0], b: [20, 0], gate: [0, 24] },
}

export function terminal(device: Device<string>, pin: Pin): Point {
  const [dx, dy] = ports[device.facing][pin]
  return [device.at[0] + dx, device.at[1] + dy]
}

export type CircuitGeometry<N extends string> = {
  traces: readonly Trace<N>[]
  junctions: readonly Terminal<N>[]
  tags: readonly Terminal<N>[]
  devices: readonly Device<N>[]
}

export function circuitLayout<N extends string>(parts: ReadonlyMap<string, Mos<N>>) {
  const traces: Trace<N>[] = []
  const junctions: Terminal<N>[] = []
  const tags: Terminal<N>[] = []
  const devices: Device<N>[] = []

  return {
    traces, junctions, tags, devices,
    trace(net: N, ...path: Point[]) { traces.push({ net, path, overview: false }) },
    bus(net: N, ...path: Point[]) { traces.push({ net, path, overview: true }) },
    junction(net: N, x: number, y: number, overview = false) { junctions.push({ net, at: [x, y], overview }) },
    tag(net: N, x: number, y: number, overview = false) { tags.push({ net, at: [x, y], overview }) },
    place(id: string, at: Point, facing: Facing, label: Label): Device<N> {
      const mos = parts.get(id)
      if (!mos) throw new Error(`No MOS for diagram placement ${id}`)
      const device = { mos, at, facing, label }
      devices.push(device)
      return device
    },
    lead(device: Device<N>, pin: Pin, ...route: Point[]) {
      traces.push({ net: device.mos[pin], path: [terminal(device, pin), ...route], overview: false })
    },
  }
}

export const teachingLayout = circuitLayout(new Map(netlist.map(mos => [mos.id, mos])))
export const { traces, junctions, tags, devices } = teachingLayout
const { trace, bus, junction, tag, place, lead } = teachingLayout

const bl = 374
const blb = 414
const arrayBl = 480
const arrayBlb = 1028
const lastCellY = cellFrames[1].y + 151
const readBlY = 434

// Continuous conductors from the peripheral through the two rows.
bus('BL', [bl, 172], [bl, readBlY])
bus('BL', [bl, 228], [arrayBl, 228], [arrayBl, lastCellY])
bus('BLB', [blb, 564], [blb, 81], [arrayBlb, 81], [arrayBlb, lastCellY])
junction('BL', bl, 228, true)
tag('BL', 448, 228, true)
tag('BLB', 459, 81, true)

const preBl = place('PRE_BL', [270, 145], 'left', { at: [260, 167], text: 'P_BL', anchor: 'end' })
const preBlb = place('PRE_BLB', [326, 145], 'left', { at: [334, 148], text: 'P_BLB' })
lead(preBl, 'a', [270, 114], [326, 114], terminal(preBlb, 'a'))
tag('VDD', 298, 114)
lead(preBl, 'gate', [229, 145], [229, 122], [292, 122], [292, 145], terminal(preBlb, 'gate'))
tag('PRE_N', 205, 145)
lead(preBl, 'b', [270, 172], [bl, 172])
lead(preBlb, 'b', [326, 181], [blb, 181])
junction('BLB', blb, 181)

function inverter(prefix: string, x: number, upper: number, lower: number, gateX: number) {
  const p = place(`${prefix}_P`, [x, upper], 'left', { at: [x + 9, upper + 3], text: 'P' })
  const n = place(`${prefix}_N`, [x, lower], 'left', { at: [x + 9, lower + 3], text: 'N' })
  const supply: Point = [x, upper - 28]
  const ground: Point = [x, lower + 28]
  lead(p, 'a', supply)
  lead(n, 'b', ground)
  lead(p, 'b', terminal(n, 'a'))
  const pGate: Point = [gateX, upper]
  const nGate: Point = [gateX, lower]
  lead(p, 'gate', pGate, nGate, terminal(n, 'gate'))
  return { gate: p.mos.gate, out: p.mos.b, center: (upper + lower) / 2, supply, ground }
}

const writeEnable = inverter('INV_WE', 114, 267, 329, 72)
const writeData = inverter('INV_D', 194, 267, 329, 150)
trace('VDD', writeEnable.supply, writeData.supply)
trace('GND', writeEnable.ground, writeData.ground)
tag('VDD', 154, writeEnable.supply[1])
tag('GND', 154, writeEnable.ground[1])
tag(writeEnable.gate, 72, 297)
tag(writeEnable.out, 114, writeEnable.center)
tag(writeData.gate, 150, 274)

function writeGate(bitline: 'BL' | 'BLB', y: number, trunk: number) {
  const n = place(`TG_${bitline}_N`, [300, y], 'up', { at: [331, y + 3], text: 'N' })
  const p = place(`TG_${bitline}_P`, [300, y + 28], 'down', { at: [331, y + 31], text: 'P' })
  lead(n, 'a', [254, y], [254, y + 28], terminal(p, 'a'))
  lead(n, 'b', [347, y], [347, y + 28], terminal(p, 'b'))
  const enable: Point = [bitline === 'BL' ? 300 : 332, y - 27]
  const enableBar: Point = [bitline === 'BL' ? 266 : 300, y + 54]
  lead(n, 'gate', [300, enable[1]], enable)
  lead(p, 'gate', [300, enableBar[1]], enableBar)
  trace(bitline, [347, y + 14], [trunk, y + 14])
  junction(n.mos.a, 254, y + 14)
  junction(bitline, 347, y + 14)
  junction(bitline, trunk, y + 14)
  tag(n.mos.gate, ...enable)
  tag(p.mos.gate, ...enableBar)
  return { net: n.mos.a, at: [254, y + 14] as const }
}

const writeBl = writeGate('BL', 242, bl)
const writeBlb = writeGate('BLB', 325, blb)
trace(writeBl.net, writeBl.at, [232, writeBl.at[1]])
tag(writeBl.net, 232, writeBl.at[1])
trace(writeBlb.net, [194, writeData.center], [219, writeData.center], [219, writeBlb.at[1]], writeBlb.at)
junction(writeBlb.net, 194, writeData.center)
tag(writeBlb.net, 220, writeBlb.at[1])

const sense = inverter('INV_BL', 104, 475, 547, 65)
trace(sense.gate, [bl, readBlY], [65, readBlY], [65, 475])
junction('BL', 65, 475)
trace('VDD', sense.supply, [139, sense.supply[1]])
tag('VDD', 139, sense.supply[1])
tag('GND', ...sense.ground)
const norPa = place('NOR_PA', [251, 474], 'left', { at: [263, 474], text: 'P_A' })
const norPb = place('NOR_PB', [251, 519], 'right', { at: [239, 522], text: 'P_B', anchor: 'end' })
const norNa = place('NOR_NA', [251, 580], 'left', { at: [262, 584], text: 'N_A' })
const norNb = place('NOR_NB', [321, 580], 'right', { at: [310, 586], text: 'N_B', anchor: 'end' })
lead(norPa, 'a', [251, 446])
tag('VDD', 251, 446)
lead(norPa, 'b', terminal(norPb, 'a'))
lead(norPb, 'b', terminal(norNa, 'a'))
lead(norNb, 'a', [321, 550], [251, 550])
lead(norNa, 'b', [251, 609], [321, 609], terminal(norNb, 'b'))
tag('GND', 286, 609)
lead(norPa, 'gate', [176, 474], [176, 580], terminal(norNa, 'gate'))
trace(sense.out, [104, sense.center], [176, sense.center])
junction(sense.out, 104, sense.center)
junction(sense.out, 176, sense.center)
tag(sense.out, 149, sense.center)
lead(norPb, 'gate', [365, 519], [365, 580], terminal(norNb, 'gate'))
trace('BLB', [blb, 564], [365, 564])
junction('BLB', 365, 564)
junction('DOUT', 251, 550)
junction('DOUT', 321, 550)
trace('DOUT', [321, 550], [348, 550])
tag('DOUT', 340, 550)

export function drawCell<N extends string>(
  layout: ReturnType<typeof circuitLayout<N>>, id: (role: typeof cellRoles[number]) => string, x: number, y: number,
  { word, q, qb, bl, blb, vdd, gnd }: { word: N; q: N; qb: N; bl: N; blb: N; vdd: N; gnd: N },
  labelLift = 0,
) {
  const { trace, bus, junction, tag, place, lead } = layout
  const left = x + 135
  const right = x + 373
  const leftAccess = x + 53
  const rightAccess = x + 454
  const arrayBl = x - 20
  const arrayBlb = x + 528
  const pY = y + 108
  const nY = y + 204
  const qY = y + 151
  const wordY = y + 53
  const vddY = y + 74
  const gndY = y + 234

  const pq = place(id('P_Q'), [left, pY], 'right', { at: [left - 12, pY + 4], text: 'P_Q', anchor: 'end' })
  const nq = place(id('N_Q'), [left, nY], 'right', { at: [left - 12, nY + 4], text: 'N_Q', anchor: 'end' })
  const pqb = place(id('P_QB'), [right, pY], 'left', { at: [right + 12, pY + 4], text: 'P_QB' })
  const nqb = place(id('N_QB'), [right, nY], 'left', { at: [right + 12, nY + 4], text: 'N_QB' })
  const aq = place(id('A_Q'), [leftAccess, qY], 'up', { at: [leftAccess, qY + 29], text: 'A_Q', anchor: 'middle' })
  const aqb = place(id('A_QB'), [rightAccess, qY], 'up', { at: [rightAccess, qY + 29], text: 'A_QB', anchor: 'middle' })

  lead(pq, 'a', [left, vddY], [right, vddY], terminal(pqb, 'a'))
  lead(nq, 'b', [left, gndY], [right, gndY], terminal(nqb, 'b'))
  tag(vdd, x + 254, vddY)
  tag(gnd, x + 254, gndY)
  lead(pq, 'b', terminal(nq, 'a'))
  lead(pqb, 'b', terminal(nqb, 'a'))

  bus(bl, [arrayBl, qY], terminal(aq, 'a'))
  bus(blb, [arrayBlb, qY], terminal(aqb, 'b'))
  junction(bl, arrayBl, qY, true)
  junction(blb, arrayBlb, qY, true)
  lead(aq, 'b', [left, qY])
  lead(aqb, 'a', [right, qY])
  junction(q, left, qY)
  junction(qb, right, qY)
  for (const [storage, labelX] of [[q, x + 101], [qb, x + 412]] as const) {
    if (labelLift) {
      trace(storage, [labelX, qY], [labelX, qY - labelLift])
      junction(storage, labelX, qY)
    }
    tag(storage, labelX, qY - labelLift)
  }

  bus(word, [x + 11, wordY], [rightAccess, wordY], terminal(aqb, 'gate'))
  bus(word, [leftAccess, wordY], terminal(aq, 'gate'))
  junction(word, leftAccess, wordY, true)
  tag(word, x + 26, wordY, true)

  const feedbackLeft = x + 203
  const feedbackRight = x + 304
  const qTurn = qY + 20
  const qbTurn = qY - 16
  lead(pq, 'gate', [feedbackLeft, pY], [feedbackLeft, nY], terminal(nq, 'gate'))
  trace(qb, [right, qbTurn], [feedbackLeft, qbTurn])
  junction(qb, right, qbTurn)
  junction(qb, feedbackLeft, qbTurn)
  lead(pqb, 'gate', [feedbackRight, pY], [feedbackRight, nY], terminal(nqb, 'gate'))
  trace(q, [left, qTurn], [feedbackRight, qTurn])
  junction(q, left, qTurn)
  junction(q, feedbackRight, qTurn)
}

for (const { row, x, y } of cellFrames) {
  drawCell(teachingLayout, role => `R${row}_${role}`, x, y, {
    ...cellNets[row], bl: 'BL', blb: 'BLB', vdd: 'VDD', gnd: 'GND',
  })
}
