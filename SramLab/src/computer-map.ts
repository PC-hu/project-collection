import { bindViewport, type Viewport } from './camera'
import type { Wire } from './circuit-parts'
import type { ComputerSnapshot } from './computer'
import {
  buildComputerLayout, findComputerLocation, type DeviceLayout, type LayoutNode, type LocationKind,
  type Point, type Rect, type Segment,
} from './computer-layout'
import type { ComputerCircuit } from './computer-netlist'
import { paintComputer, prepareCanvas } from './computer-paint'
import { element } from './lab-controls'
import type { Mos } from './netlist'

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const contains = (r: Rect, p: Point) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height
const nearest = ([a, b]: Segment, p: Point) => ({ x: clamp(p.x, a.x, b.x), y: clamp(p.y, a.y, b.y) })
const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
const screen = (v: Viewport, p: Point) => ({ x: v.x + p.x * v.scale, y: v.y + p.y * v.scale })
const world = (v: Viewport, p: Point) => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale })
const center = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })

export function bindComputerMap(
  canvas: HTMLCanvasElement, circuit: ComputerCircuit, controls: Parameters<typeof bindViewport>[1],
  selectNet: (net: Wire, point?: Point, device?: Mos<Wire>) => void, selectMos: (device: Mos<Wire>) => void,
) {
  let layout = buildComputerLayout(circuit)
  const minimap = element<HTMLCanvasElement>('#cpu-minimap')
  const path = element('#cpu-map-path')
  const minimapPanel = element<HTMLElement>('#cpu-mini')
  const miniToggle = element<HTMLButtonElement>('#cpu-mini-toggle')
  miniToggle.addEventListener('click', () => {
    minimap.hidden = !minimap.hidden
    miniToggle.setAttribute('aria-expanded', String(!minimap.hidden))
    miniToggle.title = minimap.hidden ? '展开缩略图' : '收起缩略图'
    miniToggle.setAttribute('aria-label', miniToggle.title)
    queue()
  })
  const tip = element<HTMLElement>('#cpu-hover')
  const netFit = element<HTMLButtonElement>('#cpu-net-fit')
  const meta = element('#cpu-track-meta')
  const count = element('#cpu-count')
  let current: ComputerSnapshot | undefined
  let view: Viewport | undefined
  let scene: ReturnType<typeof paintComputer> | undefined
  let selected: string | null = null
  let probes: ReadonlyMap<Wire, string> = new Map()
  let active: Wire | null = null
  let anchor: Point | undefined
  let frameRequest = 0
  let lastPath = ''

  function overview(v: Viewport) {
    const board = layout.root.rect
    minimapPanel.hidden = v.x >= -v.width * .06 && v.y >= -v.height * .06 &&
      v.x + board.width * v.scale <= v.width * 1.06 && v.y + board.height * v.scale <= v.height * 1.06
    if (minimapPanel.hidden || minimap.hidden || !minimap.clientWidth) return
    const w = minimap.clientWidth, h = minimap.clientHeight
    const ctx = prepareCanvas(minimap, w, h)
    const sx = w / board.width, sy = h / board.height
    for (const node of layout.root.children) {
      for (const block of node.part.id === 'cpu' ? node.children : [node]) {
        const { x, y, width, height } = block.rect
        ctx.fillStyle = node.part.id === 'cpu' ? '#214352' : '#30515d'
        ctx.fillRect(x * sx, y * sy, width * sx - .6, height * sy - .6)
      }
    }
    if (active) {
      ctx.strokeStyle = probes.get(active)!
      ctx.lineWidth = 1.5
      ctx.beginPath()
      for (const [a, b] of layout.networks.get(active)!.paths) {
        ctx.moveTo(a.x * sx, a.y * sy)
        ctx.lineTo(b.x * sx, b.y * sy)
      }
      ctx.stroke()
    }
    const nw = Math.max(4, v.width * sx / v.scale), nh = Math.max(4, v.height * sy / v.scale)
    const u = (v.width / 2 - v.x) * sx / v.scale - nw / 2
    const t = (v.height / 2 - v.y) * sy / v.scale - nh / 2
    ctx.fillStyle = '#93ffdf26'
    ctx.strokeStyle = '#c8fff4'
    ctx.lineWidth = 1.5
    ctx.fillRect(u, t, nw, nh)
    ctx.strokeRect(u, t, nw, nh)
  }

  function breadcrumb(v: Viewport) {
    const target = world(v, { x: v.width / 2, y: v.height / 2 })
    const parents: LayoutNode[] = []
    let node: LayoutNode | undefined = layout.root
    while (node && node.rect.width * v.scale > v.width * .35) {
      parents.push(node)
      if (node === layout.root && node.rect.width * v.scale < v.width * 1.05) break
      node = node.children.find(child => contains(child.rect, target))
    }
    const key = parents.map(n => n.part.id).join('/')
    if (lastPath === key) return
    lastPath = key
    path.replaceChildren(...parents.slice(-4).map(node => {
      const key = document.createElement('button')
      key.type = 'button'
      key.textContent = node === layout.root ? '整机' : node.part.title.split(' · ')[0]
      key.title = node.part.id + ' · ' + node.mosCount.toLocaleString('en-US') + ' MOS'
      key.addEventListener('click', () => node === layout.root ? camera.home() : fit(node.rect))
      return key
    }))
  }

  function draw() {
    frameRequest = 0
    if (!current || !view) return
    scene = paintComputer(canvas, view, layout, current, probes, active, selected)
    overview(view)
    breadcrumb(view)
    if (active) {
      const { terminals } = layout.networks.get(active)!
      const index = terminals.findIndex(t => t.symbol.device.id === selected && t.point === anchor)
      meta.textContent = index < 0 ? terminals.length + ' 个引脚' : '引脚 ' + (index + 1) + ' / ' + terminals.length
      netFit.textContent = scene.activeVisible ? '全线' : '找回线路'
    }
    Object.assign(canvas.dataset, {
      scale: view.scale, x: view.x, y: view.y, mosVisible: scene.mosCount,
      modulesVisible: scene.modules.length, activeNet: active ?? '', netVisible: scene.activeVisible,
    })
  }

  function queue() {
    if (!frameRequest) frameRequest = window.requestAnimationFrame(draw)
  }

  // Preserve the actual picked point on button zoom. For a wheel or pinch
  // use the closest visible section of the trace, even if both ends are offscreen.
  function zoomAnchor(v: Viewport, pointer?: Point) {
    const clip = { x: 0, y: 0, width: v.width, height: v.height }
    const visible = (p: Point) => contains(clip, screen(v, p))
    const device = selected && layout.byDevice.get(selected)
    if (!active) return device && visible(device.center) ? screen(v, device.center) : undefined
    if (!pointer && anchor && visible(anchor)) return screen(v, anchor)
    const at = world(v, pointer ?? center(clip))
    let best = Infinity, result: Point | undefined
    for (const segment of layout.networks.get(active)!.paths) {
      const near = nearest(segment, at)
      const d = distance(at, near)
      if (d < best && visible(near)) {
        best = d
        result = screen(v, near)
      }
    }
    return result
  }

  const camera = bindViewport(canvas, controls, layout.root.rect, next => {
    view = next
    tip.hidden = true
    queue()
  }, { zoomAnchor, animate: true, magnification: true })

  function fit(rect: Rect, wholeTrace = false) {
    if (!view) return
    // A row of access transistors can end directly under the minimap.
    // Reserve a band below the fitted route so all terminals stay visible.
    const gap = wholeTrace && !minimap.hidden ? Math.min(110, view.height * .24) : 0
    const pad = Math.min(32, view.height * .11)
    const scale = Math.min((view.width - 2 * pad) / Math.max(1, rect.width),
      (view.height - 2 * pad - gap) / Math.max(1, rect.height))
    const point = center(rect)
    camera.focus(point.x, point.y + gap / (2 * scale), scale)
  }

  function target(event: MouseEvent): { device?: DeviceLayout; node?: LayoutNode; net?: Wire; point?: Point } | undefined {
    if (!scene || !view) return
    const bounds = canvas.getBoundingClientRect()
    const cursor = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    const at = world(view, cursor)
    // Match the paint order. In particular, a highlighted track drawn on
    // top of a title or directly alongside a bus bit must stay clickable.
    if (scene.probeLabel && contains(scene.probeLabel.rect, cursor)) return scene.probeLabel
    let best = (view.scale < .12 ? 3.5 : 7) / view.scale
    let hit: { net: Wire; point: Point } | undefined
    for (let i = scene.hits.length - 1; i >= 0; i--) {
      const { path, net } = scene.hits[i]
      const point = nearest(path, at)
      const d = distance(at, point)
      if (probes.has(net) && d * view.scale <= 2) return { net, point }
      if (d < best) {
        best = d
        hit = { net, point }
      }
    }
    const title = scene.titles.find(t => contains(t.rect, cursor))
    if (title) return { node: title.node }
    const device = scene.devices.find(({ center }) => Math.abs(center.x - at.x) <= 21 && Math.abs(center.y - at.y) <= 21)
    if (device) return { device }
    if (hit) return hit
    const node = [...scene.modules].reverse().find(n => contains(n.rect, at))
    if (node && node.rect.width * view.scale < view.width * .95 && node.rect.height * view.scale < view.height * .95) {
      return { node }
    }
  }

  canvas.addEventListener('click', event => {
    const hit = target(event)
    if (hit?.device) selectMos(hit.device.device)
    else if (hit?.net && hit.point && view) {
      const point = hit.point, scale = view.scale
      const terminals = layout.networks.get(hit.net)!.terminals
      const pin = terminals.filter(t => distance(t.point, point) * scale <= 5)
        .sort((a, b) => distance(a.point, point) - distance(b.point, point))[0]
      selectNet(hit.net, pin?.point ?? point, pin?.symbol.device)
    } else if (hit?.node) fit(hit.node.rect)
  })

  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || event.buttons || !view || !current) {
      tip.hidden = true
      return
    }
    const hit = target(event)
    canvas.style.cursor = hit?.net ? 'crosshair' : hit?.node ? 'zoom-in' : hit?.device ? 'pointer' : ''
    tip.hidden = !hit
    if (!hit) return
    tip.textContent = hit.net ? hit.net + '  ·  ' + current.signals[hit.net].level
      : hit.device ? hit.device.device.id + '  ·  ' + hit.device.device.type
        : hit.node!.part.title + '  ·  ' + hit.node!.mosCount + ' MOS'
    tip.style.left = clamp(event.offsetX + 14, 4, view.width - tip.offsetWidth - 4) + 'px'
    tip.style.top = (event.offsetY < 43 ? event.offsetY + 16 : event.offsetY - 34) + 'px'
  })
  canvas.addEventListener('pointerleave', () => { tip.hidden = true })
  minimap.addEventListener('click', event => {
    if (!view) return
    const board = layout.root.rect
    camera.focus(event.offsetX * board.width / minimap.clientWidth, event.offsetY * board.height / minimap.clientHeight, view.scale)
  })

  function track(net: Wire | null, point?: Point) {
    active = net
    anchor = point ?? (net ? layout.networks.get(net)!.terminals.find(t => t.symbol.device.id === selected)?.point : undefined)
    if (active && view && !point && !zoomAnchor(view)) fit(layout.networks.get(active)!.bounds, true)
    tip.hidden = true
    queue()
  }

  function stepTerminal(delta: number) {
    if (!active) return
    const terminals = layout.networks.get(active)!.terminals
    const index = terminals.findIndex(t => t.point === anchor)
    const next = index === -1 ? (delta > 0 ? 0 : terminals.length - 1) : (index + delta + terminals.length) % terminals.length
    const { point, symbol } = terminals[next]
    anchor = point
    camera.focus(point.x, point.y, 1.6)
    selectMos(symbol.device)
  }
  element('#cpu-net-prev').addEventListener('click', () => stepTerminal(-1))
  element('#cpu-net-next').addEventListener('click', () => stepTerminal(1))
  netFit.addEventListener('click', () => { if (active) fit(layout.networks.get(active)!.bounds, true) })

  function update(snapshot: ComputerSnapshot, pinned: ReadonlyMap<Wire, string>, device: Mos<Wire> | null) {
    current = snapshot
    probes = pinned
    selected = device?.id ?? null
    queue()
  }

  function locate(id: string, kind: LocationKind = 'auto') {
    const target = findComputerLocation(layout, id, kind)
    if (!target || !view) return null
    if (target.kind === 'wire') {
      const { x, y } = target.point
      camera.focus(x, y, 1.16)
      const pin = layout.networks.get(id)!.terminals.find(t => t.point === target.point)
      selectNet(id, target.point, pin?.symbol.device)
    } else if (target.kind === 'mos') {
      const { center, device } = target.device
      camera.focus(center.x, center.y, 1.55)
      selectMos(device)
    } else if (target.node === layout.root) camera.home()
    else fit(target.node.rect)
    return target.kind
  }

  function configure(circuit: ComputerCircuit) {
    layout = buildComputerLayout(circuit)
    count.textContent = layout.root.mosCount.toLocaleString('en-US') + ' MOS · ' + layout.networks.size.toLocaleString('en-US') + ' 个网络'
    anchor = undefined
    lastPath = ''
    queue()
  }

  count.textContent = layout.root.mosCount.toLocaleString('en-US') + ' MOS · ' + layout.networks.size.toLocaleString('en-US') + ' 个网络'
  return { update, locate, configure, track }
}
