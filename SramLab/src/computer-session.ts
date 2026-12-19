import { assemble, examplePrograms } from './assembler'
import { createComputer, readBits, type ComputerSnapshot } from './computer'
import { buildComputer, type OpenContact } from './computer-netlist'
import type { MathProgram } from './math-programs'

export type Example = keyof typeof examplePrograms

function program(source: string, example: Example | null, title?: string) {
  const assembly = assemble(source)
  const preset = example ? examplePrograms[example] : undefined
  let math: MathProgram | null = null
  // A parameter edit in the first LDI still uses the same output convention.
  if (preset && 'input' in preset) {
    const candidate: MathProgram = preset
    const original = assemble(candidate.source).image
    if (assembly.image.every((v, i) => v === original[i] || (i === 1 && candidate.editableOperand))) math = candidate
  }
  // An edited example can retain its result decoder without being the stock ROM.
  const presetId = preset?.source === source ? example : null
  const name = title ?? (presetId ? examplePrograms[presetId].title : '自定义程序')
  return { source, example, presetId, assembly, title: name, math }
}

// Both views drive the same clock and retain the same powered SRAM. A view
// that is not on screen does not have to construct its map or paint frames.
export function createComputerSession() {
  let loaded = program(examplePrograms.increment.source, 'increment')
  const machine = createComputer(buildComputer(loaded.assembly.image))
  let input = 0
  let open: OpenContact | undefined

  function setSwitches(value: number) {
    const state = machine.setSwitches(value)
    input = value
    return state
  }

  function load(source: string, example: Example | null, title?: string) {
    const next = program(source, example, title)
    const state = machine.loadRom(next.assembly.image, open)
    loaded = next
    return state
  }

  function setOpen(next?: OpenContact) {
    const state = machine.loadRom(loaded.assembly.image, next)
    open = next
    return state
  }

  function result(state: ComputerSnapshot) {
    if (!state.halted || !loaded.math || state.failure || open) return ''
    const { LED, A, C } = machine.circuit.registers
    const [led, a, carry] = [LED, A, C].map(bits => readBits(state.signals, bits))
    return led === null || a === null || carry === null ? '输出电平不确定' : loaded.math.result(led, a, carry)
  }

  return {
    machine, load, setOpen, setSwitches, result,
    get loaded() { return loaded },
    get input() { return input },
    get open() { return open },
  }
}

export type ComputerSession = ReturnType<typeof createComputerSession>
