import type { Snapshot } from './experiment'
import { blocks, cellFrames, modules, teachingLayout, type CircuitGeometry } from './layout'
import { cellNets, nets, type Mos, type Net } from './netlist'
import type { MosState, Signal } from './solver'

const svgNamespace = 'http://www.w3.org/2000/svg'

export function add<K extends keyof SVGElementTagNameMap>(
  parent: SVGElement, element: K, attrs: Record<string, string | number> = {}, content?: string,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(svgNamespace, element)
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value))
  if (content !== undefined) node.textContent = content
  parent.append(node)
  return node
}

const orientation = { left: '', right: 'scale(-1 1)', up: 'rotate(-90) scale(-1 1)', down: 'rotate(-90)' }

export const stateText: Record<MosState, string> = { on: '导通', off: '截止', unknown: '通断不定' }

export const sourceText: Record<Signal['source'], string> = {
  external: '外部驱动', driven: '电路驱动', charge: '保持电荷', floating: '悬空', uncertain: '不确定',
}

export function buildSchematic(svg: SVGSVGElement, selectNet: (net: Net) => void, selectMos: (mos: Mos) => void) {
  const world = add(svg, 'g', { id: 'circuit-world' })
  const frames = add(world, 'g', { class: 'frames', 'aria-hidden': 'true' })
  for (const { x, y, width, height, title } of modules) {
    add(frames, 'rect', { x, y, width, height, rx: 16, class: 'module-frame' })
    add(frames, 'text', { x: x + 22, y: y + 35, class: 'module-title' }, title)
  }
  for (const { x, y, width, height, title, formula } of blocks) {
    add(frames, 'rect', { x, y, width, height, rx: 9, class: 'peripheral-frame' })
    add(frames, 'text', { x: x + 15, y: y + 24, class: 'block-title' }, title)
    if (formula) add(frames, 'text', { x: x + width - 11, y: y + 23, 'text-anchor': 'end', class: 'formula' }, formula)
  }
  const cellValues = cellFrames.map(({ row, x, y, width, height }) => {
    add(frames, 'rect', { x, y, width, height, rx: 12, class: 'cell-frame' })
    add(frames, 'text', { x: x + 17, y: y + 28, class: 'block-title' }, `行 ${row} · 6T 单元`)
    const value = add(frames, 'g', { class: 'cell-value', transform: `translate(${x + width - 79} ${y + 11})` })
    add(value, 'rect', { width: 62, height: 26, rx: 6 })
    add(value, 'text', { x: 10, y: 18, class: 'cell-value-label' }, cellNets[row].q)
    const text = add(value, 'text', { x: 48, y: 19, 'text-anchor': 'middle', class: 'cell-value-bit' })
    return { row, value, text }
  })

  const parts = buildCircuitParts(world, nets, teachingLayout, selectNet, selectMos)

  function update(snapshot: Snapshot, probe: Net | null, selected: Mos | null) {
    parts.update(snapshot, probe, selected)
    for (const { row, value, text } of cellValues) {
      const level = String(snapshot.signals[cellNets[row].q].level)
      value.dataset.level = level
      text.textContent = level
    }
  }

  let detailVisible: boolean | undefined
  function setScale(scale: number) {
    const clamp = (value: number) => Math.min(1, Math.max(0, value))
    svg.style.setProperty('--detail', String(clamp((scale - 0.38) / 0.86)))
    svg.style.setProperty('--labels', String(clamp((scale - 0.98) / 0.5)))
    const visible = scale >= 0.58
    if (visible === detailVisible) return
    detailVisible = visible
    svg.dataset.detail = String(visible)
    parts.setDetail(visible)
  }

  return { world, update, setScale }
}

export function buildCircuitParts<N extends string>(
  world: SVGGElement, names: readonly N[], { traces, junctions, tags, devices }: CircuitGeometry<N>,
  selectNet: (net: N) => void, selectMos: (mos: Mos<N>) => void,
) {
  const wireLayer = add(world, 'g')
  const netsInView = names.map(net => {
    const paths = traces.filter(trace => trace.net === net)
    const group = add(wireLayer, 'g', { class: 'net', 'data-net': net, role: 'button' })
    for (const { path, overview } of paths) {
      const d = path.map(([x, y], index) => `${index ? 'L' : 'M'}${x} ${y}`).join(' ')
      const trace = add(group, 'g', { class: overview ? 'trace overview' : 'trace' })
      add(trace, 'path', { d, class: 'wire-halo' })
      add(trace, 'path', { d, class: 'wire-stroke' })
      add(trace, 'path', { d, class: 'wire-hit' })
    }
    for (const { at: [cx, cy], overview } of junctions.filter(item => item.net === net)) {
      add(group, 'circle', { cx, cy, r: 2.7, class: overview ? 'junction overview' : 'junction' })
    }
    const values = tags.filter(item => item.net === net).map(({ at: [x, y], overview }) => {
      const tag = add(group, 'g', { class: overview ? 'net-tag overview' : 'net-tag', transform: `translate(${x} ${y})` })
      const width = Math.max(31, (net.length + 2) * 6.7 + 10)
      add(tag, 'rect', { x: -width / 2, y: -9, width, height: 18, rx: 4 })
      return add(tag, 'text', { y: 3.7, 'text-anchor': 'middle' })
    })
    return { net, group, values, prominent: paths.some(trace => trace.overview) }
  })

  const deviceLayer = add(world, 'g')
  const deviceViews = devices.map(({ mos, at: [x, y], facing, label }) => {
    const group = add(deviceLayer, 'g', { class: 'mos', 'data-mos': mos.id, role: 'button' })
    const symbol = add(group, 'g', { class: 'mos-symbol', transform: `translate(${x} ${y}) ${orientation[facing]}` })
    add(symbol, 'rect', { x: -15, y: -14, width: 30, height: 28, rx: 5, class: 'mos-halo' })
    add(symbol, 'path', { d: 'M0 -20V-8 M0 8V20 M-8 -8V8', class: 'mos-leads' })
    add(symbol, 'path', { d: 'M0 -8V8', class: 'mos-channel' })
    if (mos.type === 'PMOS') {
      add(symbol, 'path', { d: 'M-24 0H-17', class: 'mos-leads' })
      add(symbol, 'circle', { cx: -12.5, cy: 0, r: 4.5, class: 'gate-bubble' })
    } else {
      add(symbol, 'path', { d: 'M-24 0H-8', class: 'mos-leads' })
    }
    for (const [cx, cy] of [[0, -20], [0, 20], [-24, 0]]) {
      add(symbol, 'circle', { cx, cy, r: 1.9, class: 'mos-pin' })
    }
    add(symbol, 'rect', { x: -24, y: -17, width: 41, height: 34, rx: 4, class: 'mos-hit' })
    add(group, 'text', { x: label.at[0], y: label.at[1], 'text-anchor': label.anchor ?? 'start', class: 'mos-label' }, label.text)
    return { mos, group }
  })

  function select(target: EventTarget | null) {
    if (!(target instanceof Element)) return
    const part = target.closest<SVGGElement>('[data-mos], [data-net]')
    if (!part) return
    const device = deviceViews.find(({ group }) => group === part)
    if (device) selectMos(device.mos)
    else selectNet(part.dataset.net as N)
  }

  world.addEventListener('click', event => select(event.target))
  world.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      select(event.target)
    }
  })

  function update(
    snapshot: { signals: Readonly<Record<N, Signal>>; mos: Readonly<Record<string, MosState>> },
    probe: N | null, selected: Mos<N> | null,
  ) {
    for (const { net, group, values } of netsInView) {
      const signal = snapshot.signals[net]
      const pinned = probe === net
      group.dataset.level = String(signal.level)
      group.dataset.source = signal.source
      group.dataset.pinned = String(pinned)
      group.setAttribute('aria-pressed', String(pinned))
      group.setAttribute('aria-label', `${net}，${signal.level}，${sourceText[signal.source]}`)
      for (const value of values) value.textContent = `${net} ${signal.level}`
    }
    for (const { mos, group } of deviceViews) {
      const state = snapshot.mos[mos.id]
      const picked = selected?.id === mos.id
      group.dataset.state = state
      group.dataset.selected = String(picked)
      group.setAttribute('aria-pressed', String(picked))
      group.setAttribute('aria-label', `${mos.id}，${mos.type}，${stateText[state]}`)
    }
  }

  function setDetail(visible: boolean) {
    for (const { group, prominent } of netsInView) group.setAttribute('tabindex', visible || prominent ? '0' : '-1')
    for (const { group } of deviceViews) group.setAttribute('tabindex', visible ? '0' : '-1')
  }

  return { update, setDetail }
}
