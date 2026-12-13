import type { CircuitPart, Wire } from './circuit-parts'
import type { ComputerCircuit } from './computer-netlist'
import { routeRows, trace, type Contact } from './computer-routing'
import type { Mos } from './netlist'

export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }
export type Segment = readonly [from: Point, to: Point]
export type WireLayout = { net: Wire; paths: readonly Segment[]; junctions: readonly Point[] }
export type DeviceLayout = { device: Mos<Wire>; center: Point; pins: Record<'a' | 'b' | 'gate', Point> }
export type Terminal = { symbol: DeviceLayout; pin: keyof DeviceLayout['pins']; point: Point }
export type Network = { paths: Segment[]; junctions: Point[]; terminals: Terminal[]; bounds: Rect }
type Side = 'left' | 'right' | 'top' | 'bottom'

export type LayoutNode = {
  part: CircuitPart
  rect: Rect
  ports: ReadonlyMap<Wire, Point>
  children: readonly LayoutNode[]
  wires: readonly WireLayout[]
  devices: readonly DeviceLayout[]
  pads: ReadonlyMap<Wire, Point>
  mosCount: number
}

type Plan = {
  part: CircuitPart
  width: number
  height: number
  children: readonly { plan: Plan; x: number; y: number }[]
  devices: readonly { device: Mos<Wire>; x: number; y: number }[]
}

const gap = 52
const pad = 42
const header = 70
const coreStep = 120

function grid(plans: readonly Plan[], columns: number, x = pad, y = header, spacing = gap) {
  const rows: { plan: Plan; x: number; y: number }[] = []
  let width = x
  for (let start = 0; start < plans.length; start += columns) {
    const row = plans.slice(start, start + columns)
    let offset = x
    for (const plan of row) {
      rows.push({ plan, x: offset, y })
      offset += plan.width + spacing
    }
    width = Math.max(width, offset - spacing)
    y += Math.max(...row.map(plan => plan.height)) + spacing
  }
  return { width: width + pad, height: Math.max(header, y - spacing) + pad, children: rows }
}

function spread(items: readonly Plan[], x: number, y: number, space: number) {
  return grid(items, Math.max(1, items.length), x, y, space)
}

// Stretch the wiring channels of repeated blocks, leaving every gate and
// every transistor at its native size.
function distribute(plan: Plan, width: number, height = plan.height) {
  const rows = new Map<number, Plan['children'][number][]>()
  for (const child of plan.children) {
    const row = rows.get(child.y) ?? []
    row.push(child)
    rows.set(child.y, row)
  }
  for (const [index, row] of [...rows.values()].entries()) {
    const available = width - 2 * pad - row.reduce((w, child) => w + child.plan.width, 0)
    const spacing = available / Math.max(1, row.length - 1)
    let x = row.length === 1 ? pad + spacing / 2 : pad
    for (const child of row) {
      child.x = x
      child.y += (height - plan.height) * (index + 1) / rows.size
      x += child.plan.width + spacing
    }
  }
  plan.width = width
  plan.height = height
}

// Pack complete register banks together so their bit slices line up.
function bank(plans: readonly Plan[], columns: number, y: number) {
  const logic = plans.filter(p => p.part.kind !== 'bit')
  const bits = plans.filter(p => p.part.kind === 'bit')
  const top = grid(logic, columns === 8 ? 28 : 4, pad, y)
  const cells = grid(bits, columns, pad, top.height + gap)
  return { width: Math.max(top.width, cells.width), height: cells.height, children: [...top.children, ...cells.children] }
}

export function buildComputerLayout(circuit: ComputerCircuit) {
  const { address, data } = circuit.memory.pins
  const byPart = new Map<string, LayoutNode>()
  const byDevice = new Map<string, DeviceLayout>()
  const wireLocations = new Map<Wire, Point>()
  const netUse = new Map<string, Map<Wire, number>>()
  const { switches, ...clock } = circuit.pins
  const externalInputs = new Map<string, readonly Wire[]>([
    ['clock', Object.values(clock)], ['switches', switches],
  ])
  const networks = new Map<Wire, Network>()
  for (const net of circuit.nets) {
    networks.set(net, { paths: [], junctions: [], terminals: [], bounds: { x: 0, y: 0, width: 0, height: 0 } })
  }

  function count(part: CircuitPart) {
    const totals = new Map<Wire, number>()
    function add(net: Wire, n: number) { totals.set(net, (totals.get(net) ?? 0) + n) }
    for (const net of externalInputs.get(part.id) ?? []) add(net, 1)
    for (const device of part.devices) for (const net of [device.gate, device.a, device.b]) add(net, 1)
    for (const child of part.children) for (const [net, uses] of count(child)) add(net, uses)
    netUse.set(part.id, totals)
    return totals
  }
  const totals = count(circuit.map)
  const isSupply = (net: Wire) => net === circuit.memory.pins.vdd || net === circuit.memory.pins.gnd

  const sliceWidth = new Map<string, number>()
  function form(part: CircuitPart, children: readonly Plan[]): Plan {
    if (part.id === 'cpu') {
      const nodes = new Map(children.map(child => [child.part.id, child]))
      const alu = nodes.get('alu')!, acc = nodes.get('acc')!
      const margin = 280
      const rows = [
        ['pc', 'ir', 'op', 'regb', 'sc'],
        ['control', 'datapath', 'zero', 'carry', 'halt'],
      ].map(ids => ids.map(id => nodes.get(id)!))
      const width = Math.max(alu.width, acc.width,
        ...rows.map(row => row.reduce((w, p) => w + p.width + margin, -margin))) + 2 * margin
      let y = 1300
      const placed: Plan['children'][number][] = []
      for (const row of rows) {
        const height = Math.max(...row.map(p => p.height))
        for (const plan of row) {
          if (plan.part.id !== 'pc') distribute(plan, plan.width, Math.round(plan.height + (height - plan.height) * .72))
        }
        const spacing = (width - 2 * margin - row.reduce((w, p) => w + p.width, 0)) / (row.length - 1)
        let x = margin
        for (const plan of row) {
          placed.push({ plan, x, y })
          x += plan.width + spacing
        }
        y += Math.max(...row.map(p => p.height)) + 560
      }
      placed.push({ plan: alu, x: margin, y })
      y += alu.height + 340
      placed.push({ plan: acc, x: margin, y })
      return { part, devices: [], width, height: y + acc.height + margin, children: placed }
    }

    if (part.id === 'computer') {
      const nodes = new Map(children.map(child => [child.part.id, child]))
      const cpu = nodes.get('cpu')!
      const right = ['switches', 'led', 'rom', 'ram', 'memory-decode', 'clock'].map(id => nodes.get(id)!)
      const margin = 320
      const memoryX = cpu.width + margin + 5800
      const column = Math.max(...right.map(plan => plan.width))
      const spacing = 260
      const height = Math.max(cpu.height, right.reduce((n, p) => n + p.height + spacing, -spacing))
      cpu.height = height
      const placed = [{ plan: cpu, x: margin, y: margin }]
      let y = margin
      for (const plan of right) {
        if (['rom', 'ram'].includes(plan.part.id)) {
          // Make regular memory banks; distribute the bit cells across
          // each row and keep the wordline decoder on the same pitch.
          for (const group of plan.children) {
            const block = group.plan
            const inner = column - 2 * pad
            if (block.part.id.endsWith('.array')) {
              const cols = block.part.id === 'rom.array' ? 4 : 2
              const rowWidth = (inner - 2 * pad - (cols - 1) * 144) / cols
              for (const row of block.children) distribute(row.plan, rowWidth)
            }
            distribute(block, inner)
          }
          plan.width = column
        } else distribute(plan, column)
        placed.push({ plan, x: memoryX, y })
        y += plan.height + spacing
      }
      return { part, devices: [], children: placed, width: memoryX + column + margin, height: height + 2 * margin }
    }

    if (part.id === 'control') {
      const groups = children.filter(p => p.part.kind === 'group')
      const gates = children.filter(p => p.part.kind !== 'group')
      const decoders = spread(groups, pad, 640, 180)
      const logic = grid(gates, 8, pad, decoders.height + 160, 140)
      return { part, devices: [], width: decoders.width, height: logic.height,
        children: [...decoders.children, ...logic.children] }
    }

    if (part.id === 'pc') {
      const top = children.find(child => child.part.id === 'pc.increment')!
      const select = children.filter(child => child.part.id.startsWith('pc.next'))
      const row = spread(select, pad, 440 + top.height + gap, gap)
      const storage = bank(children.filter(p => p !== top && !select.includes(p)), 4, row.height + gap)
      return {
        part, devices: [], width: Math.max(top.width + 2 * pad, row.width, storage.width), height: storage.height,
        children: [{ plan: top, x: pad, y: 440 }, ...row.children, ...storage.children],
      }
    }
    if (['zero', 'carry', 'halt'].includes(part.id)) {
      const row = bank(children, 1, 540)
      return { part, devices: [], ...row, width: 3000 }
    }
    if (['ir', 'op', 'regb', 'sc', 'led'].includes(part.id)) {
      return { part, devices: [], ...bank(children, part.id === 'led' ? 8 : 4, 480) }
    }

    if (part.id === 'alu' || part.id === 'acc') {
      const stem = part.id + '.b'
      const row = children.filter(child => child.part.id.startsWith(stem))
      const rest = children.filter(child => !child.part.id.startsWith(stem))
      const width = Math.max(...row.map(bit => bit.width))
      const height = Math.max(...row.map(bit => bit.height))
      const rowWidth = 8 * (width + gap) - gap
      const overhead = grid(rest, 8, pad, 340)
      const y = part.id === 'alu' ? overhead.height + gap : 380
      const below = part.id === 'acc' ? grid(rest, 8, pad, y + height + gap) : overhead
      const rowPlans = row.map((plan, i) => ({ plan: { ...plan, width, height }, x: pad + i * (width + gap), y }))
      sliceWidth.set(part.id, width)
      return {
        part, devices: [], width: Math.max(rowWidth + 2 * pad, below.width),
        height: part.id === 'alu' ? y + height + pad : below.height,
        children: [...rowPlans, ...below.children],
      }
    }

    const aluBit = /^alu\.b\d+$/.test(part.id)
    const aBit = /^acc\.b\d+$/.test(part.id)
    if (aluBit || aBit) {
      const focus = children.find(node => node.part.id.endsWith(aluBit ? '.result' : '.input'))!
      const main = children.filter(node => node !== focus)
      const group = grid(main, aluBit ? 3 : 6, pad, aluBit ? header : focus.height + header + gap)
      const y = aluBit ? group.height : header
      return {
        part, devices: [], width: Math.max(group.width, focus.width + 2 * pad),
        height: aluBit ? y + focus.height + pad : group.height,
        children: [...group.children, { plan: focus, x: pad + Math.max(0, (group.width - focus.width - pad * 2) / 2), y }],
      }
    }

    if (part.devices.length) {
      // In CMOS gate drawings the pull-ups and pull-downs have their own
      // rows. Terminals are taken directly from the MOS channel and gate.
      const p = part.devices.filter(device => device.type === 'PMOS')
      const n = part.devices.filter(device => device.type === 'NMOS')
      const columns = Math.min(5, Math.max(p.length, n.length))
      let y = header + 30
      const devices: Plan['devices'][number][] = []
      for (const row of [p, n]) {
        for (const [i, device] of row.entries()) {
          devices.push({ device, x: pad + 40 + (i % columns) * coreStep, y: y + Math.floor(i / columns) * 126 })
        }
        y += Math.ceil(row.length / columns) * 126
      }
      return { part, children: [], devices, width: 2 * pad + columns * coreStep, height: y - 28 + pad }
    }

    if (/^alu\.b\d+\.result$/.test(part.id)) {
      const merge = children.at(-1)!
      const sources = spread(children.slice(0, -1), pad, header, 28)
      const y = sources.height
      return {
        part, devices: [], width: sources.width, height: y + merge.height + pad,
        children: [...sources.children, { plan: merge, x: (sources.width - merge.width) / 2, y }],
      }
    }

    if (/^acc\.b\d+\.input$/.test(part.id)) {
      const [fromAlu, ...other] = children
      const lower = spread(other, pad, header + fromAlu.height + gap, 28)
      return {
        part, devices: [], width: lower.width, height: lower.height,
        children: [{ plan: fromAlu, x: (lower.width - fromAlu.width) / 2, y: header }, ...lower.children],
      }
    }

    const columnsById: Record<string, number> = {
      'pc.increment': 8, 'rom.array': 4, 'ram.array': 2, 'rom.decode': 19, 'ram.decode': 16,
      'ram.io': 8, 'rom.io': 8, 'memory-decode': 11, switches: 25,
    }
    const columns = columnsById[part.id] ?? (part.kind === 'row' ? 8
      : part.id === 'rom' || part.id === 'ram' ? 1
        : part.kind === 'module' ? 4
          : Math.max(1, Math.min(5, Math.ceil(Math.sqrt(children.length)))))
    const title = part.kind === 'module' ? 480 : header
    const spacing = part.id.endsWith('.array') ? 100 : part.id === 'switches' ? 200 : gap
    const layout = grid(children, columns, pad, title, spacing)
    return { part, ...layout, width: Math.max(184, layout.width), devices: [] }
  }

  function plan(part: CircuitPart): Plan {
    return form(part, part.children.map(plan))
  }

  function anchor(nodes: readonly Wire[], rect: Rect, side: Side, ports: Map<Wire, Point>) {
    const horizontal = side === 'top' || side === 'bottom'
    for (const [i, net] of nodes.entries()) {
      const fraction = (i + 1) / (nodes.length + 1)
      ports.set(net, horizontal
        ? { x: rect.x + rect.width * fraction, y: rect.y + (side === 'bottom' ? rect.height : 0) }
        : { x: rect.x + (side === 'right' ? rect.width : 0), y: rect.y + rect.height * fraction })
    }
  }

  function anchors(part: CircuitPart, rect: Rect, children: readonly LayoutNode[]) {
    const ports = new Map<Wire, Point>()
    if (part.id === 'computer') return ports
    const uses = netUse.get(part.id)!
    // Summary ports may list a whole address byte even when only some
    // bits enter the decoder. Export only real crossings and I/O pads.
    const external = new Set<Wire>()
    for (const [net, n] of uses) {
      if (n < totals.get(net)!) external.add(net)
    }
    const sides: Record<Side, Wire[]> = { left: [], right: [], top: [], bottom: [] }
    const outputNets = new Set(part.ports.filter(port => ['输出', 'Q', '结果', 'Q / QB'].includes(port.name))
      .flatMap(port => port.nets))
    const aluBit = /^alu\.b\d+$/.test(part.id) ? Number(part.id.slice(5)) : -1
    const accBit = /^acc\.b\d+$/.test(part.id) ? Number(part.id.slice(5)) : -1

    for (const net of external) {
      if (isSupply(net)) continue
      if (circuit.map.children.includes(part)) {
        sides[part.id === 'cpu' ? 'right' : 'left'].push(net)
        continue
      }
      const result = circuit.alu.result.indexOf(net)
      if (result >= 0 && (part.id === 'alu' || part.id === 'acc')) {
        const bit = children.find(child => child.part.id === part.id + '.b' + result)!
        ports.set(net, { x: bit.rect.x + bit.rect.width / 2, y: part.id === 'alu' ? rect.y + rect.height : rect.y })
      } else if (result >= 0 && part.id === 'acc.b' + result + '.input') {
        const entry = children[0].ports.get(net)!
        ports.set(net, { x: entry.x, y: rect.y })
      } else if (result >= 0 && (aluBit === result || accBit === result)) {
        ports.set(net, { x: rect.x + rect.width / 2, y: aluBit === result ? rect.y + rect.height : rect.y })
      } else if (aluBit >= 0 && (net === circuit.alu.carry[aluBit] || net === circuit.alu.carry[aluBit + 1])) {
        const outward = net === circuit.alu.carry[aluBit + 1]
        ports.set(net, { x: rect.x + (outward ? rect.width : 0), y: rect.y + rect.height * 0.53 })
      } else if (outputNets.has(net)) {
        sides.bottom.push(net)
      } else {
        sides.top.push(net)
      }
    }
    const buses = [...address, ...data]
    const rank = (net: Wire) => buses.includes(net) ? buses.indexOf(net) : buses.length
    for (const side of [sides.left, sides.right]) side.sort((a, b) => rank(a) - rank(b))
    for (const side of ['left', 'right', 'top', 'bottom'] as const) anchor(sides[side], rect, side, ports)
    return ports
  }

  function emit(plan: Plan, x: number, y: number): LayoutNode {
    const { part, width, height } = plan
    const rect = { x, y, width, height }
    const children = plan.children.map(({ plan, x: dx, y: dy }) => emit(plan, x + dx, y + dy))
    const ports = anchors(part, rect, children)
    const contacts = new Map<Wire, Contact[]>()
    const blocks = children.map(child => child.rect)
    function add(net: Wire, point: Point, block: Rect) {
      const entries = contacts.get(net) ?? []
      entries.push({ point, block })
      contacts.set(net, entries)
    }
    const pads = new Map<Wire, Point>()
    anchor(externalInputs.get(part.id) ?? [], rect, 'top', pads)
    for (const [net, point] of pads) add(net, point, rect)
    for (const [net, point] of ports) add(net, point, rect)
    for (const child of children) for (const [net, point] of child.ports) add(net, point, child.rect)
    const rails = new Map<Wire, Segment[]>()
    const devices = plan.devices.map(({ device, x: dx, y: dy }) => {
      const cx = x + dx, cy = y + dy
      const pins = { a: { x: cx, y: cy - 29 }, b: { x: cx, y: cy + 29 }, gate: { x: cx - 32, y: cy } }
      const symbol = { device, center: { x: cx, y: cy }, pins }
      const body = { x: cx - 32, y: cy - 29, width: 80, height: 58 }
      blocks.push(body)
      for (const pin of ['a', 'b', 'gate'] as const) {
        const net = device[pin]
        const point = pins[pin]
        networks.get(net)!.terminals.push({ symbol, pin, point })
        if (isSupply(net)) {
          // Each supply contact has its own labelled power symbol. Don't
          // run a common rail straight through unrelated device bodies.
          const paths = rails.get(net) ?? []
          paths.push([point, { x: point.x + (pin === 'gate' ? -12 : 0),
            y: point.y + (pin === 'gate' ? 0 : pin === 'a' ? -12 : 12) }])
          rails.set(net, paths)
        } else add(net, point, body)
        if (!wireLocations.has(net)) wireLocations.set(net, point)
      }
      // A named logic output is the preferred probe location on a shared wire.
      for (const { name, nets } of part.ports) {
        if (name !== '输出' || nets.length !== 1) continue
        const output = nets[0]
        const pin = device.b === output ? 'b' : device.a === output ? 'a' : null
        if (pin) wireLocations.set(output, pins[pin])
      }
      byDevice.set(device.id, symbol)
      return symbol
    })
    const wires = part.id === 'computer' ? [] : routeRows(rect, blocks, contacts)
    for (const [net, paths] of rails) wires.push(trace(net, paths))
    const mosCount = devices.length + children.reduce((n, child) => n + child.mosCount, 0)
    const node = { part, rect, ports, children, wires, devices, pads, mosCount }
    byPart.set(part.id, node)
    return node
  }

  const rootPlan = plan(circuit.map)
  // Bit width differs by the amount of logic inside the ALU and A. Align
  // their footprints without scaling CMOS symbols or changing coordinates.
  const cpuPlan = rootPlan.children.find(child => child.plan.part.id === 'cpu')?.plan
  if (cpuPlan && sliceWidth.has('alu') && sliceWidth.has('acc')) {
    const commonWidth = Math.max(sliceWidth.get('alu')!, sliceWidth.get('acc')!)
    for (const { plan: bank } of cpuPlan.children.filter(child => ['alu', 'acc'].includes(child.plan.part.id))) {
      for (const [bit, slot] of bank.children.filter(child => child.plan.part.kind === 'bit').entries()) {
        // Shift the whole slot. Devices and routes remain in local world units.
        slot.x = pad + bit * (commonWidth + gap)
        slot.plan.width = commonWidth
        const edge = slot.plan.children.find(child => child.plan.part.id.endsWith(bank.part.id === 'alu' ? '.result' : '.input'))!
        edge.x = (commonWidth - edge.plan.width) / 2
      }
      bank.width = Math.max(bank.width, 2 * pad + 8 * (commonWidth + gap) - gap)
    }
    cpuPlan.width = Math.max(cpuPlan.width, ...cpuPlan.children.map(child => child.x + child.plan.width + pad))
  }

  const root = emit(rootPlan, 0, 0)
  // All top-level ports face the central bus corridor. The overview and
  // the detailed drawing use the same branches and the same physical pins.
  const cpu = byPart.get('cpu')!.rect
  const left = cpu.x + cpu.width, right = byPart.get('ram')!.rect.x
  const center = (left + right) / 2
  function trunk(net: Wire, x: number) {
    const ends = root.children.flatMap(child => child.ports.get(net) ?? [])
    const ys = ends.map(p => p.y)
    const paths: Segment[] = ends.map(point => [point, { x, y: point.y }])
    paths.push([{ x, y: Math.min(...ys) }, { x, y: Math.max(...ys) }])
    return trace(net, paths)
  }
  const bundles = [
    { name: '地址总线', nets: address, x: center - 1050 },
    { name: '数据总线', nets: data, x: center + 1050 },
  ]
  const wires = bundles.flatMap(bundle => bundle.nets.map((net, bit) => trunk(net, bundle.x + (bit - 3.5) * 112)))
  const control = [...new Set(root.children.flatMap(n => [...n.ports.keys()]))]
    .filter(net => !address.includes(net) && !data.includes(net))
  for (const [i, net] of control.entries()) {
    const x = (i % 2 ? left + 180 : right - 180) + (i % 2 ? 1 : -1) * Math.floor(i / 2) * 68
    wires.push(trunk(net, x))
  }
  root.wires = wires
  for (const node of byPart.values()) {
    for (const wire of node.wires) {
      const network = networks.get(wire.net)!
      network.paths.push(...wire.paths)
      network.junctions.push(...wire.junctions)
    }
  }
  for (const network of networks.values()) {
    const points = network.paths.flat().concat(network.terminals.map(t => t.point))
    const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y))
    network.bounds = { x, y, width: Math.max(...points.map(p => p.x)) - x, height: Math.max(...points.map(p => p.y)) - y }
  }
  return { root, bundles, byPart, byDevice, wireLocations, networks }
}

export type LocationKind = 'auto' | 'wire' | 'mos' | 'part'

export function findComputerLocation(layout: ReturnType<typeof buildComputerLayout>, id: string, kind: LocationKind) {
  if (kind === 'auto' || kind === 'wire') {
    const point = layout.wireLocations.get(id)
    if (point) return { kind: 'wire', point } as const
  }
  if (kind === 'auto' || kind === 'mos') {
    const device = layout.byDevice.get(id)
    if (device) return { kind: 'mos', device } as const
  }
  if (kind === 'auto' || kind === 'part') {
    const node = layout.byPart.get(id)
    if (node) return { kind: 'part', node } as const
  }
  return null
}
