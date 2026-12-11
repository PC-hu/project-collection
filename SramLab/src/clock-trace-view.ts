import type { Wire } from './circuit-parts'
import { clockPhaseLabels, type ClockFrame, type ClockTrace } from './computer'
import { element } from './lab-controls'
import { sourceText } from './schematic'

const labels: Record<ClockFrame['phase'], string> = {
  ready: '准备', sample: '采样', isolate: '隔离', release: '释放',
  edge: '写回', precharge: '预充', discharge: '释充', select: '选通',
}

const clockLabel = (trace: ClockTrace) => `${trace.from} → ${trace.frames.at(-1)!.snapshot.cycle}`

export function bindClockTrace(onView: () => void) {
  const panel = element<HTMLElement>('#cpu-clock-detail')
  const picker = element<HTMLSelectElement>('#cpu-trace-clock')
  const columns = element('#cpu-trace-phases')
  const readings = element('#cpu-trace-readings')
  const overlay = element<HTMLElement>('#cpu-replay-overlay')
  const description = element('#cpu-replay-description')
  let history: readonly ClockTrace[] = []
  let builtHistory: readonly ClockTrace[] | undefined
  let chosenCycle: number | null = null
  let chosenFrame: ClockFrame | null = null
  let builtTrace: ClockTrace | undefined

  function live() {
    chosenCycle = null
    chosenFrame = null
  }

  function record(trace: ClockTrace) {
    if (history.at(-1) !== trace) history = [...history.slice(-11), trace]
  }

  function reset() {
    history = []
    live()
  }

  picker.addEventListener('change', () => {
    chosenCycle = Number(picker.value)
    chosenFrame = null
    onView()
  })

  element('#cpu-restore-live').addEventListener('click', () => {
    chosenFrame = null
    onView()
    element<HTMLCanvasElement>('#cpu-map').focus({ preventScroll: true })
  })

  function render(probes: ReadonlySet<Wire>) {
    const trace = history.find(clock => clock.from === chosenCycle) ?? history.at(-1)
    panel.hidden = !trace
    overlay.hidden = !chosenFrame
    if (chosenFrame && trace) {
      description.textContent = `回看 ${clockLabel(trace)} · ${clockPhaseLabels[chosenFrame.phase]}`
    }
    if (!trace) return

    if (builtHistory !== history) {
      picker.replaceChildren(...[...history].reverse().map(clock => {
        const option = document.createElement('option')
        option.value = String(clock.from)
        option.textContent = clockLabel(clock)
        return option
      }))
      builtHistory = history
    }
    picker.value = String(trace.from)

    if (builtTrace !== trace) {
      columns.replaceChildren(...trace.frames.map(frame => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = labels[frame.phase]
        button.title = clockPhaseLabels[frame.phase]
        button.setAttribute('aria-label', clockPhaseLabels[frame.phase])
        button.dataset.phase = frame.phase
        button.addEventListener('click', () => {
          chosenFrame = frame
          onView()
        })
        return button
      }))
      builtTrace = trace
    }
    for (const [i, button] of [...columns.querySelectorAll('button')].entries()) {
      button.setAttribute('aria-pressed', String(chosenFrame === trace.frames[i]))
    }

    readings.replaceChildren(...[...probes].map(net => {
      const row = document.createElement('div')
      row.dataset.net = net
      const name = document.createElement('b')
      name.textContent = net
      const values = document.createElement('div')
      values.className = 'computer-subphases'
      for (const frame of trace.frames) {
        const signal = frame.snapshot.signals[net]
        const cell = document.createElement('span')
        cell.textContent = String(signal.level)
        cell.dataset.level = String(signal.level)
        cell.dataset.phase = frame.phase
        cell.dataset.selected = String(chosenFrame === frame)
        cell.title = `${clockPhaseLabels[frame.phase]} · ${sourceText[signal.source]}`
        values.append(cell)
      }
      row.append(name, values)
      return row
    }))
  }

  return { get frame() { return chosenFrame }, record, reset, live, render }
}
