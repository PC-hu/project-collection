import './style.css'
import './computer.css'
import './die.css'
import { mountDieLab } from './die-ui'
import { bindCamera } from './camera'
import { mountComputerLab } from './computer-ui'
import { createComputerSession } from './computer-session'
import { board } from './layout'
import { bindPlayback, element } from './lab-controls'
import { mountMemoryLab } from './memory-ui'
import { createExperiment, type Command, type Operation } from './experiment'
import type { Mos, Net, Row } from './netlist'
import { buildSchematic, sourceText, stateText } from './schematic'

const experiment = createExperiment()
let command: Command = { row: 0, operation: 'write-1' }
let probe: Net | null = null
let selectedMos: Mos | null = null

const rows = [...document.querySelectorAll<HTMLButtonElement>('[data-row]')]
const operations = [...document.querySelectorAll<HTMLButtonElement>('[data-operation]')]
const rowField = element<HTMLFieldSetElement>('#row-controls')
const operationField = element<HTMLFieldSetElement>('#operation-controls')
const nextButton = element<HTMLButtonElement>('#next')
const playButton = element<HTMLButtonElement>('#play')
const playLabel = element('#play-label')
const playIcon = element('#play-icon')
const phasePanel = element<HTMLElement>('#phase')
const phaseName = element('#phase-name')
const phaseCount = element('#phase-count')
const phaseHint = element('#phase-hint')
const phaseIssue = element<HTMLElement>('#phase-issue')
const progress = [...document.querySelectorAll<HTMLElement>('#phase-progress span')]
const sequence = element('#sequence')
const signals = [...document.querySelectorAll<HTMLElement>('[data-signal]')]
const sources = [...document.querySelectorAll<HTMLElement>('[data-source]')]
const lastSample = element('#last-sample')
const probePanel = element<HTMLElement>('#probe')
const probeHint = element<HTMLElement>('#probe-hint')
const probeNet = element('#probe-net')
const probeReading = element('#probe-reading')
const clearProbe = element<HTMLButtonElement>('#clear-probe')
const device = element<HTMLElement>('#device')
const deviceId = element('#device-id')
const deviceType = element('#device-type')
const deviceState = element<HTMLElement>('#device-state')
const devicePins = element('#device-pins')

const svg = element<SVGSVGElement>('#circuit')
const schematic = buildSchematic(svg, net => {
  probe = net
  render()
}, mos => {
  selectedMos = mos
  render()
})

bindCamera(svg, schematic.world, {
  minus: element<HTMLButtonElement>('#zoom-out'),
  plus: element<HTMLButtonElement>('#zoom-in'),
  home: element<HTMLButtonElement>('#zoom-home'),
  readout: element<HTMLOutputElement>('#zoom-level'),
}, board, schematic.setScale)

function render() {
  const snapshot = experiment.snapshot
  const { playing } = playback
  const failed = snapshot.unstable.length > 0
  rowField.disabled = operationField.disabled = snapshot.busy || failed
  nextButton.disabled = playing || failed
  playButton.disabled = failed
  playLabel.textContent = playing ? '暂停' : '播放'
  playIcon.textContent = playing ? 'Ⅱ' : '▶'
  for (const button of rows) button.setAttribute('aria-pressed', String(Number(button.dataset.row) === command.row))
  for (const button of operations) button.setAttribute('aria-pressed', String(button.dataset.operation === command.operation))

  phasePanel.dataset.phase = snapshot.phase.id
  phasePanel.dataset.sequence = String(snapshot.sequence)
  phaseName.textContent = snapshot.phase.name
  phaseCount.textContent = snapshot.total ? `${snapshot.step} / ${snapshot.total}` : ''
  phaseHint.textContent = snapshot.phase.hint
  phaseIssue.hidden = !failed && (!snapshot.phase.sample || snapshot.sample?.sequence === snapshot.sequence)
  phaseIssue.textContent = failed
    ? `${snapshot.phase.name}未能求稳。受影响节点 ${snapshot.unstable.join('、')}。`
    : '位线没有形成有效差分，本相未更新采样。'
  const total = snapshot.total || (command.operation === 'read' ? 5 : 4)
  for (const [index, segment] of progress.entries()) {
    segment.hidden = index >= total
    segment.dataset.reached = String(index < snapshot.step)
    segment.dataset.current = String(index === snapshot.step - 1)
  }

  sequence.textContent = `相序 ${snapshot.sequence}`
  for (const value of signals) {
    const level = String(snapshot.signals[value.dataset.signal as Net].level)
    value.dataset.level = level
    value.textContent = level
  }
  for (const source of sources) source.textContent = sourceText[snapshot.signals[source.dataset.source as Net].source]
  const sample = snapshot.sample
  lastSample.textContent = sample ? `行 ${sample.row} = ${sample.value} · 相序 ${sample.sequence}` : '—'

  probePanel.hidden = clearProbe.hidden = probe === null
  probeHint.hidden = probe !== null
  if (probe) {
    const { level, source } = snapshot.signals[probe]
    probePanel.dataset.net = probe
    probePanel.dataset.level = String(level)
    probeNet.textContent = probe
    probeReading.textContent = `${level} · ${sourceText[source]}`
  }
  device.hidden = selectedMos === null
  if (selectedMos) {
    const { id, type, gate, a, b } = selectedMos
    const state = snapshot.mos[id]
    const label = (net: Net) => `${net} ${snapshot.signals[net].level}`
    deviceId.textContent = id
    deviceType.textContent = type
    deviceState.dataset.state = state
    deviceState.textContent = stateText[state]
    devicePins.textContent = `栅极 ${label(gate)} · 两端 ${label(a)} ↔ ${label(b)}`
  }
  schematic.update(snapshot, probe, selectedMos)
}

const playback = bindPlayback(nextButton, playButton, () => {
  const snapshot = experiment.advance(command)
  return snapshot.unstable.length === 0 && snapshot.busy
}, render)

for (const button of rows) button.addEventListener('click', () => {
  command = { ...command, row: Number(button.dataset.row) as Row }
  render()
})
for (const button of operations) button.addEventListener('click', () => {
  command = { ...command, operation: button.dataset.operation as Operation }
  render()
})
element('#reset').addEventListener('click', () => {
  playback.stop()
  experiment.reset()
  render()
})
clearProbe.addEventListener('click', () => {
  probe = null
  render()
})
element('#clear-device').addEventListener('click', () => {
  selectedMos = null
  render()
})

render()

const modes = ['teaching', 'memory', 'computer', 'die'] as const
type Mode = typeof modes[number]
const panels = Object.fromEntries(modes.map(mode => [mode, element<HTMLElement>('#' + mode + '-lab')]))
const navigation = Object.fromEntries(modes.map(mode => [mode, element<HTMLButtonElement>('#mode-' + mode)]))
let memoryLab: ReturnType<typeof mountMemoryLab> | undefined
let computerLab: ReturnType<typeof mountComputerLab> | undefined
let dieLab: ReturnType<typeof mountDieLab> | undefined
let session: ReturnType<typeof createComputerSession> | undefined
let activeMode: Mode = 'teaching'

function showMode(mode: Mode) {
  if (activeMode === mode) return
  if (activeMode === 'teaching') {
    playback.stop()
    render()
  } else if (activeMode === 'memory') memoryLab?.pause()
  else if (activeMode === 'computer') computerLab?.pause()
  else dieLab?.pause()
  activeMode = mode
  document.body.dataset.mode = mode
  for (const name of modes) {
    panels[name].hidden = name !== mode
    navigation[name].setAttribute('aria-pressed', String(name === mode))
  }
  if (mode === 'memory') memoryLab ??= mountMemoryLab()
  if (mode === 'computer' || mode === 'die') {
    session ??= createComputerSession()
    if (mode === 'computer') {
      computerLab ??= mountComputerLab(session)
      computerLab.resume()
    } else {
      dieLab ??= mountDieLab(session)
      dieLab.resume()
    }
  }
}

function modeFromHash() {
  showMode(modes.find(mode => location.hash === '#' + mode) ?? 'teaching')
}

for (const mode of modes) navigation[mode].addEventListener('click', () => {
  showMode(mode)
  history.replaceState(history.state, '', location.pathname + location.search + (mode === 'teaching' ? '' : '#' + mode))
})
window.addEventListener('hashchange', modeFromHash)
modeFromHash()
