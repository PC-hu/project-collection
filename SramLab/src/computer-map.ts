import { bindViewport, type Viewport } from './camera'
import type { Wire } from './circuit-parts'
import { buildComputerLayout, findComputerLocation, type LocationKind, type DeviceLayout, type LayoutNode, type Point, type Rect } from './computer-layout'
import type { ComputerCircuit } from './computer-netlist'
import { readBits, type ComputerSnapshot } from './computer'
import { hexByte } from './memory-view'
import type { Level, Mos } from './netlist'

const palette: Record<Level, string> = { 0: '#3b668d', 1: '#078252', X: '#b1652e', Z: '#68796e' }
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const fade = (n: number, start: number, end: number) => clamp((n - start) / (end - start))
const intersects = (a: Rect, b: Rect) => a.x <= b.x + b.width && a.x + a.width >= b.x
  && a.y <= b.y + b.height && a.y + a.height >= b.y
const around = (p: Point, radius: number): Rect => ({
  x: p.x - radius, y: p.y - radius, width: radius * 2, height: radius * 2,
})
const lineBox = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y),
})
const formattedByte = (n: number | null) => n === null ? '—' : '0x' + hexByte(n)
type Hit = { a: Point; b: Point; net: Wire }
type Options = Parameters<typeof bindViewport>[1]

export function bindComputerMap(
  canvas: HTMLCanvasElement, circuit: ComputerCircuit, controls: Options,
  selectNet: (net: Wire) => void, selectMos: (device: Mos<Wire>) => void,
) {
  let layout = buildComputerLayout(circuit)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is unavailable')
  const drawing = ctx
  let current: ComputerSnapshot | undefined
  let view: Viewport | undefined
  let selected: string | null = null
  let pinned: ReadonlySet<Wire> = new Set()
  let frameRequest = 0
  let hitWires: Hit[] = []
  let hitDevices: DeviceLayout[] = []
  let drawn = { modules: 0, mos: 0 }

  function line(a: Point, b: Point) {
    drawing.moveTo(a.x, a.y)
    drawing.lineTo(b.x, b.y)
  }

  function content(text: string, x: number, y: number, size: number, color: string, mono = false, strong = false) {
    drawing.fillStyle = color
    drawing.font = `${strong ? 700 : 500} ${size}px ${mono ? 'monospace' : 'system-ui, sans-serif'}`
    drawing.fillText(text, x, y)
  }

  function draw() {
    frameRequest = 0
    if (!current || !view) return
    const s = current
    const { x, y, width, height, scale } = view
    const ratio = Math.min(2, window.devicePixelRatio)
    const pixelsW = Math.round(width * ratio)
    const pixelsH = Math.round(height * ratio)
    if (canvas.width !== pixelsW || canvas.height !== pixelsH) {
      canvas.width = pixelsW
      canvas.height = pixelsH
    }
    drawing.setTransform(ratio, 0, 0, ratio, 0, 0)
    drawing.clearRect(0, 0, width, height)
    const clip = { x: -x / scale, y: -y / scale, width: width / scale, height: height / scale }
    const visible = { ...clip, x: clip.x - 24 / scale, y: clip.y - 24 / scale,
      width: clip.width + 48 / scale, height: clip.height + 48 / scale }
    drawing.setTransform(ratio * scale, 0, 0, ratio * scale, x * ratio, y * ratio)
    hitWires = []
    hitDevices = []
    drawn = { modules: 0, mos: 0 }
    drawing.lineCap = 'round'
    drawing.lineJoin = 'round'

    function wires(node: LayoutNode, opacity: number) {
      if (!opacity) return
      const root = node.part.id === 'computer'
      for (const trace of node.wires) {
        const signal = s.signals[trace.net]
        const bus = root && layout.bundles.some(bundle => bundle.nets.includes(trace.net))
        const colored = pinned.has(trace.net)
        const controlNet = [circuit.memory.pins.ramReadEnable, circuit.memory.pins.romReadEnable, circuit.memory.pins.we]
          .includes(trace.net)
        const alpha = bus ? fade(scale, 0.06, 0.30) : root && !controlNet ? opacity * fade(scale, 0.028, 0.11) : opacity
        if (alpha < .03) continue
        drawing.globalAlpha = alpha * (colored ? 1 : root ? .57 : .74)
        drawing.strokeStyle = palette[signal.level]
        drawing.setLineDash(signal.level === 'X' || signal.level === 'Z' || signal.source === 'charge' ? [4 / scale, 3 / scale] : [])
        drawing.lineWidth = (colored ? 2.5 : .9) / scale
        drawing.beginPath()
        let any = false
        for (const [a, b] of trace.paths) {
          if (!intersects(visible, lineBox(a, b))) continue
          line(a, b)
          any = true
          if (alpha > .23) hitWires.push({ a, b, net: trace.net })
        }
        if (any) drawing.stroke()
        if (trace.junction && alpha > .65 && intersects(visible, around(trace.junction, 4))) {
          drawing.beginPath()
          drawing.fillStyle = palette[signal.level]
          drawing.arc(trace.junction.x, trace.junction.y, 2 / scale, 0, 2 * Math.PI)
          drawing.fill()
        }
        if (colored && any && scale > .24 && node.part.kind === 'module') {
          const tap = trace.junction ?? trace.paths[0][0]
          if (intersects(visible, around(tap, 12))) content(trace.net, tap.x + 4 / scale, tap.y - 5 / scale, 11 / scale, palette[signal.level], true, true)
        }
      }
      drawing.setLineDash([])
      drawing.globalAlpha = 1
    }

    function mos(symbol: DeviceLayout, opacity: number) {
      const { device, center: { x, y }, pins } = symbol
      if (!intersects(visible, around(symbol.center, 44))) return
      const state = s.mos[device.id]
      const on = state === 'on'
      const pmos = device.type === 'PMOS'
      drawing.globalAlpha = opacity
      drawing.fillStyle = on ? '#dcefe3' : '#f8faf6'
      drawing.strokeStyle = selected === device.id ? '#0e7352' : on ? '#7aad92' : '#c3d2c7'
      drawing.lineWidth = (selected === device.id ? 2 : 1) / scale
      drawing.beginPath()
      drawing.roundRect(x - 20, y - 21, 40, 42, 5)
      drawing.fill()
      drawing.stroke()
      drawing.strokeStyle = on ? '#117647' : state === 'unknown' ? '#a66132' : '#53675c'
      drawing.beginPath()
      line(pins.a, { x, y: y - 11 })
      line({ x, y: y + 11 }, pins.b)
      line(pins.gate, { x: x - (pmos ? 18 : 10), y })
      line({ x: x - 10, y: y - 11 }, { x: x - 10, y: y + 11 })
      drawing.stroke()
      if (pmos) {
        drawing.beginPath()
        drawing.arc(x - 14, y, 4, 0, 2 * Math.PI)
        drawing.stroke()
      }
      drawing.setLineDash(on ? [] : [3, 2])
      drawing.beginPath()
      line({ x, y: y - 11 }, { x, y: y + 11 })
      drawing.stroke()
      drawing.setLineDash([])
      for (const [pin, p] of Object.entries(pins) as ['a' | 'b' | 'gate', Point][]) {
        const net = device[pin]
        const level = s.signals[net].level
        drawing.fillStyle = palette[level]
        drawing.beginPath()
        drawing.arc(p.x, p.y, 2.3, 0, 2 * Math.PI)
        drawing.fill()
        if (scale > .62) {
          const vertical = pin === 'a' ? -5 : pin === 'b' ? 13 : -5
          const label = net === 'VDD' || net === 'GND' ? net : String(level)
          content(label, p.x + 3, p.y + vertical, Math.min(10, 12 / scale), palette[level], true)
        }
      }
      if (scale > .44) content(device.type, x + 24, y + 4, Math.min(13, 13 / scale), '#355447', true)
      drawing.globalAlpha = 1
      if (opacity > .24) hitDevices.push(symbol)
      drawn.mos++
    }

    function bundles() {
      const alpha = 1 - fade(scale, .065, .28)
      if (alpha < .03) return
      for (const bundle of layout.bundles) {
        drawing.globalAlpha = alpha
        drawing.strokeStyle = bundle.name === '数据总线' ? '#639580' : '#7090b0'
        drawing.lineWidth = 2.8 / scale
        drawing.beginPath()
        for (const [a, b] of bundle.paths) line(a, b)
        drawing.stroke()
        const value = formattedByte(readBits(s.signals, bundle.nets))
        const text = `${bundle.name} ${value}`
        drawing.font = `700 ${12 / scale}px system-ui, sans-serif`
        const labelWidth = drawing.measureText(text).width
        drawing.fillStyle = '#f2f6ec'
        const lx = bundle.label.x - labelWidth / 2
        const ly = bundle.label.y - 5 / scale
        drawing.fillRect(lx - 4 / scale, ly - 12 / scale, labelWidth + 8 / scale, 16 / scale)
        content(text, lx, ly, 12 / scale, '#355548', false, true)
      }
      drawing.globalAlpha = 1
    }

    function renderNode(node: LayoutNode, depth: number) {
      const { rect, part } = node
      if (!intersects(visible, rect)) return
      const sw = rect.width * scale
      const sh = rect.height * scale
      const module = part.kind === 'module'
      const show = depth <= 1 ? 1 : fade(Math.min(sw, sh), 11, 38)
      const mainFrame = depth <= 1
      if (show < .02) return
      const frameAlpha = mainFrame ? .98 : module ? .85 : .7
      drawing.globalAlpha = frameAlpha * show
      drawing.fillStyle = module ? (depth === 0 ? '#eef3e9' : depth === 1 ? '#f9fbf5' : '#edf3ea')
        : part.kind === 'gate' ? '#f8faf3' : '#f5f8f0'
      drawing.strokeStyle = module ? '#afc4b5' : '#c9d8cc'
      drawing.lineWidth = (depth === 0 ? .7 : .95) / scale
      drawing.beginPath()
      drawing.roundRect(rect.x, rect.y, rect.width, rect.height, Math.min(13 / scale, 29))
      if (depth !== 0) drawing.fill()
      drawing.stroke()
      drawing.globalAlpha = 1
      if (module) drawn.modules++

      const wireAlpha = depth === 0 ? .74 : fade(scale, module ? .035 : .07, module ? .24 : .32)
      wires(node, wireAlpha)
      if (depth === 0) bundles()
      for (const child of node.children) renderNode(child, depth + 1)
      const mosAlpha = fade(scale, .17, .48) * show
      if (mosAlpha > .02) for (const symbol of node.devices) mos(symbol, mosAlpha)

      if (depth > 0 && sw >= (mainFrame ? 36 : 53) && sh >= 20) {
        const band = depth === 1 ? 15 : module ? Math.min(13, sw / 9) : 12
        const size = module ? band / scale : Math.min(band / scale, 30)
        const margin = module ? 6 / scale : Math.min(9 / scale, 25)
        drawing.globalAlpha = depth <= 1 ? 1 : fade(sw, 47, 85)
        const valuePort = part.ports.find(port => port.name === 'Q' || port.name === '结果' || port.name === '开关')
        const value = valuePort
          ? ' · ' + (valuePort.nets.length === 8
            ? formattedByte(readBits(s.signals, valuePort.nets)) : String(readBits(s.signals, valuePort.nets) ?? 'X'))
          : ''
        const maxWidth = rect.width - 2 * margin
        drawing.font = `700 ${size}px system-ui, sans-serif`
        let label = part.title + value
        if (drawing.measureText(label).width > maxWidth) label = part.title.split(' · ')[0] + value
        if (drawing.measureText(label).width > maxWidth) label = part.title.split(' · ')[0]
        drawing.save()
        drawing.beginPath()
        drawing.rect(rect.x, rect.y, rect.width, rect.height)
        drawing.clip()
        content(label, rect.x + margin, rect.y + margin + size, size, '#2b4739', false, true)
        drawing.restore()
        drawing.globalAlpha = 1
      }
      if (scale > .36 && (part.kind === 'bit' || node.devices.length > 0)) {
        const highlighted = [...node.ports].filter(([net]) => pinned.has(net) || /ALU\.(C[1-8]|OUT\d)$/.test(net))
        for (const [net, point] of highlighted) {
          if (!intersects(visible, around(point, 6 / scale))) continue
          const signal = s.signals[net]
          drawing.beginPath()
          drawing.fillStyle = palette[signal.level]
          drawing.arc(point.x, point.y, 2.1 / scale, 0, 2 * Math.PI)
          drawing.fill()
          content(`${net} ${signal.level}`, point.x + 4 / scale, point.y - 4 / scale, 10 / scale, palette[signal.level], true)
        }
      }
    }

    renderNode(layout.root, 0)
    const alu = layout.byPart.get('alu')!
    const acc = layout.byPart.get('acc')!
    if (scale > .31) {
      for (const [bit, net] of circuit.alu.result.entries()) {
        const above = alu.ports.get(net)!
        const below = acc.ports.get(net)!
        if (!intersects(visible, lineBox(above, below))) continue
        const x = above.x + 12 / scale
        const size = 11 / scale
        content(`ALU · bit ${bit}`, x, above.y - 8 / scale, size, '#2b4739', false, true)
        content(`A · bit ${bit}`, x, below.y + 16 / scale, size, '#2b4739', false, true)
      }
    }
    canvas.dataset.scale = String(scale)
    canvas.dataset.x = String(x)
    canvas.dataset.y = String(y)
    canvas.dataset.mosVisible = String(drawn.mos)
    canvas.dataset.modulesVisible = String(drawn.modules)
  }

  function queue() {
    if (!frameRequest) frameRequest = window.requestAnimationFrame(draw)
  }

  const camera = bindViewport(canvas, controls, layout.root.rect, next => {
    view = next
    queue()
  })

  canvas.addEventListener('click', event => {
    if (!view) return
    const bounds = canvas.getBoundingClientRect()
    const at = { x: (event.clientX - bounds.left - view.x) / view.scale, y: (event.clientY - bounds.top - view.y) / view.scale }
    const device = [...hitDevices].reverse().find(({ center }) =>
      Math.abs(center.x - at.x) <= 22 && Math.abs(center.y - at.y) <= 22)
    if (device) {
      selectMos(device.device)
      return
    }
    let distance = 7 / view.scale
    let result: Wire | undefined
    for (const { a, b, net } of hitWires) {
      const xmin = Math.min(a.x, b.x), xmax = Math.max(a.x, b.x)
      const ymin = Math.min(a.y, b.y), ymax = Math.max(a.y, b.y)
      const nearest = Math.hypot(at.x - Math.max(xmin, Math.min(xmax, at.x)), at.y - Math.max(ymin, Math.min(ymax, at.y)))
      if (nearest <= distance) {
        distance = nearest
        result = net
      }
    }
    if (result !== undefined) selectNet(result)
  })

  function update(snapshot: ComputerSnapshot, probes: ReadonlySet<Wire>, device: Mos<Wire> | null) {
    current = snapshot
    pinned = probes
    selected = device?.id ?? null
    queue()
  }

  function locate(id: string, kind: LocationKind = 'auto') {
    const target = findComputerLocation(layout, id, kind)
    if (!target || !view) return null
    if (target.kind === 'wire') {
      const { x, y } = target.point
      camera.focus(x, y, .72)
      selectNet(id)
    } else if (target.kind === 'mos') {
      const { center, device } = target.device
      camera.focus(center.x, center.y, 1.35)
      selectMos(device)
    } else {
      const { x, y, width, height } = target.node.rect
      const scale = Math.min((view.width - 70) / width, (view.height - 65) / height)
      camera.focus(x + width / 2, y + height / 2, scale)
    }
    return target.kind
  }

  function configure(circuit: ComputerCircuit) {
    layout = buildComputerLayout(circuit)
    queue()
  }

  return { update, locate, configure }
}
