import { instructions, type Mnemonic } from './computer-netlist'
import { mathPrograms } from './math-programs'

const byName = new Map<string, number>(instructions.map((name, opcode) => [name, opcode]))
const operandInstructions = new Set<Mnemonic>(['LDA', 'LDB', 'LDI', 'STA', 'JMP', 'JZ', 'JC'])
const identifier = /^[A-Z_][A-Z0-9_]*$/i

export class AssemblyError extends Error {
  constructor(readonly line: number, message: string) {
    super(`第 ${line} 行 ${message}`)
    this.name = 'AssemblyError'
  }
}

function literal(text: string): number | null {
  if (/^0x[0-9a-f]+$/i.test(text)) return Number.parseInt(text.slice(2), 16)
  if (/^0b[01]+$/i.test(text)) return Number.parseInt(text.slice(2), 2)
  if (/^\d+$/.test(text)) return Number.parseInt(text, 10)
  return null
}

export function assemble(source: string) {
  const labels = new Map<string, number>()
  const instructions: { line: number; address: number; mnemonic: Mnemonic; opcode: number; operand: string | undefined }[] = []
  const image = new Uint8Array(64)

  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const line = index + 1
    let code = raw.split(';', 1)[0].trim()
    const address = instructions.length * 2
    while (code.includes(':')) {
      const at = code.indexOf(':')
      const name = code.slice(0, at).trim().toUpperCase()
      if (!identifier.test(name)) throw new AssemblyError(line, `标签 ${name} 无效`)
      if (labels.has(name)) throw new AssemblyError(line, `标签 ${name} 重复`)
      labels.set(name, address)
      code = code.slice(at + 1).trim()
    }
    if (!code) continue
    if (address >= image.length) throw new AssemblyError(line, '64 字节 ROM 最多容纳 32 条指令')
    const [name, operand, ...extra] = code.split(/\s+/)
    const mnemonic = name.toUpperCase() as Mnemonic
    const opcode = byName.get(mnemonic)
    if (opcode === undefined) throw new AssemblyError(line, `未知指令 ${name}`)
    const required = operandInstructions.has(mnemonic)
    if (extra.length || required !== (operand !== undefined)) {
      throw new AssemblyError(line, required ? `${name} 需要一个操作数` : `${name} 无操作数`)
    }
    instructions.push({ line, address, mnemonic, opcode, operand })
  }

  const listing = instructions.map(entry => {
    const { line, address, opcode, operand } = entry
    const value = operand === undefined ? 0 : literal(operand) ?? labels.get(operand.toUpperCase())
    if (value === undefined || value < 0 || value > 255) throw new AssemblyError(line, `无效的字节或标签 ${operand}`)
    image[address] = opcode
    image[address + 1] = value
    return { ...entry, value }
  })
  return { image, listing }
}

export const examplePrograms = {
  increment: {
    title: '输入加一',
    source: `LDI 0x01
STA 0x80
LDA 0xFE
LDB 0x80
ADD
STA 0xFF
HLT`,
  },
  countdown: {
    title: '倒计时',
    source: `LDI 3
LOOP:
STA 0xFF
DEC
JZ DONE
JMP LOOP
DONE:
STA 0xFF
HLT`,
  },
  carry: {
    title: '进位分支',
    source: `LDI 1
STA 0x80
LDB 0x80
LDA 0xFE
ADD
JC CARRY
LDI 1
JMP OUTPUT
CARRY:
LDI 2
OUTPUT:
STA 0xFF
HLT`,
  },
  ...mathPrograms,
} as const
