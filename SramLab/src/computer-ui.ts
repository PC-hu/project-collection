import { assemble, examplePrograms } from './assembler'
import type { Wire } from './circuit-parts'
import { createComputer, readBits, type ComputerSnapshot } from './computer'
import { bindComputerMap } from './computer-map'
import { buildComputer, instructions } from './computer-netlist'
import { element } from './lab-controls'
import { hexByte } from './memory-view'
import { type Mos } from './netlist'
import { sourceText, stateText } from './schematic'

const byte = (value: number | null) => value === null ? '—' : '0x' + hexByte(value)

export function mountComputerLab() {
  const program = assemble(examplePrograms.increment.source)
  const machine = createComputer(buildComputer(program.image))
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
  const deviceId = element('#cpu-device-id')
  const deviceState = element<HTMLElement>('#cpu-device-state')
  const devicePins = element('#cpu-device-pins')
  const source = element<HTMLTextAreaElement>('#cpu-source')
  const examples = element<HTMLSelectElement>('#cpu-example')
  const listing = element('#cpu-listing')
  const message = element<HTMLElement>('#cpu-assembly-status')
  const location = element<HTMLInputElement>('#cpu-location')
  const locationResult = element('#cpu-location-result')
  const probes = new Set<Wire>()
  let selectedDevice: Mos<Wire> | null = null
  let history: ComputerSnapshot[] = [machine.snapshot]
  let switchByte = 0
  let running = false
  let timer: number | undefined

  const map = bindComputerMap(element<HTMLCanvasElement>('#cpu-map'), machine.circuit, {
    minus: element<HTMLButtonElement>('#cpu-zoom-out'),
    plus: element<HTMLButtonElement>('#cpu-zoom-in'),
    home: element<HTMLButtonElement>('#cpu-zoom-home'),
    readout: element<HTMLOutputElement>('#cpu-zoom-level'),
  }, pin, device => {
    selectedDevice = device
    render()
  })

  function pin(net: Wire) {
    probes.add(net)
    render()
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
    ...makeButtons(element('#cpu-address-pins'), memory.pins.address, pin),
    ...makeButtons(element('#cpu-data-pins'), memory.pins.data, pin),
    ...makeButtons(switches, pins.switches, (_net, bit) => {
      switchByte ^= 1 << bit
      record(machine.setSwitches(switchByte))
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

  function renderProbes(s: ComputerSnapshot) {
    const active = document.activeElement
    const activeNet = active instanceof HTMLElement ? active.dataset.removeNet : undefined
    emptyProbes.hidden = probes.size > 0
    probesPanel.replaceChildren(...[...probes].map(net => {
      const signal = s.signals[net]
      const item = document.createElement('li')
      item.dataset.net = net
      item.dataset.level = String(signal.level)
      const heading = document.createElement('div')
      const value = document.createElement('b')
      const clear = document.createElement('button')
      clear.type = 'button'
      clear.className = 'text-button'
      clear.textContent = '移除'
      clear.dataset.removeNet = net
      clear.setAttribute('aria-label', '移除探针 ' + net)
      clear.addEventListener('click', () => {
        probes.delete(net)
        render()
      })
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
    if (activeNet) [...probesPanel.querySelectorAll('button')].find(button => button.dataset.removeNet === activeNet)?.focus()
  }

  function render() {
    const s = machine.snapshot
    const level = (net: Wire) => s.signals[net].level
    const read = (nets: readonly Wire[]) => readBits(s.signals, nets)
    const address = read(memory.pins.address)
    const data = read(memory.pins.data)
    const opcode = read(registers.IR)
    const op = opcode === null ? '' : instructions[opcode & 15]
    const step = s.step
    phase.dataset.cycle = String(s.cycle)
    phase.dataset.step = String(step)
    phase.dataset.halted = String(s.halted)
    clockLabel.textContent = `时钟 ${s.cycle}`
    status.textContent = s.failure ? '电路未收敛' : s.halted ? '已停机' : running ? '运行中' : '暂停'
    stepLabel.textContent = s.halted ? 'HLT · 保持' : step === 0 ? 'T0 · 取操作码'
      : step === 1 ? 'T1 · 取操作数' : step === 2 ? `T2 · 译码 ${op}`
        : step === 3 ? `T3 · 执行 ${op}` : 'SC 不确定'
    phaseHint.textContent = s.halted ? '复位从 0x00 重新取指，保留 SRAM。'
      : level(control.writeLed) === 1 ? `LED 在下一时钟沿锁存 ${byte(data)}。`
        : level(control.writeRam) === 1 ? `SRAM ${byte(address)} 在下一时钟沿写入 ${byte(data)}。`
          : level(control.loadZ) === 1 ? `ALU 结果 ${byte(read(alu.result))} 等待写回 A。`
            : level(control.jumpPc) === 1 ? `下一时钟沿从操作数更新 PC。`
              : level(control.read) === 1 ? `读取 ${byte(address)} → ${byte(data)}`
                : '等待下一时钟沿。'
    failure.hidden = s.failure === null
    failure.textContent = s.failure ? `${s.failure} · ${s.unstable.slice(0, 7).join('、')}` : ''
    runButton.textContent = running ? '暂停' : '运行'
    runButton.disabled = s.halted || !!s.failure
    clockButton.disabled = instructionButton.disabled = running || s.halted || !!s.failure
    addressDisplay.textContent = byte(address)
    dataDisplay.textContent = byte(data)
    switchValue.textContent = byte(read(pins.switches))
    ledValue.textContent = byte(read(registers.LED))

    for (const entry of registerLabels) {
      const name = entry.dataset.register as keyof typeof registers
      const value = read(registers[name])
      entry.textContent = value === null ? 'X' : registers[name].length === 8 ? byte(value) : String(value)
    }
    for (const { key, net, bit, value, input } of signalButtons) {
      const state = level(net)
      key.dataset.level = String(state)
      key.setAttribute('aria-label', input ? `开关 bit ${bit}` : `${net} 电平 ${state}`)
      key.setAttribute('aria-pressed', String(input ? state === 1 : probes.has(net)))
      value.textContent = String(state)
    }
    for (const { cell, net, value } of ledViews) {
      cell.dataset.level = String(level(net))
      value.textContent = String(level(net))
    }
    renderProbes(s)
    devicePanel.hidden = !selectedDevice
    if (selectedDevice) {
      const { id, type, gate, a, b } = selectedDevice
      const state = s.mos[id]
      deviceId.textContent = id
      deviceState.textContent = `${type} · ${stateText[state]}`
      deviceState.dataset.state = state
      devicePins.textContent = `栅极 ${gate}=${level(gate)} · 两端 ${a}=${level(a)} ↔ ${b}=${level(b)}`
    }
    map.update(s, probes, selectedDevice)
  }

  function stop() {
    window.clearTimeout(timer)
    timer = undefined
    running = false
  }

  function tick() {
    const s = machine.tick()
    record(s)
    if (s.halted || s.failure) stop()
    render()
    if (running) timer = window.setTimeout(tick, 110)
  }

  function loadListing(result: typeof program) {
    listing.textContent = result.listing.map(entry => `${hexByte(entry.address)}  ${hexByte(entry.opcode)} ${hexByte(entry.value)}  ${entry.mnemonic}`).join('\n')
    message.dataset.error = 'false'
    message.textContent = `已装入 ${result.listing.length} 条指令 · 64 B ROM`
  }

  source.value = examplePrograms.increment.source
  loadListing(program)
  clockButton.addEventListener('click', tick)
  instructionButton.addEventListener('click', () => {
    machine.stepInstruction(record)
    render()
  })
  runButton.addEventListener('click', () => {
    if (running) {
      stop()
      render()
    } else {
      running = true
      tick()
    }
  })
  element('#cpu-reset').addEventListener('click', () => {
    stop()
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
    locationResult.textContent = map.locate(id) ? '' : `找不到 ${id || '器件或网络'}`
  })
  examples.addEventListener('change', () => {
    source.value = examplePrograms[examples.value as keyof typeof examplePrograms].source
  })
  element('#cpu-assemble').addEventListener('click', () => {
    try {
      const result = assemble(source.value)
      stop()
      history = [machine.loadRom(result.image)]
      selectedDevice = null
      map.configure(machine.circuit)
      loadListing(result)
      render()
    } catch (error) {
      message.dataset.error = 'true'
      message.textContent = error instanceof Error ? error.message : String(error)
    }
  })
  render()

  return {
    pause() {
      stop()
      render()
    },
  }
}
