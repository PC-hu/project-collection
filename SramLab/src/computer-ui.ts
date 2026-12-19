import { examplePrograms } from './assembler'
import type { Wire } from './circuit-parts'
import { clockPhaseLabels, readBits, type ComputerSnapshot } from './computer'
import { bindClockTrace } from './clock-trace-view'
import { bindComputerFullscreen } from './computer-fullscreen'
import type { LocationKind, Point } from './computer-layout'
import { bindComputerMap } from './computer-map'
import { instructions } from './computer-netlist'
import type { ComputerSession, Example } from './computer-session'
import { element, selectProgram } from './lab-controls'
import { hexByte } from './memory-view'
import { type Mos } from './netlist'
import { sourceText, stateText } from './schematic'

const byte = (value: number | null) => value === null ? '—' : '0x' + hexByte(value)
const locationMessages = { wire: '已固定信号', mos: '已选中晶体管', part: '已定位电路块' }
const probeColors = ['#ffe04a', '#ff84d7', '#67f3ff', '#ffa256', '#cc9bff', '#c0ff65', '#ff8687', '#edfaff']

// When space is tight only the middle name may be abbreviated. Keep the
// pin letter and the sampled level visible even in landscape on a phone.
function netLabel(net: Wire) {
  const label = document.createElement('span')
  label.className = 'cpu-net-name'
  label.textContent = net
  return label
}

export function mountComputerLab(session: ComputerSession) {
  const { machine } = session
  let shownCircuit = machine.circuit
  let shownProgram = session.loaded
  const { pins, registers, memory, control, alu } = machine.circuit
  const phase = element<HTMLElement>('#cpu-phase')
  const status = element('#cpu-status')
  const clockLabel = element('#cpu-cycle')
  const stepLabel = element('#cpu-step-label')
  const phaseHint = element('#cpu-phase-hint')
  const failure = element<HTMLElement>('#cpu-failure')
  const switches = element('#cpu-switches')
  const switchValue = element('#cpu-switch-value')
  const leds = element('#cpu-leds')
  const ledValue = element('#cpu-led-value')
  const runButton = element<HTMLButtonElement>('#cpu-run')
  const clockButton = element<HTMLButtonElement>('#cpu-clock')
  const instructionButton = element<HTMLButtonElement>('#cpu-instruction')
  const registerLabels = [...document.querySelectorAll<HTMLElement>('[data-register]')]
  const addressDisplay = element('#cpu-address')
  const dataDisplay = element('#cpu-data')
  const probesPanel = element('#cpu-probes')
  const emptyProbes = element<HTMLElement>('#cpu-no-probes')
  const devicePanel = element<HTMLElement>('#cpu-device')
  const deviceId = element<HTMLElement>('#cpu-device-id')
  const deviceState = element<HTMLElement>('#cpu-device-state')
  const devicePins = [...document.querySelectorAll<HTMLButtonElement>('#cpu-device-pins button')]
  const track = element<HTMLElement>('#cpu-track')
  const trackNet = element<HTMLElement>('#cpu-track-net')
  const guide = element<HTMLElement>('#cpu-map-guide')
  const source = element<HTMLTextAreaElement>('#cpu-source')
  const examples = element<HTMLSelectElement>('#cpu-example')
  const exampleHint = element<HTMLElement>('#cpu-example-hint')
  const tryButton = element<HTMLButtonElement>('#cpu-try')
  const mathResult = element<HTMLOutputElement>('#cpu-math-result')
  const listing = element('#cpu-listing')
  const message = element<HTMLElement>('#cpu-assembly-status')
  const location = element<HTMLInputElement>('#cpu-location')
  const locationKind = element<HTMLSelectElement>('#cpu-location-kind')
  const locationResult = element<HTMLOutputElement>('#cpu-location-result')
  const probes = new Map<Wire, string>()
  let activeNet: Wire | null = null
  let selectedDevice: Mos<Wire> | null = null
  let history: ComputerSnapshot[] = [machine.snapshot]
  let running: false | 'clock' | 'trial' = false
  let timer: number | undefined

  const canvas = element<HTMLCanvasElement>('#cpu-map')
  const fullscreen = bindComputerFullscreen(canvas)
  const map = bindComputerMap(canvas, machine.circuit, {
    minus: element<HTMLButtonElement>('#cpu-zoom-out'),
    plus: element<HTMLButtonElement>('#cpu-zoom-in'),
    home: element<HTMLButtonElement>('#cpu-zoom-home'),
    readout: element<HTMLOutputElement>('#cpu-zoom-level'),
  }, pin, device => {
    selectedDevice = device
    locationResult.textContent = ''
    render()
  })

  const traceView = bindClockTrace(() => {
    stop()
    render()
  })

  function pin(net: Wire, point?: Point, device?: Mos<Wire>) {
    locationResult.textContent = ''
    if (device) selectedDevice = device
    else if (selectedDevice && ![selectedDevice.gate, selectedDevice.a, selectedDevice.b].includes(net)) selectedDevice = null
    if (!probes.has(net)) {
      const used = new Set(probes.values())
      const color = probeColors.find(c => !used.has(c)) ?? probeColors[probes.size % probeColors.length]
      probes.set(net, color)
    }
    activeNet = net
    map.track(net, point)
    render()
  }

  function removeProbe(net: Wire) {
    locationResult.textContent = ''
    probes.delete(net)
    if (net === activeNet) {
      activeNet = [...probes.keys()].at(-1) ?? null
      map.track(activeNet)
    }
    render()
  }

  element('#cpu-net-remove').addEventListener('click', () => { if (activeNet) removeProbe(activeNet) })
  for (const key of devicePins) {
    key.addEventListener('click', () => { if (key.dataset.net) pin(key.dataset.net) })
  }
  for (const key of document.querySelectorAll<HTMLButtonElement>('.cpu-places [data-part]')) {
    key.addEventListener('click', () => {
      map.locate(key.dataset.part!, 'part')
      locationResult.textContent = ''
    })
  }

  function makeButtons(parent: Element, wires: readonly Wire[], action: (wire: Wire, bit: number) => void, input = false) {
    return [...wires].reverse().map((net, index) => {
      const bit = wires.length - 1 - index
      const key = document.createElement('button')
      key.type = 'button'
      key.dataset.net = net
      const name = document.createElement('span')
      name.textContent = input ? String(bit) : net
      const value = document.createElement('b')
      value.className = 'signal-bit'
      key.append(name, value)
      parent.append(key)
      key.addEventListener('click', () => action(net, bit))
      return { key, net, value, bit, input }
    })
  }

  const signalButtons = [
    ...makeButtons(element('#cpu-address-pins'), memory.pins.address, net => pin(net)),
    ...makeButtons(element('#cpu-data-pins'), memory.pins.data, net => pin(net)),
    ...makeButtons(switches, pins.switches, (_net, bit) => {
      traceView.live()
      record(session.setSwitches(session.input ^ (1 << bit)))
      render()
    }, true),
  ]
  const ledViews = [...registers.LED].reverse().map((net, index) => {
    const cell = document.createElement('span')
    const lamp = document.createElement('i')
    const value = document.createElement('b')
    cell.dataset.net = net
    cell.append(lamp, String(7 - index) + ' ', value)
    leds.append(cell)
    return { cell, net, value }
  })

  function record(snapshot: ComputerSnapshot) {
    if (history.at(-1)?.cycle === snapshot.cycle) history[history.length - 1] = snapshot
    else history.push(snapshot)
    if (history.length > 12) history.shift()
  }

  function recordClock(s: ComputerSnapshot) {
    record(s)
    if (machine.lastClock) traceView.record(machine.lastClock)
  }

  function renderProbes(s: ComputerSnapshot) {
    const active = document.activeElement
    const focused = active instanceof HTMLButtonElement && probesPanel.contains(active) ? active : null
    track.hidden = !activeNet
    guide.hidden = !!activeNet
    if (activeNet) {
      track.style.setProperty('--probe', probes.get(activeNet)!)
      trackNet.replaceChildren(netLabel(activeNet), ' · ' + s.signals[activeNet].level)
      trackNet.title = activeNet + ' · ' + sourceText[s.signals[activeNet].source]
    }
    emptyProbes.hidden = probes.size > 0
    probesPanel.replaceChildren(...[...probes].map(([net, color]) => {
      const signal = s.signals[net]
      const item = document.createElement('li')
      item.dataset.net = net
      item.dataset.level = String(signal.level)
      const heading = document.createElement('div')
      item.style.setProperty('--probe', color)
      const value = document.createElement('button')
      value.type = 'button'
      value.dataset.trackNet = net
      value.setAttribute('aria-pressed', String(net === activeNet))
      value.title = '追踪 ' + net
      value.addEventListener('click', () => pin(net))
      const clear = document.createElement('button')
      clear.type = 'button'
      clear.className = 'text-button'
      clear.textContent = '移除'
      clear.dataset.removeNet = net
      clear.setAttribute('aria-label', '移除探针 ' + net)
      clear.addEventListener('click', () => removeProbe(net))
      value.textContent = `${net} · ${signal.level}`
      heading.append(value, clear)
      const series = document.createElement('div')
      series.className = 'computer-trace'
      for (const sample of history) {
        const point = document.createElement('span')
        const level = sample.signals[net].level
        point.dataset.level = String(level)
        point.textContent = String(level)
        point.title = `时钟 ${sample.cycle} · ${sourceText[sample.signals[net].source]}`
        series.append(point)
      }
      item.append(heading, series)
      return item
    }))
    if (focused) [...probesPanel.querySelectorAll('button')].find(button =>
      button.dataset.removeNet === focused.dataset.removeNet && button.dataset.trackNet === focused.dataset.trackNet
    )?.focus({ preventScroll: true })
  }

  function render() {
    const live = machine.snapshot
    const frame = traceView.frame
    const s = frame?.snapshot ?? live
    const level = (net: Wire) => s.signals[net].level
    const read = (nets: readonly Wire[]) => readBits(s.signals, nets)
    const address = read(memory.pins.address)
    const data = read(memory.pins.data)
    const opcode = read(registers.IR)
    const op = opcode === null ? '' : instructions[opcode & 15]
    const step = s.step
    phase.dataset.cycle = String(live.cycle)
    phase.dataset.step = String(live.step)
    phase.dataset.halted = String(live.halted)
    phase.dataset.viewPhase = frame?.phase ?? 'live'
    clockLabel.textContent = frame ? `当前时钟 ${live.cycle}` : `时钟 ${live.cycle}`
    status.textContent = frame ? `回看时钟 ${s.cycle}` : s.failure ? '电路未收敛' : s.halted ? '已停机' : running ? '运行中' : '暂停'
    stepLabel.textContent = s.halted ? `HLT · ${session.loaded.math?.title ?? '保持'}` : step === 0 ? 'T0 · 取操作码'
      : step === 1 ? 'T1 · 取操作数' : step === 2 ? `T2 · 译码 ${op}`
        : step === 3 ? `T3 · 执行 ${op}` : 'SC 不确定'
    phaseHint.textContent = frame ? clockPhaseLabels[frame.phase] : s.halted ? '复位从 0x00 重新取指，保留 SRAM。'
      : level(control.writeLed) === 1 ? `LED 在下一时钟沿锁存 ${byte(data)}。`
        : level(control.writeRam) === 1 ? `SRAM ${byte(address)} 在下一时钟沿写入 ${byte(data)}。`
          : level(control.loadZ) === 1 ? `ALU 结果 ${byte(read(alu.result))} 等待写回 A。`
            : level(control.jumpPc) === 1 ? `下一时钟沿从操作数更新 PC。`
              : level(control.read) === 1 ? `读取 ${byte(address)} → ${byte(data)}`
                : '等待下一时钟沿。'
    failure.hidden = s.failure === null
    failure.textContent = s.failure ? `${s.failure} · ${s.unstable.slice(0, 7).join('、')}` : ''
    runButton.textContent = running ? '暂停' : '运行'
    runButton.disabled = live.halted || !!live.failure
    clockButton.disabled = instructionButton.disabled = !!running || live.halted || !!live.failure
    addressDisplay.textContent = byte(address)
    dataDisplay.textContent = byte(data)
    switchValue.textContent = byte(readBits(live.signals, pins.switches))
    ledValue.textContent = byte(read(registers.LED))
    mathResult.textContent = session.open ? '版图断路 · ' + session.open.id + ' / ' + session.open.pin
      : frame ? '' : session.result(s)
    mathResult.hidden = !mathResult.textContent

    for (const entry of registerLabels) {
      const name = entry.dataset.register as keyof typeof registers
      const value = read(registers[name])
      entry.textContent = value === null ? 'X' : registers[name].length === 8 ? byte(value) : String(value)
    }
    for (const { key, net, bit, value, input } of signalButtons) {
      const state = input ? live.signals[net].level : level(net)
      key.dataset.level = String(state)
      if (!input) key.style.setProperty('--probe', probes.get(net) ?? '')
      key.setAttribute('aria-label', input ? `开关 bit ${bit}` : `${net} 电平 ${state}`)
      key.setAttribute('aria-pressed', String(input ? state === 1 : probes.has(net)))
      value.textContent = String(state)
    }
    for (const { cell, net, value } of ledViews) {
      cell.dataset.level = String(level(net))
      value.textContent = String(level(net))
    }
    renderProbes(s)
    traceView.render(new Set(probes.keys()))
    devicePanel.hidden = !selectedDevice
    if (selectedDevice) {
      const { id, type } = selectedDevice
      const state = s.mos[id]
      deviceId.textContent = deviceId.title = id
      deviceState.textContent = `${type} · ${stateText[state]}`
      deviceState.dataset.state = state
      for (const key of devicePins) {
        const pin = key.dataset.pin as 'gate' | 'a' | 'b'
        const net = selectedDevice[pin]
        key.dataset.net = net
        key.dataset.level = String(level(net))
        const name = pin === 'gate' ? '栅极 G' : pin.toUpperCase()
        key.replaceChildren(name + ' ', netLabel(net), '=' + level(net))
        key.setAttribute('aria-pressed', String(activeNet === net))
        key.style.setProperty('--probe', probes.get(net) ?? '')
        key.title = '追踪 ' + net
      }
    }
    map.update(s, probes, selectedDevice)
  }

  function stop() {
    window.clearTimeout(timer)
    timer = undefined
    running = false
  }

  function tick() {
    traceView.live()
    // Trials repaint once per instruction but retain all four physical clock traces.
    if (running === 'trial') machine.stepInstruction(recordClock)
    else recordClock(machine.tick())
    const s = machine.snapshot
    if (s.halted || s.failure) stop()
    render()
    if (running) timer = window.setTimeout(tick, running === 'trial' ? 0 : 110)
  }

  function loadListing() {
    const { assembly: result, title } = session.loaded
    element('#cpu-listing-title').textContent = `机器码 · ${title}`
    listing.textContent = result.listing.map(entry => `${hexByte(entry.address)}  ${hexByte(entry.opcode)} ${hexByte(entry.value)}  ${entry.mnemonic}`).join('\n')
    listing.scrollTop = 0
    message.dataset.error = 'false'
    message.textContent = `已装入 ${result.listing.length} 条指令 · 64 B ROM`
  }

  for (const [id, example] of Object.entries(examplePrograms)) {
    examples.add(new Option(example.title, id))
  }
  // A draft may outlive a ROM change made in the die view.
  let editorProgram: Pick<typeof shownProgram, 'example' | 'source'> = shownProgram
  function editorExample() {
    return examples.value ? examples.value as Example : editorProgram.example
  }
  function syncEditor(keepDraft = false) {
    if (keepDraft) {
      const example = editorExample()
      editorProgram = { example, source: source.value }
      const presetId = example && examplePrograms[example].source === source.value ? example : null
      selectProgram(examples, { presetId, title: '未装入草稿' })
    } else {
      editorProgram = shownProgram
      selectProgram(examples, shownProgram)
      source.value = shownProgram.source
    }
    updateExampleHint()
  }
  syncEditor()
  loadListing()
  clockButton.addEventListener('click', tick)
  instructionButton.addEventListener('click', () => {
    traceView.live()
    machine.stepInstruction(recordClock)
    render()
  })
  runButton.addEventListener('click', () => {
    if (running) {
      stop()
      render()
    } else {
      running = 'clock'
      tick()
    }
  })
  element('#cpu-reset').addEventListener('click', () => {
    stop()
    traceView.reset()
    history = [machine.reset()]
    render()
  })
  element('#cpu-clear-device').addEventListener('click', () => {
    selectedDevice = null
    render()
  })
  element<HTMLFormElement>('#cpu-locate').addEventListener('submit', event => {
    event.preventDefault()
    const id = location.value.trim()
    const result = map.locate(id, locationKind.value as LocationKind)
    locationResult.dataset.kind = result ?? 'missing'
    locationResult.textContent = result ? `${locationMessages[result]} ${id}` : `找不到 ${id || '器件或网络'}`
    if (result) canvas.focus({ preventScroll: true })
  })

  function selectedExample() {
    return examples.value ? examplePrograms[examples.value as Example] : undefined
  }

  function updateExampleHint() {
    const example = selectedExample()
    const preset = !!example && 'input' in example && source.value === example.source
    tryButton.hidden = exampleHint.hidden = !preset
    exampleHint.textContent = ''
    if (preset) {
      tryButton.textContent = `试算 ${example.expression}`
      exampleHint.textContent = `${example.hint} 试算会将开关设为 ${byte(example.input)} 并装入运行。`
    }
  }

  examples.addEventListener('change', () => {
    source.value = selectedExample()?.source ?? editorProgram.source
    updateExampleHint()
  })
  source.addEventListener('input', updateExampleHint)

  function loadSource(trial: boolean) {
    try {
      const title = !examples.value && source.value === shownProgram.source ? shownProgram.title : undefined
      const state = session.load(source.value, editorExample(), title)
      stop()
      traceView.reset()
      history = [state]
      shownCircuit = machine.circuit
      shownProgram = session.loaded
      syncEditor()
      selectedDevice = null
      map.configure(shownCircuit)
      loadListing()
      if (trial && shownProgram.math) {
        record(session.setSwitches(shownProgram.math.input))
        running = 'trial'
        tick()
        element('#cpu-control-heading').scrollIntoView({ block: 'start' })
        runButton.focus({ preventScroll: true })
      } else render()
    } catch (error) {
      message.dataset.error = 'true'
      message.textContent = error instanceof Error ? error.message : String(error)
    }
  }
  element('#cpu-assemble').addEventListener('click', () => loadSource(false))
  tryButton.addEventListener('click', () => loadSource(true))
  render()

  return {
    resume() {
      if (history.at(-1) === machine.snapshot) return
      traceView.reset()
      history = [machine.snapshot]
      if (machine.lastClock) traceView.record(machine.lastClock)
      if (shownCircuit !== machine.circuit) {
        shownCircuit = machine.circuit
        selectedDevice = null
        for (const net of probes.keys()) if (!shownCircuit.nets.includes(net)) probes.delete(net)
        if (activeNet && !probes.has(activeNet)) activeNet = null
        map.configure(shownCircuit)
        map.track(activeNet)
      }
      if (shownProgram !== session.loaded) {
        const draft = source.value !== shownProgram.source && source.value !== session.loaded.source
        shownProgram = session.loaded
        loadListing()
        if (draft) message.textContent += ' · 已保留编辑框草稿'
        syncEditor(draft)
      }
      render()
    },
    pause() {
      stop()
      void fullscreen.leave()
      render()
    },
  }
}
