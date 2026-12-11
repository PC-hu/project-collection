import { circuitLayout, drawCell, terminal } from './layout'
import { decodeAddress, type MemoryCircuit, type MemoryDevice, type MemorySnapshot } from './memory'
import { add, buildCircuitParts } from './schematic'

export const memoryBoard = { width: 920, height: 470 }
export const hexByte = (value: number) => value.toString(16).toUpperCase().padStart(2, '0')

type ViewState = {
  address: number | null
  bit: number
  details: boolean
  probe: string | null
  device: MemoryDevice | null
}

function frame(world: SVGGElement, x: number, y: number, width: number, height: number, title: string) {
  add(world, 'rect', { x, y, width, height, rx: 12, class: 'module-frame' })
  add(world, 'text', { x: x + 19, y: y + 31, class: 'module-title' }, title)
}

function note(world: SVGGElement, x: number, y: number, text: string) {
  add(world, 'text', { x, y, class: 'matrix-note' }, text)
}

function overview(world: SVGGElement, circuit: MemoryCircuit, chooseAddress: (address: number) => void) {
  frame(world, 12, 12, 440, 446, 'SRAM · 16 字节')
  frame(world, 468, 12, 440, 446, 'ROM · 64 字节')
  note(world, 31, 72, '80–8F · 单元 Q 电平')
  note(world, 487, 72, '00–3F · 固定连线字节')
  note(world, 35, 102, '地址 / 字线')
  for (let index = 0; index < 8; index++) note(world, 151 + index * 35, 102, 'b' + (7 - index))

  function entry(address: number, cls: string) {
    return add(world, 'g', {
      class: cls, role: 'button', tabindex: 0, 'data-address': hexByte(address),
    })
  }

  const ram = circuit.ram.cells.map((cells, row) => {
    const address = 0x80 + row
    const y = 113 + row * 20.7
    const group = entry(address, 'matrix-entry matrix-row')
    add(group, 'rect', { x: 29, y, width: 404, height: 19, rx: 3, class: 'matrix-hit' })
    add(group, 'text', { x: 36, y: y + 13, class: 'matrix-address' }, hexByte(address))
    const word = circuit.ram.word[row]
    const line = add(group, 'text', { x: 70, y: y + 13, class: 'matrix-line', 'data-word': word })
    const bits = [...cells].reverse().map(({ q }, index) => {
      const x = 143 + index * 35
      const node = add(group, 'g', { class: 'matrix-bit', 'data-cell': q })
      add(node, 'rect', { x, y: y + 1, width: 29, height: 17, rx: 3 })
      const value = add(node, 'text', { x: x + 14.5, y: y + 13, 'text-anchor': 'middle' })
      return { q, node, value }
    })
    return { address, group, word, line, bits }
  })

  const rom = circuit.rom.word.map((word, address) => {
    const x = 487 + (address % 8) * 50
    const y = 112 + Math.floor(address / 8) * 38
    const group = entry(address, 'matrix-entry matrix-rom')
    add(group, 'rect', { x, y, width: 43, height: 30, rx: 5, class: 'matrix-hit' })
    add(group, 'text', { x: x + 21.5, y: y + 20, 'text-anchor': 'middle', class: 'matrix-address' }, hexByte(address))
    return { address, group, word }
  })
  note(world, 487, 443, '40–7F、90–FD 未映射 · FE–FF 外设预留')

  function choose(event: Event) {
    if (!(event.target instanceof Element)) return
    const address = event.target.closest<SVGGElement>('[data-address]')?.dataset.address
    if (address !== undefined) chooseAddress(Number.parseInt(address, 16))
  }
  world.addEventListener('click', choose)
  world.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    choose(event)
  })

  return (snapshot: MemorySnapshot, view: ViewState) => {
    const locked = snapshot.busy || snapshot.unstable.length > 0
    for (const item of [...ram, ...rom]) {
      const selected = view.address === item.address
      const level = snapshot.signals[item.word].level
      item.group.dataset.level = String(level)
      item.group.dataset.selected = String(selected)
      item.group.setAttribute('aria-pressed', String(selected))
      item.group.setAttribute('aria-disabled', String(locked))
      item.group.setAttribute('aria-label', `地址 0x${hexByte(item.address)}，${item.word} ${level}`)
    }
    for (const { address, line, word, bits } of ram) {
      line.textContent = `${word} ${snapshot.signals[word].level}`
      for (const [index, { q, node, value }] of bits.entries()) {
        const level = String(snapshot.signals[q].level)
        node.dataset.level = level
        node.dataset.observed = String(address === view.address && 7 - index === view.bit)
        value.textContent = level
      }
    }
  }
}

export function buildMemoryView(
  svg: SVGSVGElement, circuit: MemoryCircuit, chooseAddress: (address: number) => void,
  selectNet: (net: string) => void, selectMos: (mos: MemoryDevice) => void,
) {
  const world = add(svg, 'g', { id: 'mem-world' })
  const array = add(world, 'g')
  const updateArray = overview(array, circuit, chooseAddress)
  const detail = add(world, 'g')
  const parts = new Map(circuit.mos.map(mos => [mos.id, mos]))
  let detailKey = ''
  let detailView: ReturnType<typeof buildCircuitParts<string>> | undefined

  function drawDetail(address: number, bit: number) {
    detail.replaceChildren()
    const target = decodeAddress(address)
    const geometry = circuitLayout(parts)
    const { bus, lead, place, tag, junction } = geometry
    const { vdd, gnd } = circuit.pins
    if (target.kind === 'ram') {
      const row = target.offset
      const cell = circuit.ram.cells[row][bit]
      const word = circuit.ram.word[row]
      const { bl, blb } = circuit.ram.columns[bit]
      const x = 204, y = 95
      frame(detail, 126, 35, 668, 392, `SRAM 0x${hexByte(address)} · 行 ${row} · bit ${bit}`)
      drawCell(geometry, role => cell.mos[role], x, y, { ...cell, word, bl, blb, vdd, gnd }, 22)
      for (const [column, trunk] of [[bl, x - 20], [blb, x + 528]] as const) {
        bus(column, [trunk, 119], [trunk, 358])
        tag(column, trunk, 107, true)
      }
      note(detail, 145, 403, 'BL / BLB 沿列共享，WL 沿行开启两只访问管。')
    } else if (target.kind === 'rom') {
      const row = target.offset
      const word = circuit.rom.word[row]
      frame(detail, 12, 35, 896, 392, `ROM 0x${hexByte(address)} · 固定接点与数据总线`)
      const selectedX = 99 + (7 - bit) * 104
      add(detail, 'rect', { x: selectedX - 49, y: 82, width: 98, height: 317, rx: 7, class: 'rom-bit-focus', 'data-bit': bit })
      bus(word, [51, 137], [827, 137])
      tag(word, 83, 137, true)
      for (const [index, id] of circuit.rom.taps[row].entries()) {
        const x = 99 + (7 - index) * 104
        note(detail, x - 8, 102, 'b' + index)
        const tap = place(id, [x, 203], 'left', { at: [x + 9, 207], text: '接点' })
        lead(tap, 'gate', [x - 24, 137])
        junction(word, x - 24, 137, true)
        lead(tap, 'a', [x, 171])
        tag(tap.mos.a, x, 171)
        tag(tap.mos.b, x, 262, true)
        const n = place(`ROM_OUT${index}_N`, [x - 16, 322], 'left', { at: [x - 24, 356], text: 'N', anchor: 'middle' })
        const p = place(`ROM_OUT${index}_P`, [x + 16, 322], 'right', { at: [x + 24, 356], text: 'P', anchor: 'middle' })
        lead(n, 'gate', [x - 40, 292])
        lead(p, 'gate', [x + 40, 292])
        junction(n.mos.gate, x - 40, 292)
        junction(p.mos.gate, x + 40, 292)
        lead(tap, 'b', [x, 280], [x - 16, 280], terminal(n, 'a'))
        lead(p, 'a', [x + 16, 280], [x, 280])
        junction(tap.mos.b, x, 280)
        lead(n, 'b', [x - 16, 371], [x + 16, 371], terminal(p, 'b'))
        bus(n.mos.b, [x, 371], [x, 392])
        junction(n.mos.b, x, 371, true)
        tag(n.mos.b, x, 392, true)
      }
    }
    const names = [...new Set([...geometry.traces, ...geometry.tags].map(({ net }) => net))]
    detailView = buildCircuitParts(add(detail, 'g'), names, geometry, selectNet, selectMos)
    detailView.setDetail(true)
  }

  function update(snapshot: MemorySnapshot, view: ViewState) {
    const { address, bit, details, probe, device } = view
    array.style.display = details ? 'none' : ''
    detail.style.display = details ? '' : 'none'
    svg.dataset.view = details ? 'detail' : 'array'
    if (details && address !== null) {
      const key = `${address}/${bit}`
      if (key !== detailKey) {
        drawDetail(address, bit)
        detailKey = key
      }
      detailView?.update(snapshot, probe, device)
    } else {
      updateArray(snapshot, view)
    }
  }

  return { world, update }
}
