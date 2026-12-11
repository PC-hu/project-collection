import { bindCamera } from './camera'
import { bindPlayback, element } from './lab-controls'
import { buildMemory, createMemory, decodeAddress, type MemoryCommand, type MemoryDevice, type MemorySnapshot } from './memory'
import { buildMemoryView, hexByte, memoryBoard } from './memory-view'
import { isBit, type Level } from './netlist'
import { sourceText, stateText } from './schematic'

const phaseText: Record<MemorySnapshot['phase'], readonly [name: string, hint: string]> = {
  idle: ['空闲', '选择地址和操作，再逐相观察。'],
  ignored: ['忽略访问', ''],
  'write-data': ['建立数据', '写驱动在八对 BL / BLB 上建立互补电平。'],
  'write-select': ['写入选通', '译码器开启目标字线，八位同时写入。'],
  'write-isolate': ['单元隔离', '先关闭字线，单元保持刚写入的值。'],
  'write-release': ['写入结束', '写驱动断开，数据总线释放。'],
  'read-precharge': ['位线预充', '将八对位线拉高，字线保持关闭。'],
  'read-release': ['释放预充', '预充断开，位线暂时靠电荷保持。'],
  'read-select': ['读取选通', '所选行将每对位线中的一侧拉低，DOUT 驱动总线。'],
  'read-sample': ['数字采样', '八列的差分与总线电平有效时，记录一个字节。'],
  'read-isolate': ['读取结束', '关闭字线并释放总线，保留采样。'],
  'rom-sample': ['ROM 采样', '选中字线打开八个固定接点，列线驱动总线。'],
  'rom-release': ['ROM 读取结束', '关闭 ROM 字线并释放总线，保留采样。'],
}

function parseByte(text: string): number | null {
  return /^(?:0x)?[\da-f]{2}$/i.test(text) ? Number.parseInt(text, 16) : null
}

function showByte(levels: readonly Level[]) {
  let value = 0
  for (const [bit, level] of levels.entries()) {
    if (!isBit(level)) return [...levels].reverse().join('')
    value |= level << bit
  }
  return '0x' + hexByte(value)
}

function ignoredHint(command: Readonly<MemoryCommand> | null) {
  if (!command) return ''
  const { kind } = decodeAddress(command.address)
  if (kind === 'rom') return 'ROM 由固定连线装配，忽略写入。'
  if (kind === 'reserved') return '该地址为外设预留，总线释放。'
  return '该地址未映射，总线释放。'
}

export function mountMemoryLab() {
  const image = Uint8Array.from({ length: 64 }, (_, address) => (address * 73 + 0x96) & 255)
  const circuit = buildMemory(image)
  const memory = createMemory(circuit)
  let details = false
  let probe: string | null = null
  let device: MemoryDevice | null = null
  const svg = element<SVGSVGElement>('#memory-circuit')
  const addressInput = element<HTMLInputElement>('#mem-address')
  const valueInput = element<HTMLInputElement>('#mem-value')
  const operation = element<HTMLSelectElement>('#mem-operation')
  const bitSelect = element<HTMLSelectElement>('#mem-bit')
  const inputFields = element<HTMLFieldSetElement>('#mem-inputs')
  const targetLabel = element('#mem-target')
  const inputIssue = element<HTMLElement>('#mem-input-issue')
  const next = element<HTMLButtonElement>('#mem-next')
  const play = element<HTMLButtonElement>('#mem-play')
  const playIcon = element('#mem-play-icon')
  const playLabel = element('#mem-play-label')
  const phase = element<HTMLElement>('#mem-phase')
  const phaseName = element('#mem-phase-name')
  const phaseHint = element('#mem-phase-hint')
  const phaseIssue = element<HTMLElement>('#mem-phase-issue')
  const phaseCount = element('#mem-phase-count')
  const progress = [...phase.querySelectorAll<HTMLElement>('#mem-phase-progress span')]
  const issued = element('#mem-issued')
  const sequence = element('#mem-sequence')
  const bus = element('#mem-bus')
  const busValue = element('#mem-bus-value')
  const selectedByte = element('#mem-selected-byte')
  const sample = element('#mem-sample')
  const netSignals = element<HTMLElement>('#mem-net-signals')
  const probePanel = element<HTMLElement>('#mem-probe')
  const probeHint = element<HTMLElement>('#mem-probe-hint')
  const probeNet = element('#mem-probe-net')
  const probeReading = element('#mem-probe-reading')
  const clearProbe = element<HTMLButtonElement>('#mem-clear-probe')
  const devicePanel = element<HTMLElement>('#mem-device')
  const deviceId = element('#mem-device-id')
  const deviceType = element('#mem-device-type')
  const deviceState = element<HTMLElement>('#mem-device-state')
  const devicePins = element('#mem-device-pins')
  const arrayButton = element<HTMLButtonElement>('#mem-array-view')
  const detailButton = element<HTMLButtonElement>('#mem-detail-view')
  const home = element<HTMLButtonElement>('#mem-zoom-home')

  function pin(net: string) {
    probe = net
    render()
  }

  function chooseAddress(address: number) {
    if (inputFields.disabled) return
    addressInput.value = hexByte(address)
    render()
  }

  const schematic = buildMemoryView(svg, circuit, chooseAddress, pin, mos => {
    device = mos
    render()
  })
  const camera = bindCamera(svg, schematic.world, {
    minus: element<HTMLButtonElement>('#mem-zoom-out'),
    plus: element<HTMLButtonElement>('#mem-zoom-in'),
    home,
    readout: element<HTMLOutputElement>('#mem-zoom-level'),
  }, memoryBoard)

  function requested(): MemoryCommand | null {
    const address = parseByte(addressInput.value)
    if (address === null) return null
    if (operation.value === 'read') return { op: 'read', address }
    const value = parseByte(valueInput.value)
    return value === null ? null : { op: 'write', address, value }
  }

  function signalButtons(parent: Element, nets: readonly string[]) {
    // Keep controls in place during stepping so the focused probe stays usable.
    if (parent.children.length !== nets.length || nets.some((net, i) => (parent.children[i] as HTMLElement).dataset.net !== net)) {
      parent.replaceChildren(...nets.map(net => {
        const button = document.createElement('button')
        button.type = 'button'
        button.dataset.net = net
        const name = document.createElement('span')
        name.textContent = net
        const level = document.createElement('b')
        level.className = 'signal-bit'
        button.append(name, level)
        button.addEventListener('click', () => pin(net))
        return button
      }))
    }
    for (const [index, button] of [...parent.querySelectorAll('button')].entries()) {
      const net = nets[index]
      const signal = memory.snapshot.signals[net]
      button.dataset.level = String(signal.level)
      button.setAttribute('aria-pressed', String(probe === net))
      button.setAttribute('aria-label', `${net}，${signal.level}，${sourceText[signal.source]}`)
      button.lastElementChild!.textContent = String(signal.level)
    }
  }

  function render() {
    const snapshot = memory.snapshot
    const failed = snapshot.unstable.length > 0
    const address = snapshot.busy ? snapshot.command!.address : parseByte(addressInput.value)
    const bit = Number(bitSelect.value)
    const target = address === null ? null : decodeAddress(address)
    const mapped = target?.kind === 'rom' || target?.kind === 'ram'
    const canAdvance = snapshot.busy || requested() !== null
    inputFields.disabled = snapshot.busy || failed
    valueInput.disabled = operation.value === 'read'
    next.disabled = playback.playing || failed || !canAdvance
    play.disabled = failed || !canAdvance
    playIcon.textContent = playback.playing ? 'Ⅱ' : '▶'
    playLabel.textContent = playback.playing ? '暂停' : '播放'
    targetLabel.textContent = target?.kind === 'ram' ? `命中 SRAM · 行 ${target.offset}`
      : target?.kind === 'rom' ? `命中 ROM · 字 ${target.offset}`
        : target?.kind === 'reserved' ? '外设预留地址' : target ? '未映射地址' : ''
    inputIssue.hidden = canAdvance
    inputIssue.textContent = address === null ? '请输入两位十六进制地址，例如 8F。' : '请输入两位十六进制写入值，例如 A5。'
    const [name, hint] = phaseText[snapshot.phase]
    phase.dataset.phase = snapshot.phase
    phase.dataset.sequence = String(snapshot.sequence)
    phaseName.textContent = name
    phaseHint.textContent = snapshot.phase === 'ignored' ? ignoredHint(snapshot.command) : hint
    const command = snapshot.command
    issued.textContent = command
      ? `0x${hexByte(command.address)} · ${command.op === 'read' ? '读' : '写 0x' + hexByte(command.value)}`
      : '当前阶段'
    phaseCount.textContent = snapshot.total ? `${snapshot.step} / ${snapshot.total}` : ''
    for (const [index, segment] of progress.entries()) {
      segment.hidden = index >= snapshot.total
      segment.dataset.reached = String(index < snapshot.step)
      segment.dataset.current = String(index === snapshot.step - 1)
    }
    const issue = snapshot.issue
    phaseIssue.hidden = !failed && !issue
    phaseIssue.textContent = failed ? `${name}未能求稳。受影响节点 ${snapshot.unstable.join('、')}。`
      : issue?.kind === 'word' ? `${issue.net} = ${issue.actual}，预期 ${issue.expected}。保留上次采样。`
        : issue?.kind === 'column'
          ? `bit ${issue.bit} 电平无效（${Object.entries(issue.signals).map(([net, value]) => `${net}=${value}`).join('，')}）。保留上次采样。`
          : ''

    const level = (net: string) => snapshot.signals[net].level
    const { ram, rom, pins } = circuit
    let nets: readonly string[] = []
    let selected = '—'
    if (target?.kind === 'ram') {
      const row = target.offset
      const { q, qb } = ram.cells[row][bit]
      const { bl, blb, dout } = ram.columns[bit]
      nets = [ram.word[row], bl, blb, q, qb, dout]
      selected = showByte(ram.cells[row].map(cell => level(cell.q)))
    } else if (target?.kind === 'rom') {
      const word = rom.word[target.offset]
      nets = [word, rom.columns[bit]]
      if (level(word) === 1) selected = showByte(rom.columns.map(level))
    }
    sequence.textContent = `相序 ${snapshot.sequence}`
    selectedByte.textContent = selected
    busValue.textContent = showByte(pins.data.map(level))
    signalButtons(bus, [...pins.data].reverse())
    signalButtons(netSignals, nets)
    netSignals.hidden = !nets.length
    sample.textContent = snapshot.sample
      ? `0x${hexByte(snapshot.sample.address)} → 0x${hexByte(snapshot.sample.value)} · 相序 ${snapshot.sample.sequence}`
      : '—'

    probePanel.hidden = clearProbe.hidden = probe === null
    probeHint.hidden = probe !== null
    if (probe !== null) {
      const { level, source } = snapshot.signals[probe]
      probePanel.dataset.net = probe
      probePanel.dataset.level = String(level)
      probeNet.textContent = probe
      probeReading.textContent = `${level} · ${sourceText[source]}`
    }
    devicePanel.hidden = device === null
    if (device) {
      const { id, type, gate, a, b } = device
      const state = snapshot.mos[id]
      const label = (net: string) => `${net} ${level(net)}`
      deviceId.textContent = id
      deviceType.textContent = type
      deviceState.dataset.state = state
      deviceState.textContent = stateText[state]
      devicePins.textContent = `栅极 ${label(gate)} · 两端 ${label(a)} ↔ ${label(b)}`
    }

    detailButton.disabled = !mapped
    const near = mapped && details
    detailButton.setAttribute('aria-pressed', String(near))
    arrayButton.setAttribute('aria-pressed', String(!near))
    schematic.update(snapshot, { address, bit, details: near, probe, device })
  }

  const playback = bindPlayback(next, play, () => {
    const command = memory.snapshot.busy ? memory.snapshot.command : requested()
    if (!command) return false
    const snapshot = memory.advance(command)
    return !snapshot.unstable.length && snapshot.busy
  }, render)

  function showDetails(enabled: boolean) {
    details = enabled
    camera.home()
    render()
  }

  addressInput.addEventListener('input', render)
  valueInput.addEventListener('input', render)
  operation.addEventListener('change', render)
  bitSelect.addEventListener('change', render)
  arrayButton.addEventListener('click', () => showDetails(false))
  detailButton.addEventListener('click', () => showDetails(true))
  home.addEventListener('click', () => {
    details = false
    render()
  })
  clearProbe.addEventListener('click', () => {
    probe = null
    render()
  })
  element('#mem-clear-device').addEventListener('click', () => {
    device = null
    render()
  })
  element('#mem-reset').addEventListener('click', () => {
    playback.stop()
    memory.resetControls()
    render()
  })
  render()
  return {
    pause() {
      playback.stop()
      render()
    },
  }
}
