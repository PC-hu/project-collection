import type { CircuitPart, Wire } from './circuit-parts'
import type { ComputerCircuit } from './computer-netlist'
import type { Mos } from './netlist'

export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }
type Segment = readonly [from: Point, to: Point]
export type WireLayout = { net: Wire; paths: readonly Segment[]; junction?: Point }
export type DeviceLayout = { device: Mos<Wire>; center: Point; pins: Record<'a' | 'b' | 'gate', Point> }
type Side = 'left' | 'right' | 'top' | 'bottom'

export type LayoutNode = {
  part: CircuitPart
  rect: Rect
  ports: ReadonlyMap<Wire, Point>
  children: readonly LayoutNode[]
  wires: readonly WireLayout[]
  devices: readonly DeviceLayout[]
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

function shelves(plans: readonly Plan[], maxWidth: number) {
  const children: { plan: Plan; x: number; y: number }[] = []
  let x = pad, y = 960, rowHeight = 0
  for (const plan of [...plans].sort((a, b) => b.height - a.height)) {
    if (x > pad && x + plan.width + pad > maxWidth) {
      y += rowHeight + 140
      x = pad
      rowHeight = 0
    }
    children.push({ plan, x, y })
    x += plan.width + gap
    rowHeight = Math.max(rowHeight, plan.height)
  }
  return { children, width: maxWidth, height: y + rowHeight + pad }
}

function routing(net: Wire, terminals: readonly Point[], order: number): WireLayout {
  const points = [...new Map(terminals.map(p => [p.x + '/' + p.y, p])).values()]
  const xs = points.map(p => p.x)
  const ys = points.map(p => p.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  if (minX === maxX) return { net, paths: [[{ x: minX, y: minY }, { x: minX, y: maxY }]] }
  if (minY === maxY) return { net, paths: [[{ x: minX, y: minY }, { x: maxX, y: minY }]] }

  const sorted = [...ys].sort((a, b) => a - b)
  const center = points.length === 2 ? (minY + maxY) / 2 : sorted[Math.floor(points.length / 2)]
  const desired = center + (order % 13 - 6) * 3.2
  const trunk = Math.min(maxY, Math.max(minY, desired))
  const lanes = new Map<number, { low: number; high: number }>()
  for (const { x, y } of points) {
    const previous = lanes.get(x) ?? { low: trunk, high: trunk }
    previous.low = Math.min(previous.low, y)
    previous.high = Math.max(previous.high, y)
    lanes.set(x, previous)
  }
  const paths: Segment[] = [[{ x: minX, y: trunk }, { x: maxX, y: trunk }]]
  for (const [x, { low, high }] of lanes) {
    if (low !== high) paths.push([{ x, y: low }, { x, y: high }])
  }
  const middle = [...lanes.keys()].sort((a, b) => a - b)[Math.floor(lanes.size / 2)]
  return { net, paths, junction: points.length > 2 ? { x: middle, y: trunk } : undefined }
}

export function buildComputerLayout(circuit: ComputerCircuit) {
  const { address, data } = circuit.memory.pins
  const byPart = new Map<string, LayoutNode>()
  const byDevice = new Map<string, DeviceLayout>()
  const wireLocations = new Map<Wire, Point>()
  const netUse = new Map<string, Map<Wire, number>>()
  const portOwners = new Map<Wire, Set<string>>()

  function count(part: CircuitPart) {
    const totals = new Map<Wire, number>()
    function add(net: Wire, n: number) { totals.set(net, (totals.get(net) ?? 0) + n) }
    for (const device of part.devices) for (const net of [device.gate, device.a, device.b]) add(net, 1)
    for (const child of part.children) for (const [net, uses] of count(child)) add(net, uses)
    for (const { nets } of part.ports) for (const net of nets) {
      // Physically external pins such as switches also need an endpoint in
      // their source module when no channel terminates there.
      if (!totals.has(net)) {
        const owners = portOwners.get(net) ?? new Set()
        owners.add(part.id)
        portOwners.set(net, owners)
      }
    }
    netUse.set(part.id, totals)
    return totals
  }
  const totals = count(circuit.map)
  const isSupply = (net: Wire) => net === circuit.memory.pins.vdd || net === circuit.memory.pins.gnd

  const sliceWidth = new Map<string, number>()
  function form(part: CircuitPart, children: readonly Plan[]): Plan {
    if (part.id === 'cpu') {
      const childrenByName = new Map(children.map(child => [child.part.id, child]))
      const alu = childrenByName.get('alu')!
      const acc = childrenByName.get('acc')!
      const rest = children.filter(child => child !== alu && child !== acc)
      const upper = shelves(rest, Math.max(alu.width, acc.width, ...rest.map(plan => plan.width)) + 2 * pad)
      const top = upper.height + gap
      const storage = top + alu.height + 90
      return {
        part, devices: [],
        width: Math.max(upper.width, alu.width + pad * 2, acc.width + pad * 2),
        height: storage + acc.height + pad,
        children: [...upper.children, { plan: alu, x: pad, y: top }, { plan: acc, x: pad, y: storage }],
      }
    }

    if (part.id === 'computer') {
      const nodes = new Map(children.map(child => [child.part.id, child]))
      const cpu = nodes.get('cpu')!
      const clock = nodes.get('clock')!
      const decode = nodes.get('memory-decode')!
      const rom = nodes.get('rom')!
      const ram = nodes.get('ram')!
      const switches = nodes.get('switches')!
      const led = nodes.get('led')!
      const memoryX = cpu.width + 6640
      switches.width = Math.max(switches.width, 6000)
      clock.width = Math.max(clock.width, 6000)
      clock.height = Math.max(clock.height, 1400)
      decode.width = Math.max(decode.width, 7800)
      decode.height = Math.max(decode.height, 1400)
      const placed = [
        { plan: cpu, x: 270, y: 330 },
        { plan: clock, x: 270, y: cpu.height + 620 },
        { plan: decode, x: 270 + clock.width + 260, y: cpu.height + 620 },
        { plan: switches, x: memoryX, y: 330 },
        { plan: led, x: memoryX + switches.width + 400, y: 330 },
        { plan: rom, x: memoryX, y: Math.max(switches.height, led.height) + 700 },
        { plan: ram, x: memoryX, y: Math.max(switches.height, led.height) + 1050 + rom.height },
      ]
      return {
        part, devices: [], children: placed,
        width: Math.max(...placed.map(({ plan, x }) => x + plan.width)) + 270,
        height: Math.max(...placed.map(({ plan, y }) => y + plan.height)) + 270,
      }
    }

    if (part.id === 'alu' || part.id === 'acc') {
      const stem = part.id + '.b'
      const row = children.filter(child => child.part.id.startsWith(stem))
      const rest = children.filter(child => !child.part.id.startsWith(stem))
      const width = Math.max(...row.map(bit => bit.width))
      const height = Math.max(...row.map(bit => bit.height))
      const rowWidth = 8 * (width + gap) - gap
      const overhead = grid(rest, 8)
      const y = part.id === 'alu' ? overhead.height + gap : header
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
      const group = grid(main, 3, pad, aluBit ? header : focus.height + header + gap)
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
          devices.push({ device, x: pad + 40 + (i % columns) * coreStep, y: y + Math.floor(i / columns) * 105 })
        }
        y += Math.ceil(row.length / columns) * 105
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

    const columns = part.kind === 'row' ? 8
      : part.id === 'rom.array' ? 6
        : part.id === 'ram.array' ? 3
          : part.id.endsWith('.decode') ? 10
            : part.id === 'rom' || part.id === 'ram' ? 1
              : part.kind === 'module' ? 4
                : Math.max(1, Math.min(5, Math.ceil(Math.sqrt(children.length))))
    const layout = grid(children, columns)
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
    const explicit = part.ports.flatMap(port => port.nets)
    const external = new Set<Wire>(explicit)
    for (const [net, n] of uses) {
      if (n < (totals.get(net) ?? 0) || portOwners.has(net)) external.add(net)
    }
    const sides: Record<Side, Wire[]> = { left: [], right: [], top: [], bottom: [] }
    const outputNets = new Set(part.ports.filter(port => ['输出', 'Q', '结果', 'Q / QB'].includes(port.name))
      .flatMap(port => port.nets))
    const aluBit = /^alu\.b\d+$/.test(part.id) ? Number(part.id.slice(5)) : -1
    const accBit = /^acc\.b\d+$/.test(part.id) ? Number(part.id.slice(5)) : -1

    for (const net of external) {
      if (isSupply(net)) continue
      // Intermediate carries stay between adjacent bit slices. The ALU
      // summary can read them without creating a spurious external lead.
      if (part.id === 'alu' && circuit.alu.carry.slice(1, 8).includes(net)) continue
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
      } else if (['cpu', 'ram', 'rom', 'switches', 'led', 'memory-decode'].includes(part.id) &&
        (address.includes(net) || data.includes(net))) {
        sides[part.id === 'cpu' ? 'right' : 'left'].push(net)
      } else if (outputNets.has(net)) {
        sides.bottom.push(net)
      } else {
        sides.top.push(net)
      }
    }
    for (const side of ['left', 'right', 'top', 'bottom'] as const) anchor(sides[side], rect, side, ports)
    return ports
  }

  function emit(plan: Plan, x: number, y: number): LayoutNode {
    const { part, width, height } = plan
    const rect = { x, y, width, height }
    const children = plan.children.map(({ plan, x: dx, y: dy }) => emit(plan, x + dx, y + dy))
    const ports = anchors(part, rect, children)
    const nodes = new Map<Wire, Point[]>()
    function add(net: Wire, point: Point) {
      const entries = nodes.get(net) ?? []
      entries.push(point)
      nodes.set(net, entries)
    }
    for (const [net, point] of ports) add(net, point)
    for (const child of children) for (const [net, point] of child.ports) add(net, point)
    const devices = plan.devices.map(({ device, x: dx, y: dy }) => {
      const cx = x + dx, cy = y + dy
      const pins = { a: { x: cx, y: cy - 29 }, b: { x: cx, y: cy + 29 }, gate: { x: cx - 32, y: cy } }
      for (const pin of ['a', 'b', 'gate'] as const) {
        const net = device[pin]
        const point = pins[pin]
        add(net, point)
        if (isSupply(net)) add(net, { x: point.x + 18, y: point.y })
        if (!wireLocations.has(net)) wireLocations.set(net, point)
      }
      // A named logic output is the preferred probe location on a shared wire.
      for (const { name, nets } of part.ports) {
        if (name !== '输出' || nets.length !== 1) continue
        const output = nets[0]
        const pin = device.b === output ? 'b' : device.a === output ? 'a' : null
        if (pin) wireLocations.set(output, pins[pin])
      }
      const layout = { device, center: { x: cx, y: cy }, pins }
      byDevice.set(device.id, layout)
      return layout
    })
    const wires = [...nodes].filter(([, points]) => points.length > 1).map(([net, points], i) => routing(net, points, i))
    const node = { part, rect, ports, children, wires, devices }
    byPart.set(part.id, node)
    for (const [net, point] of ports) if (!wireLocations.has(net)) wireLocations.set(net, point)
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
  const addressNets = new Set(address)
  const dataNets = new Set(data)

  function bus(nets: readonly Wire[], name: string) {
    const nodes = root.children.filter(node => nets.every(net => node.ports.has(net)))
    const ends = nodes.map(node => {
      const points = nets.map(net => node.ports.get(net)!)
      return { x: points[0].x, y: points.reduce((sum, point) => sum + point.y, 0) / points.length }
    })
    const cpu = nodes.findIndex(node => node.part.id === 'cpu')
    const x = root.children.find(node => node.part.id === 'ram')!.rect.x - (name === '地址总线' ? 2200 : 4350)
    const points = ends.map(end => [{ x, y: end.y }, end] as const)
    const y = ends[cpu].y
    const branch = { x, y }
    const minY = Math.min(...ends.map(p => p.y))
    const maxY = Math.max(...ends.map(p => p.y))
    const paths: Segment[] = [...points, [{ x, y: minY }, { x, y: maxY }]]
    return { name, nets, paths, label: { x: branch.x, y: branch.y + (name === '地址总线' ? -125 : 125) } }
  }

  const bundles = [bus(address, '地址总线'), bus(data, '数据总线')]
  // The individual root lines fan from each actual port through its bus
  // lane. At a distance the corresponding group is drawn as one labeled bus.
  const rootWires = root.wires.filter(wire => !addressNets.has(wire.net) && !dataNets.has(wire.net))
  for (const bundle of bundles) {
    for (const [bit, net] of bundle.nets.entries()) {
      const x = bundle.label.x + (bit - 3.5) * 24
      const points = root.children.map(child => child.ports.get(net)).filter(point => point !== undefined)
      const min = Math.min(...points.map(p => p.y))
      const max = Math.max(...points.map(p => p.y))
      const paths: Segment[] = points.map(p => [p, { x, y: p.y }])
      paths.push([{ x, y: min }, { x, y: max }])
      rootWires.push({ net, paths })
    }
  }
  return { root: { ...root, wires: rootWires }, bundles, byPart, byDevice, wireLocations }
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
