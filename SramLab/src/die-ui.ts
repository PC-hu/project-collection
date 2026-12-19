import { examplePrograms } from './assembler'
import { clockPhaseLabels, readBits } from './computer'
import { instructions } from './computer-netlist'
import type { ComputerSession, Example } from './computer-session'
import { layers, voltage } from './die-art'
import { buildDieLayout, contacts, envelope, type Contact, type DieBlock, type PlacedMos } from './die-layout'
import { mountDieView, type Angle, type DieHit, type DieScene } from './die-view'
import { element, selectProgram } from './lab-controls'
import { hexByte } from './memory-view'

const icons: Record<string, string> = {
  cube: 'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
  plan: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  stack: 'm2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  tag: 'M3 3h9l9 9-9 9-9-9zM7.5 7.5h.1v.1h-.1z',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  focus: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 9h6v6H9z',
  target: 'M2 12h5m10 0h5M12 2v5m0 10v5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
  pulse: 'M1 12h6l3-9 4 18 3-9h6',
  reset: 'M3 11a9 9 0 1 1 2 7M3 5v6h6',
  play: 'M6 3v18l14-9z',
  pause: 'M7 4h3v16H7zM15 4h3v16h-3z',
  next: 'M5 4v16l11-8zM19 4v16',
  eye: 'M2 12Q12-3 22 12 12 27 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  hidden: 'M3 3l18 18M8 6Q16 3 22 12l-3 4M5 8l-3 4q5 8 13 6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
}
function icon(name: string) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[name] +
    '"/></svg>'
  )
}

const sourceLabels = { external: '外部驱动', driven: '电路驱动', charge: '电荷保持', floating: '浮空', uncertain: '不确定' }
const mosLabels = { on: '导通', off: '截止', unknown: '状态不确定' }
const pinLabel = { gate: 'G', a: 'A', b: 'B' }
const descriptions = [
  '64 × 8 位。每个 ROM 位由一只 MOS 接到电源或地，连线随程序变化。',
  '16 × 8 位。选一个 6T 单元，沿字线、位线或反馈节点追踪。',
  '跟踪取指、译码以及驱动地址和数据总线的控制信号。',
  '8 个相连的位片。从 bit 3 的全加器观察送入 bit 4 的进位。',
  '观察主从锁存器如何在时钟边沿保存数据。',
  '从开关、时钟和 LED 的焊盘追踪片内连接。',
]
const entries = ['rom.row.0', 'ram', 'control', 'alu.b3.adder', 'acc.b0', 'led']
const entryLabels = ['查看 ROM 第 0 行', '进入 6T 单元', '查看硬布线控制', '进入全加器', '查看 A 的最低位', '查看 LED 锁存器']
const count = (n: number) => n.toLocaleString('en-US')
const button = (name: string) => element<HTMLButtonElement>('#die-' + name)
const node = (name: string) => element<HTMLElement>('#die-' + name)
const dropdown = (name: string) => element<HTMLSelectElement>('#die-' + name)
const pressed = (b: HTMLElement, on: boolean) => b.setAttribute('aria-pressed', String(on))

// Use the LED latch as the temporary mask, leaving all other RAM bytes alone.
// The CPU must read the requested byte back through the ordinary memory bus.
function memoryProgram(address: string, bit: number, action: string) {
  const read = ['LDA ' + address, 'STA 0xFF', 'HLT']
  if (action === 'read') return read.join('\n')
  const set = action === '1'
  const mask = set ? 1 << bit : 255 ^ (1 << bit)
  return ['LDI ' + mask, 'STA 0xFF', 'LDB 0xFF', 'LDA ' + address, set ? 'OR' : 'AND',
    'STA ' + address, ...read].join('\n')
}

export function mountDieLab(session: ComputerSession) {
  const { machine } = session
  const lab = node('lab')
  for (const glyph of lab.querySelectorAll<HTMLElement>('[data-glyph]')) glyph.innerHTML = icon(glyph.dataset.glyph!)
  const scene: DieScene = {
    layout: buildDieLayout(machine.circuit), state: machine.snapshot,
    visible: layers.map(() => true), tags: true, live: false, region: 1,
  }
  const view = mountDieView(scene, pick)
  const addr = dropdown('address'), bit = dropdown('bit')
  const program = dropdown('program'), input = element<HTMLInputElement>('#die-input')
  const frame = dropdown('frame'), search = element<HTMLInputElement>('#die-search')
  const inspect = node('inspect')
  let pin: Contact | undefined
  let angle: Angle = 'iso'
  let timer: number | undefined
  let running = false
  let phaseKey = ''
  const rowNumber = () => Number(addr.value)
  const bitNumber = () => Number(bit.value)
  const cellId = () => 'ram.cell.' + rowNumber() + '.' + bitNumber()
  const activeMos = () => scene.device ? scene.layout.devices.get(scene.device) : undefined
  const activeBlock = () => scene.block ? scene.layout.blocks.get(scene.block) : undefined
  const activeRoute = () => scene.net ? scene.layout.routes.get(scene.net) : undefined
  const region = () => scene.layout.regions[scene.region]

  for (const [i] of machine.circuit.memory.ram.cells.entries()) addr.add(new Option('0x' + hexByte(128 + i), String(i)))
  for (const [i] of machine.circuit.memory.ram.columns.entries()) bit.add(new Option('bit ' + i, String(i)))
  for (const [id, example] of Object.entries(examplePrograms)) program.add(new Option(example.title, id))

  function setAngle(next: Angle, immediate = false) {
    angle = next
    for (const b of lab.querySelectorAll<HTMLButtonElement>('[data-angle]')) pressed(b, b.dataset.angle === next)
    view.setAngle(next, immediate)
  }
  for (const b of lab.querySelectorAll<HTMLButtonElement>('[data-angle]')) {
    b.onclick = () => setAngle(b.dataset.angle as Angle)
  }
  function updateLayers() {
    for (const [i, b] of layerButtons.entries()) {
      pressed(b, scene.visible[i])
      b.querySelector('i')!.innerHTML = icon(scene.visible[i] ? 'eye' : 'hidden')
    }
    view.draw()
  }
  const layerButtons = layers.map(([name, code, color], i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'die-layer'
    b.innerHTML = '<svg viewBox="0 0 24 20" aria-hidden="true"><path fill="' + color +
      '" d="m1 10 11-6 11 6-11 6Z"/><path fill="none" stroke="' + color +
      '" d="m1 13 11 6 11-6"/></svg>' + name + '<small>' + code + '</small><i data-glyph="eye"></i>'
    b.onclick = () => {
      scene.visible[i] = !scene.visible[i]
      updateLayers()
    }
    node('layer-list').prepend(b)
    return b
  })
  button('all').onclick = () => {
    scene.visible.fill(true)
    updateLayers()
  }
  button('tags').onclick = () => {
    scene.tags = !scene.tags
    pressed(button('tags'), scene.tags)
    view.draw()
  }
  button('live').onclick = () => {
    scene.live = !scene.live
    pressed(button('live'), scene.live)
    updateTrace()
    view.draw()
  }

  function focusSelection(wholeRoute = false) {
    const mos = activeMos(), route = activeRoute()
    if (angle === 'split' && !wholeRoute) setAngle('plan', true)
    if (!scene.visible.some(Boolean)) {
      scene.visible.fill(true)
      updateLayers()
    }
    if (route && (wholeRoute || !mos)) view.focus(route.bounds)
    else if (mos) view.focus(envelope([mos], 21, 24))
    else view.focus(activeBlock()?.bounds ?? region().bounds)
  }

  function resetSelection() {
    pin = undefined
    scene.net = scene.device = scene.block = undefined
  }
  function locateBlock(block: DieBlock) {
    const index = scene.layout.regions.findIndex(r => r.devices.includes(block.devices[0]))
    if (index >= 0) scene.region = index
    scene.block = block.part.id
    const cell = /^ram\.cell\.(\d+)\.(\d+)$/.exec(scene.block)
    if (cell) {
      addr.value = cell[1]
      bit.value = cell[2]
    }
  }
  function selectBlock(id: string) {
    const block = scene.layout.blocks.get(id)
    if (!block) return
    resetSelection()
    locateBlock(block)
    showSelection()
    focusSelection()
  }
  function chooseMos(mos: PlacedMos, contact?: Contact) {
    locateBlock(mos.block)
    scene.device = mos.device.id
    pin = contact
    scene.net = pin ? mos.device[pin] : undefined
  }
  function pick(hit: DieHit, zoom = hit.kind === 'region') {
    resetSelection()
    if (hit.kind === 'region') scene.region = hit.index
    else if (hit.kind === 'device') chooseMos(scene.layout.devices.get(hit.id)!, hit.pin)
    else scene.net = hit.id
    showSelection()
    if (zoom) focusSelection()
  }
  function overview() {
    resetSelection()
    showSelection()
    view.home()
  }
  button('overview').onclick = overview
  button('home').addEventListener('click', () => {
    resetSelection()
    showSelection()
  })
  button('focus').onclick = () => focusSelection()
  function showCell() { selectBlock(cellId()) }
  addr.onchange = bit.onchange = showCell
  button('locate-cell').onclick = button('cell').onclick = showCell
  button('adder').onclick = () => selectBlock('alu.b3.adder')
  button('carry').onclick = () => pick({ kind: 'net', id: machine.circuit.alu.carry[4] }, true)

  type Match = (Exclude<DieHit, {kind:'region'}> | {kind:'block'; id:string}) & { title: string }
  function matches() {
    const q = search.value.trim().toLowerCase()
    const found: Match[] = []
    const { routes, devices, blocks } = scene.layout
    for (const id of routes.keys()) if (id.toLowerCase().includes(q)) found.push({kind:'net', id, title:'网络'})
    for (const id of devices.keys()) if (id.toLowerCase().includes(q)) found.push({kind:'device', id, title:'MOS'})
    for (const [id, b] of blocks) {
      if (b.devices.length && (id.toLowerCase().includes(q) || b.part.title.toLowerCase().includes(q))) {
        found.push({kind:'block', id, title:b.part.title})
      }
    }
    const rank = (id: string) => id === search.value.trim() ? 0 : id.toLowerCase() === q ? 1 :
      id.toLowerCase().startsWith(q) ? 2 : 3
    return found.sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 16)
  }
  search.oninput = () => {
    node('find-error').hidden = true
    const choices = search.value.trim() ? matches() : []
    node('matches').replaceChildren(...choices.map(({id,title}) => new Option(title, id)))
  }
  element<HTMLFormElement>('#die-find').onsubmit = event => {
    event.preventDefault()
    const hit = search.value.trim() ? matches()[0] : undefined
    node('find-error').hidden = !!hit
    if (!hit) {
      node('find-error').textContent = '没有匹配项。试试 ALU.C4 或 R0C0_A_Q。'
      return
    }
    search.value = hit.id
    if (hit.kind === 'block') selectBlock(hit.id)
    else pick(hit, true)
  }

  function endpointIndex() {
    return activeRoute()?.ends.findIndex(end => end.mos.device.id === scene.device && end.pin === pin) ?? -1
  }
  function follow(direction: number) {
    const ends = activeRoute()?.ends
    if (!ends?.length) return
    const current = endpointIndex()
    const i = current < 0 ? (direction > 0 ? 0 : ends.length - 1) : (current + direction + ends.length) % ends.length
    const end = ends[i]
    chooseMos(end.mos, end.pin)
    showSelection()
    focusSelection()
  }
  button('prev-end').onclick = () => follow(-1)
  button('next-end').onclick = () => follow(1)

  function upLink(text: string, action: () => void) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'die-parent'
    b.innerHTML = icon('back')
    b.append(text)
    b.onclick = action
    inspect.append(b)
  }

  function showHierarchy(block?: DieBlock) {
    const choices = document.createElement('select')
    choices.setAttribute('aria-label', '进入下级模块或晶体管')
    choices.add(new Option('下钻到模块或 MOS…', ''))
    if (block) {
      const parent = block.parent
      if (parent && parent.part.id !== 'computer') upLink(parent.part.title, () => selectBlock(parent.part.id))
      else upLink(region().name, () => pick({kind:'region', index:scene.region}))
      for (const child of block.part.children) {
        if (scene.layout.blocks.get(child.id)?.devices.length) {
          choices.add(new Option(child.title + ' · ' + child.id, 'b' + child.id))
        }
      }
      for (const d of block.part.devices) choices.add(new Option(d.type + ' · ' + d.id, 'm' + d.id))
    } else {
      for (const b of region().blocks) choices.add(new Option(b.part.title, 'b' + b.part.id))
    }
    choices.onchange = () => {
      const id = choices.value.slice(1)
      if (choices.value.startsWith('m')) pick({kind:'device', id}, true)
      else if (id) selectBlock(id)
    }
    if (choices.length > 1) inspect.append(choices)
  }

  function showPins(mos: PlacedMos) {
    upLink(mos.block.part.title + ' · ' + mos.block.part.id, () => selectBlock(mos.block.part.id))
    for (const key of contacts) {
      const b = document.createElement('button')
      b.className = 'die-pin'
      b.type = 'button'
      b.title = (key === 'gate' ? '栅极' : '沟道端 ' + pinLabel[key]) + ' · ' + mos.device[key]
      pressed(b, pin === key)
      const name = document.createElement('span')
      name.textContent = mos.device[key]
      const value = document.createElement('b')
      value.dataset.pinLevel = key
      b.append(pinLabel[key], name, value)
      b.onclick = () => {
        chooseMos(mos, pin === key ? undefined : key)
        showSelection()
      }
      inspect.append(b)
    }
  }

  function showSelection() {
    const mos = activeMos(), route = activeRoute(), block = activeBlock()
    const visit = button('visit')
    const name = node('name')
    const desc = node('desc')
    inspect.replaceChildren()
    if (mos) {
      name.textContent = mos.device.id
      showPins(mos)
    } else if (route) {
      name.textContent = route.net
      desc.textContent = count(route.ends.length) + ' 个器件引脚 · ' + route.pads.length + ' 个焊盘 · ' +
        count(route.vias.length) + ' 个过孔'
    } else {
      name.textContent = block?.part.title ?? region().name
      desc.textContent = block ? block.part.id + ' · ' + count(block.devices.length) + ' MOS'
        : count(region().devices.length) + ' MOS · ' + descriptions[scene.region]
      showHierarchy(block)
    }
    node('wire').hidden = !route
    if (route) {
      const i = endpointIndex()
      node('end-index').textContent = (i < 0 ? '引脚' : '引脚 ' + (i + 1) + ' /') + ' ' + count(route.ends.length)
      button('prev-end').disabled = button('next-end').disabled = !route.ends.length || (route.ends.length === 1 && i === 0)
    }
    button('cut').hidden = !mos || !pin || !!session.open
    const isCell = block?.part.id.startsWith('ram.cell.')
    visit.textContent = route ? (mos ? '查看整条走线' : '定位首个引脚') : mos ? '追踪栅极' :
      block ? (isCell ? '查看访问管' : '查看首个 MOS') : entryLabels[scene.region]
    visit.disabled = !!route && !mos && !route.ends.length
    visit.insertAdjacentHTML('beforeend', icon('arrow'))
    visit.onclick = () => {
      if (route) {
        if (mos) focusSelection(true)
        else follow(1)
      } else if (mos) {
        chooseMos(mos, 'gate')
        showSelection()
        focusSelection(true)
      } else if (block) {
        const id = isCell ? machine.circuit.memory.ram.cells[rowNumber()][bitNumber()].mos.A_Q : block.devices[0].device.id
        pick({ kind:'device', id, pin: 'gate' }, true)
      } else if (scene.region === 1) showCell()
      else selectBlock(entries[scene.region])
    }
    render()
  }

  function updateTrace() {
    const mos = activeMos()
    const s = scene.state
    const trace = node('trace')
    trace.hidden = !scene.live && !scene.net
    trace.replaceChildren()
    if (mos) {
      node('desc').textContent = mos.device.type + ' · ' + mosLabels[s.mos[mos.device.id]] + ' · ' + region().label
      for (const el of inspect.querySelectorAll<HTMLElement>('[data-pin-level]')) {
        const net = mos.device[el.dataset.pinLevel as Contact]
        const level = s.signals[net].level
        el.textContent = String(level)
        el.style.color = voltage(level)
      }
    }
    if (scene.net) {
      const signal = s.signals[scene.net]
      node('wire-name').textContent = scene.net + ' = ' + signal.level + ' · ' + sourceLabels[signal.source]
      node('wire-name').style.color = voltage(signal.level)
      trace.append('━ ' + scene.net + ' = ' + signal.level)
    }
    if (scene.live) {
      for (const level of [1, 0, 'Z', 'X'] as const) {
        const label = document.createElement('span')
        label.textContent = String(level) + (level === 'Z' ? ' 浮空' : level === 'X' ? ' 未知' : '')
        label.style.color = voltage(level)
        trace.append(label)
      }
    }
  }

  function changeContact(cut: boolean) {
    pause()
    const fault = cut && scene.device && pin ? { id:scene.device, pin } : undefined
    const target = fault ?? session.open
    session.setOpen(fault)
    resume()
    if (target) pick({ kind:'device', id: target.id, pin: target.pin }, true)
  }
  button('cut').onclick = () => changeContact(true)
  button('repair').onclick = () => changeContact(false)

  const probes = ['WL', 'BL', 'BLB', 'Q', 'QB'].map(label => {
    const b = document.createElement('button')
    b.type = 'button'
    const value = document.createElement('b')
    b.append(label, value)
    b.onclick = () => pick({ kind:'net', id:b.title }, true)
    node('signals').append(b)
    return { b, value }
  })
  function updateProbes() {
    const { ram } = machine.circuit.memory
    const col = ram.columns[bitNumber()], cell = ram.cells[rowNumber()][bitNumber()]
    const nets = [ram.word[rowNumber()], col.bl, col.blb, cell.q, cell.qb]
    probes.forEach(({b, value}, i) => {
      b.title = nets[i]
      const level = scene.state.signals[nets[i]].level
      value.textContent = String(level)
      value.style.color = voltage(level)
      pressed(b, scene.net === b.title)
    })
  }
  for (const b of lab.querySelectorAll<HTMLButtonElement>('[data-die-op]')) {
    b.onclick = () => {
      pause()
      const address = '0x' + hexByte(128 + rowNumber())
      const action = b.dataset.dieOp!
      const title = address + ' · ' + (action === 'read' ? '读取' : 'bit ' + bitNumber() + ' 写 ' + action)
      session.load(memoryProgram(address, bitNumber(), action), null, title)
      resume()
      showCell()
      play()
    }
  }

  const registers = (['PC', 'IR', 'A', 'B', 'LED'] as const).map(key => {
    const box = document.createElement('div')
    const value = document.createElement('b')
    box.append(key, value)
    node('registers').append(box)
    return { key, value }
  })

  function updateClock() {
    const frames = machine.lastClock?.frames ?? []
    const key = 'current,' + frames.map(f => f.phase).join(',')
    if (key !== phaseKey) {
      phaseKey = key
      frame.replaceChildren(new Option('当前状态', ''))
      frames.forEach((f, i) => frame.add(new Option(clockPhaseLabels[f.phase], String(i))))
    }
    frame.disabled = running || !frames.length
    const past = frame.value === '' ? undefined : frames[Number(frame.value)]
    const s = scene.state = past?.snapshot ?? machine.snapshot
    const { halted, failure } = machine.snapshot
    const status = past ? '回看' : failure ? '未收敛' : halted ? '停机' : running ? '运行中' : '暂停'
    node('status').textContent = status + ' · ' + session.loaded.title
    node('phase').textContent = '#' + s.cycle + ' · T' + (s.step ?? '?')
    for (const {key, value} of registers) {
      const n = readBits(s.signals, machine.circuit.registers[key])
      value.textContent = n === null ? '??' : hexByte(n)
      value.title = n === null ? '电平不确定' : (key === 'IR' ? instructions[n] ?? '未知指令' : String(n))
    }
    const result = node('result')
    result.textContent = past ? '正在回看最近一拍，单步从当前状态继续。' :
      failure ? '电路未收敛 · ' + failure : session.result(s)
    result.hidden = !result.textContent
    const playButton = button('play')
    playButton.disabled = !running && (halted || !!failure)
    if (playButton.dataset.running !== String(running)) {
      playButton.dataset.running = String(running)
      playButton.innerHTML = running ? icon('pause') + '暂停' : icon('play') + '运行'
    }
    button('next').disabled = button('instruction').disabled = running || halted || !!failure
  }

  function render() {
    updateClock()
    updateTrace()
    updateProbes()
    view.draw()
  }

  function pause() {
    window.clearTimeout(timer)
    timer = undefined
    running = false
  }
  function play() {
    if (running || machine.snapshot.halted || machine.snapshot.failure) return
    frame.value = ''
    running = true
    function tick() {
      if (!running) return
      const s = machine.tick()
      if (s.halted || s.failure) pause()
      render()
      if (running) timer = window.setTimeout(tick, 22)
    }
    tick()
  }
  button('play').onclick = () => {
    if (!running) play()
    else {
      pause()
      render()
    }
  }
  function step(byInstruction: boolean) {
    pause()
    frame.value = ''
    if (byInstruction) machine.stepInstruction()
    else machine.tick()
    render()
  }
  button('next').onclick = () => step(false)
  button('instruction').onclick = () => step(true)
  frame.onchange = render
  button('reset').onclick = () => {
    pause()
    machine.reset()
    render()
  }

  program.onchange = () => {
    const example = examplePrograms[program.value as Example]
    input.value = String(example && 'input' in example ? example.input : session.input)
  }
  element<HTMLFormElement>('#die-loader').onsubmit = event => {
    event.preventDefault()
    pause()
    const example = program.value as Example | ''
    if (example) session.load(examplePrograms[example].source, example)
    else machine.reset()
    session.setSwitches(input.valueAsNumber)
    resume()
  }

  function resume() {
    pause()
    if (scene.layout.circuit !== machine.circuit) {
      scene.layout = buildDieLayout(machine.circuit)
      if (scene.device) {
        const m = activeMos()
        if (m) chooseMos(m, pin)
        else resetSelection()
      } else if (scene.net && !activeRoute()) resetSelection()
    }
    const { devices, routes } = scene.layout
    node('subtitle').textContent = count(devices.size) + ' MOS · ' + count(routes.size) + ' NETS'
    selectProgram(program, session.loaded)
    input.value = String(session.input)
    frame.value = ''
    node('fault').hidden = !session.open
    if (session.open) node('fault-name').textContent = '断开 · ' + session.open.id + ' / ' + pinLabel[session.open.pin]
    showSelection()
  }
  updateLayers()
  return { pause, resume }
}
