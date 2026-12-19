import assert from 'node:assert/strict'
import { test } from 'node:test'
import { examplePrograms } from '../src/assembler'
import { createComputerSession } from '../src/computer-session'
import { buildDieLayout, contacts } from '../src/die-layout'

test('the shared ROM distinguishes SRAM commands, edited programs and stock examples', () => {
  const session = createComputerSession()
  assert.equal(session.loaded.presetId, 'increment')
  session.load('LDA 0x8F\nSTA 0xFF\nHLT', null, '0x8F · 读取')
  assert.equal(session.loaded.presetId, null)
  assert.equal(session.loaded.title, '0x8F · 读取')
  assert.equal(session.loaded.math, null)

  const multiply = examplePrograms.multiply
  session.load(multiply.source.replace('LDI 3', 'LDI 4'), 'multiply')
  assert.equal(session.loaded.presetId, null)
  assert.equal(session.loaded.title, '自定义程序')
  assert.equal(session.loaded.math, multiply)
  session.load(multiply.source, 'multiply')
  assert.equal(session.loaded.presetId, 'multiply')
  assert.equal(session.loaded.title, multiply.title)
})

test('die pins follow the solver netlist when a contact is lifted and restored', () => {
  const session = createComputerSession()
  const { machine } = session
  const layout = buildDieLayout(machine.circuit)
  const positions = new Set<string>()
  const ends = new Set([...layout.routes.values()].flatMap(route => route.ends))
  assert.equal(ends.size, machine.circuit.mos.length * contacts.length)
  for (const device of machine.circuit.mos) {
    const m = layout.devices.get(device.id)!
    assert.equal(m.device, device)
    positions.add(m.x + ',' + m.y)
    for (const pin of contacts) {
      const route = layout.routes.get(device[pin])!
      assert.ok(route.ends.some(end => end === m.pins[pin] && end.pin === pin && end.mos === m))
    }
  }
  assert.equal(positions.size, machine.circuit.mos.length)

  const id = machine.circuit.memory.ram.cells[0][0].mos.A_Q
  session.setOpen({ id, pin: 'gate' })
  const cut = buildDieLayout(machine.circuit)
  const isolated = cut.devices.get(id)!.device.gate
  assert.equal(machine.snapshot.signals[isolated].level, 'Z')
  assert.equal(cut.routes.get(isolated)!.ends.length, 1)
  assert.equal(layout.devices.get(id)!.device.gate, 'WL0')
  session.setOpen()
  const restored = buildDieLayout(machine.circuit)
  assert.equal(restored.devices.get(id)!.device.gate, 'WL0')
  assert.equal(restored.routes.has(isolated), false)
})
