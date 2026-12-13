import type { Viewport } from './camera'
import type { Wire } from './circuit-parts'
import { readBits, type ComputerSnapshot } from './computer'
import type { buildComputerLayout, DeviceLayout, LayoutNode, Point, Rect, Segment } from './computer-layout'
import { hexByte } from './memory-view'
import type { Level } from './netlist'

export type ComputerLayout = ReturnType<typeof buildComputerLayout>
export type Hit = { path: Segment; net: Wire }
const levels: Record<Level, string> = { 0: '#75afff', 1: '#54ecc0', X: '#ff996c', Z: '#a1adbf' }
const shades: Record<string, string> = {
  cpu: '#5ddcc0', pc: '#76d4ff', ir: '#76d4ff', op: '#76d4ff', regb: '#76d4ff', sc: '#76d4ff',
  control: '#94b1ff', datapath: '#82d4ff', alu: '#53ecc8', acc: '#6bcafa',
  rom: '#bda0ff', ram: '#64e2b5', switches: '#ffc181', led: '#ffc181',
  'memory-decode': '#8fb6ff', clock: '#95c0d0',
}
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const fade = (n: number, a: number, b: number) => clamp((n - a) / (b - a), 0, 1)
const byte = (n: number | null) => n === null ? '—' : '0x' + hexByte(n)
const mono = 'ui-monospace, "SFMono-Regular", Consolas, monospace'
const sans = 'system-ui, "Noto Sans CJK SC", sans-serif'
const tau = Math.PI * 2
const shortNames: Record<string, string> = {
  rom: 'ROM', ram: 'SRAM', datapath: '数据通路', control: '控制', halt: 'HALT',
  switches: '开关', led: 'LED', clock: '时钟', 'memory-decode': '译码',
}

export function prepareCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const ratio = Math.min(2, window.devicePixelRatio)
  const w = Math.round(width * ratio), h = Math.round(height * ratio)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  return ctx
}

export function paintComputer(
  canvas: HTMLCanvasElement, view: Viewport, layout: ComputerLayout, snapshot: ComputerSnapshot,
  probes: ReadonlyMap<Wire, string>, active: Wire | null, selected: string | null,
) {
  const { x, y, scale, width, height } = view
  const ctx = prepareCanvas(canvas, width, height)
  const X = (u: number) => x + u * scale
  const Y = (v: number) => y + v * scale
  const onScreen = (p: Point, pad = 0) => X(p.x) >= -pad && Y(p.y) >= -pad && X(p.x) <= width + pad && Y(p.y) <= height + pad
  const inView = (r: Rect) => X(r.x) <= width && Y(r.y) <= height && X(r.x + r.width) >= 0 && Y(r.y + r.height) >= 0
  // Wire paths are normalized left to right / top to bottom by trace().
  const visible = ([a, b]: Segment) => X(a.x) <= width + 4 && Y(a.y) <= height + 4 && X(b.x) >= -4 && Y(b.y) >= -4
  const hits: Hit[] = [], devices: DeviceLayout[] = [], modules: LayoutNode[] = []
  const labels: (() => void)[] = []
  const occupied: Rect[] = []
  const titles: { rect: Rect; node: LayoutNode }[] = []
  // Reserve the actual projected tracks before placing text. Otherwise a
  // highlighted wordline can run straight through a module's title.
  const highlighted = [...probes].sort(([a], [b]) => Number(a === active) - Number(b === active))
    .flatMap(([net, color]) => {
      const network = layout.networks.get(net)
      if (!network || !inView(network.bounds)) return []
      const paths = network.paths.filter(visible)
      if (net !== 'VDD' && net !== 'GND') {
        for (const [a, b] of paths) occupied.push({
          x: X(a.x) - 3, y: Y(a.y) - 3, width: (b.x - a.x) * scale + 6, height: (b.y - a.y) * scale + 6,
        })
      }
      return paths.length ? [{ net, color, network, paths }] : []
    })
  function reserve(rect: Rect) {
    if (occupied.some(r => rect.x < r.x + r.width + 2 && r.x < rect.x + rect.width + 2
      && rect.y < r.y + r.height + 2 && r.y < rect.y + rect.height + 2)) return false
    occupied.push(rect)
    return true
  }
  const far = 1 - fade(scale, .09, .24)
  let mosCount = 0
  const focus = probes.size > 0

  function text(value: string, x: number, y: number, color: string, size: number, code = false) {
    ctx.font = `600 ${size}px ${code ? mono : sans}`
    ctx.fillStyle = color
    ctx.fillText(value, x, y)
  }

  function circle(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fill()
  }

  function line(x1: number, y1: number, x2: number, y2: number) {
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
  }

  function drawPath([a, b]: Segment) {
    line(X(a.x), Y(a.y), X(b.x), Y(b.y))
  }

  function box(x: number, y: number, w: number, h: number, color: string, edge: string, radius = 3) {
    ctx.fillStyle = color
    ctx.strokeStyle = edge
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, radius)
    ctx.fill()
    ctx.stroke()
  }

  function badge(value: string, x: number, y: number, color: string, size = 11) {
    ctx.font = `600 ${size}px ${mono}`
    const w = ctx.measureText(value).width + 14
    if (w > width - 8) return
    const bx = clamp(x - w / 2, 4, width - w - 4)
    if (!reserve({ x: bx, y: y - 11, width: w, height: 22 })) return
    ctx.lineWidth = 1
    box(bx, y - 11, w, 22, '#07141ff5', color + '88', 4)
    text(value, bx + 7, y + 4, color, size, true)
  }

  function frame(node: LayoutNode, depth: number, tint: string) {
    const { rect, part } = node
    const u = X(rect.x), v = Y(rect.y), w = rect.width * scale, h = rect.height * scale
    const module = part.kind === 'module'
    const alpha = module ? 1 : fade(Math.min(w, h), 4, 12)
    if (!alpha) return
    ctx.globalAlpha = alpha
    ctx.lineWidth = module ? 1 : .8
    const fill = depth === 0 ? '#0b1b27' : module ? '#0c202d' : '#0a1b27'
    const border = depth === 1 ? 'a6' : module ? '7a' : '3d'
    box(u, v, w, h, fill, tint + border, depth < 2 ? 5 : 2)
    ctx.fillStyle = tint + (module ? '09' : '06')
    ctx.fillRect(u + 1, v + 1, w - 2, h - 2)
    ctx.globalAlpha = 1
    if (depth === 0) return
    if (module) modules.push(node)
    if (u < -3 || v < -3 || w < (module ? 30 : 68) || h < (module ? 13 : 39)) return
    if (!module && scale < .035 && part.kind !== 'group') return
    if (!module && part.kind === 'gate' && scale < .18) return
    // Leave the first row of register labels visible on shorter displays.
    const headroom = part.id === 'cpu' ? (node.children[0].rect.y - rect.y) * scale - 6 : h
    if (headroom < 10) return
    const size = module ? clamp(Math.min(w / 6, h / 1.65, headroom), 10, depth === 1 ? 14 : 12) : 11
    const pad = h < 28 || part.id === 'cpu' ? 2 : 5
    const valuePort = part.ports.find(port => ['Q', '结果', '开关'].includes(port.name))
    const value = valuePort ? readBits(snapshot.signals, valuePort.nets) : null
    const suffix = value === null ? '' : '  ' + (valuePort!.nets.length === 8 ? byte(value) : value)
    const short = shortNames[part.id] ?? part.title.split(' · ')[0]
    const extra = module && depth === 1 && node.mosCount >= 100 ? '   ' + node.mosCount.toLocaleString('en-US') + ' MOS' : ''
    ctx.font = `600 ${size}px ${sans}`
    let label = ''
    for (const candidate of [part.title + suffix + extra, part.title + suffix, short + suffix, short]) {
      if (ctx.measureText(candidate).width < w - 12) { label = candidate; break }
    }
    if (!label) return
    const tw = ctx.measureText(label).width
    const original = { x: u, y: v, width: tw + 12, height: size + pad * 2 }
    const candidates = [original]
    if (module && focus) {
      candidates.push({ ...original, x: Math.min(u + w, width) - original.width })
      // Address decoders fan out along the top and left edges. A small
      // inset below them keeps the bank name legible when those nets light up.
      for (let i = 1; i <= 3 && (i + 1) * original.height <= h; i++) {
        candidates.push({ ...original, x: u + Math.min(12, w - original.width), y: v + i * original.height })
      }
    }
    const title = candidates.find(t => t.x >= u && t.x + t.width <= width + 3 && reserve(t))
    if (!title) return
    titles.push({ rect: title, node })
    labels.push(() => {
      const { x: u, y: v } = title
      ctx.fillStyle = '#091923f5'
      ctx.fillRect(u + 1, v + 1, tw + 11, size + pad * 2)
      text(label, u + 6, v + size + pad - 1, module ? '#edfbff' : '#b8d4df', size)
      if (module) {
        ctx.fillStyle = tint
        ctx.fillRect(u, v + 2, 2.5, size + pad * 2 - 2)
      }
    })
  }

  function wires(node: LayoutNode, depth: number, tint: string) {
    const root = depth === 0
    const module = node.part.kind === 'module'
    const opacity = root ? 1 : module ? .33 + .47 * fade(scale, .03, .24) : fade(scale * node.rect.width, 12, 120) * .78
    if (opacity < .02) return
    const detailed = scale > .16
    for (const wire of node.wires) {
      const { net } = wire
      if (probes.has(net)) continue
      const bus = root ? layout.bundles.find(b => b.nets.includes(net)) : undefined
      const signal = snapshot.signals[net]
      const color = bus && !detailed ? (bus === layout.bundles[0] ? '#70caff' : '#ffc37e')
        : detailed || root ? levels[signal.level] : tint
      const alpha = opacity * (focus ? .5 : 1) * (root && !bus ? .39 : 1)
      ctx.globalAlpha = alpha
      ctx.strokeStyle = color
      ctx.lineWidth = bus ? 1.25 : root ? .95 : .65 + .65 * (1 - far)
      ctx.beginPath()
      let any = false
      for (const path of wire.paths) {
        if (!visible(path)) continue
        drawPath(path)
        any = true
        if (detailed || root || opacity > .27) hits.push({ path, net })
      }
      if (!any) continue
      const dashed = detailed && (signal.level === 'X' || signal.level === 'Z' || signal.source === 'charge')
      if (dashed) ctx.setLineDash([5, 4])
      ctx.stroke()
      if (dashed) ctx.setLineDash([])
      if (scale > .19 || bus) {
        for (const p of wire.junctions) if (onScreen(p)) circle(X(p.x), Y(p.y), detailed ? 2.4 : 1.6, color)
      }
    }
    ctx.globalAlpha = 1
  }

  function transistor(symbol: DeviceLayout, tint: string) {
    const { device, pins, center } = symbol
    if (!onScreen(center, 80 * scale)) return
    mosCount++
    const u = X(center.x), v = Y(center.y)
    const state = snapshot.mos[device.id]
    const on = state === 'on', chosen = selected === device.id
    const pm = device.type === 'PMOS'
    const color = on ? '#66f5bd' : state === 'unknown' ? '#ff9a64' : '#a2bed1'
    const size = 1 - fade(scale, .11, .23)
    if (size) {
      // The distant texture is a live, one-to-one projection of the MOS
      // placement; the same marks resolve into symbols at higher zoom.
      ctx.globalAlpha = size * (on ? .92 : .46) * (focus ? .65 : 1)
      ctx.fillStyle = chosen ? '#ffffff' : tint
      const w = Math.max(1.3, 79 * scale), h = Math.max(1.7, 78 * scale)
      ctx.fillRect(u - w / 2, v - h / 2, w, h)
      if (w > 3) {
        ctx.fillStyle = '#06141e'
        ctx.fillRect(u - w * .18, v - h / 2, w * .22, h)
      }
      ctx.globalAlpha = 1
    }
    if (size === 1) return
    ctx.globalAlpha = 1 - size
    const r = scale
    ctx.lineWidth = chosen ? 2.4 : 1
    box(u - 20 * r, v - 21 * r, 40 * r, 42 * r, on ? '#113e38' : '#112532',
      chosen ? '#ffffff' : on ? '#3d987b' : '#415964', 5 * r)
    ctx.lineWidth = clamp(r * 1.6, 1.2, 3)
    ctx.strokeStyle = color
    ctx.beginPath()
    line(u, v - 29 * r, u, v - 11 * r)
    line(u, v + 11 * r, u, v + 29 * r)
    line(u - 32 * r, v, u - (pm ? 18 : 10) * r, v)
    line(u - 10 * r, v - 11 * r, u - 10 * r, v + 11 * r)
    ctx.stroke()
    if (pm) {
      ctx.beginPath()
      ctx.arc(u - 14 * r, v, 4 * r, 0, tau)
      ctx.stroke()
    }
    if (!on) ctx.setLineDash([3 * r, 2 * r])
    ctx.beginPath()
    line(u, v - 11 * r, u, v + 11 * r)
    ctx.stroke()
    ctx.setLineDash([])
    for (const pin of ['gate', 'a', 'b'] as const) {
      const p = pins[pin], net = device[pin]
      const level = snapshot.signals[net].level
      const px = X(p.x), py = Y(p.y)
      const supply = net === 'VDD' || net === 'GND'
      circle(px, py, clamp(r * 2.4, 1.5, 4), levels[level])
      if (supply) {
        ctx.strokeStyle = levels[level]
        ctx.lineWidth = 1.5
        ctx.beginPath()
        const sy = py + (pin === 'a' ? -12 : 12) * r
        if (pin !== 'gate') line(px - 5 * r, sy, px + 5 * r, sy)
        ctx.stroke()
      }
      if (r >= .85 && !probes.has(net)) {
        const label = supply ? net : String(level)
        text(label, px + 4, py + (pin === 'b' ? 12 : -4), levels[level], clamp(10 * r, 10, 13), true)
      }
    }
    if (r > .55) text(r < 1 ? device.type[0] : device.type, u + 24 * r, v + 4, color, clamp(11 * r, 10, 13), true)
    ctx.globalAlpha = 1
    if (size < .6) devices.push(symbol)
  }

  function renderNode(node: LayoutNode, depth: number, parent: string) {
    if (!inView(node.rect)) return
    const tint = shades[node.part.id] ?? parent
    frame(node, depth, tint)
    wires(node, depth, tint)
    for (const child of node.children) renderNode(child, depth + 1, tint)
    for (const symbol of node.devices) transistor(symbol, tint)
    for (const [net, point] of node.pads) {
      if (!onScreen(point)) continue
      const color = levels[snapshot.signals[net].level]
      circle(X(point.x), Y(point.y), scale < .07 ? 1.8 : 3.5, color)
      if (scale > .08) text(net, X(point.x) + 5, Y(point.y) - 5, color, 11, true)
    }
  }

  renderNode(layout.root, 0, '#478ba1')
  for (const label of labels) label()
  const cpu = layout.byPart.get('cpu')!
  for (const bundle of layout.bundles) {
    const point = cpu.ports.get(bundle.nets[4])!
    if (scale < .16 && width > 620 && onScreen({ x: bundle.x, y: point.y })) {
      const color = bundle === layout.bundles[0] ? '#8ad5ff' : '#ffca94'
      const center = (layout.bundles[0].x + layout.bundles[1].x) / 2
      badge(bundle.name.slice(0, 2) + ' ' + byte(readBits(snapshot.signals, bundle.nets)), X(center), Y(point.y), color)
    }
    for (const [i, net] of bundle.nets.entries()) {
      const position = X(bundle.x + (i - 3.5) * 112)
      const signal = snapshot.signals[net]
      if (scale > .45 && position >= 0 && position < width && !probes.has(net)) {
        const spine = layout.root.wires.find(w => w.net === net)!.paths.at(-1)!
        if (visible(spine)) badge(net + ' ' + signal.level, position, clamp(height * .45, Y(spine[0].y), Y(spine[1].y)), levels[signal.level])
      }
    }
  }
  if (scale >= .22) for (const id of ['alu', 'acc']) {
    const bank = layout.byPart.get(id)!
    for (const [net, p] of bank.ports) {
      if (!/^ALU\.OUT\d$/.test(net) || !onScreen(p)) continue
      text((id === 'alu' ? 'ALU' : 'A') + ' · bit ' + net.at(-1), X(p.x) + 9, Y(p.y) + (id === 'alu' ? -8 : 17), '#c4e3ee', 11)
    }
  }

  // Place one live reading alongside a long visible span. Skip the badge
  // if it would obscure the trace, another label or a transistor.
  function probeReading(net: Wire, color: string, paths: Segment[]) {
    if (net === 'VDD' || net === 'GND') return
    const value = net + ' · ' + snapshot.signals[net].level
    ctx.font = '600 12px ' + mono
    const w = ctx.measureText(value).width + 16, h = 24
    if (w > width * .6) return
    const spans = paths.map(([a, b]) => {
      const x1 = clamp(X(a.x), 0, width), x2 = clamp(X(b.x), 0, width)
      const y1 = clamp(Y(a.y), 0, height), y2 = clamp(Y(b.y), 0, height)
      return { px: (x1 + x2) / 2, py: (y1 + y2) / 2, length: x2 - x1 + y2 - y1, horizontal: a.y === b.y }
    })
    for (const { px, py, horizontal } of spans.sort((a, b) => b.length - a.length).slice(0, 5)) {
      for (const sign of [-1, 1]) {
        const left = px - w / 2 + (horizontal ? 0 : sign * (w / 2 + 10))
        const top = py - h / 2 + (horizontal ? sign * (h / 2 + 10) : 0)
        const rect = { x: left, y: top, width: w, height: h }
        if (left < 5 || top < 5 || left + w > width - 5 || top + h > height - 5) continue
        if (left + w > width - 180 && top + h > height - 110) continue
        if (devices.some(({ center }) => Math.abs(X(center.x) - left - w / 2) < w / 2 + 34 * scale + 10 &&
            Math.abs(Y(center.y) - top - h / 2) < h / 2 + 34 * scale + 14) || !reserve(rect)) continue
        ctx.lineWidth = 1
        box(left, top, w, h, '#06131bf5', color + 'cc', 5)
        text(value, left + 8, top + 16, color, 12, true)
        return { rect, net, point: { x: (px - x) / scale, y: (py - y) / scale } }
      }
    }
  }

  // Draw the complete selected networks last. Neither a child background,
  // a bundle, a zoom threshold nor another signal can erase the active net.
  let activeVisible = false
  let probeLabel: ReturnType<typeof probeReading>
  for (const { net, color, network, paths } of highlighted) {
    const primary = net === active
    if (primary) activeVisible = true
    ctx.beginPath()
    for (const path of paths) {
      drawPath(path)
      hits.push({ path, net })
    }
    const stroke = (width: number, ink: string) => {
      ctx.lineWidth = width
      ctx.strokeStyle = ink
      ctx.stroke()
    }
    const weight = primary ? 3.4 : 2.5
    stroke(weight + 7, color + '38')
    stroke(weight + 3, '#041019')
    stroke(weight, color)
    for (const point of network.junctions) {
      if (onScreen(point)) circle(X(point.x), Y(point.y), primary ? 3.6 : 2.7, color)
    }
    for (const { point, symbol, pin } of network.terminals) {
      if (!onScreen(point, 6)) continue
      const px = X(point.x), py = Y(point.y)
      if (scale > .2) {
        const cx = X(symbol.center.x), cy = Y(symbol.center.y)
        ctx.beginPath()
        line(px, py, pin === 'gate' ? cx - (symbol.device.type === 'PMOS' ? 18 : 10) * scale : cx,
          pin === 'gate' ? cy : cy + (pin === 'a' ? -11 : 11) * scale)
        stroke(weight, color)
      }
      const radius = scale > .44 ? 5 : scale > .11 ? 3.4 : 2.2
      circle(px, py, radius + 1.5, '#03131c')
      circle(px, py, radius, color)
      if (scale > .5) circle(px, py, 2, '#03131c')
      if (scale > .76) {
        const label = pin === 'gate' ? 'G' : pin.toUpperCase()
        text(label, px + 7, py + (pin === 'b' ? 13 : -5), color, 11, true)
      }
    }
    if (primary) probeLabel = probeReading(net, color, paths)
  }
  return { hits, devices, modules, titles, mosCount, activeVisible, probeLabel }
}
