import { addPart, port, type Part, type Wire } from './circuit-parts'
import { inverter, strength, transferGate, type Mos } from './netlist'

type Logic = 'NOT' | 'NAND' | 'NOR' | 'AND' | 'OR' | 'XOR' | 'XNOR'

export function circuitBuilder(names: readonly Wire[] = ['VDD', 'GND'], devices: readonly Mos<Wire>[] = []) {
  const nets = new Set(names)
  const mos = [...devices]

  function emit(owner: Part, devices: readonly Mos<Wire>[]) {
    owner.devices.push(...devices)
    for (const device of devices) {
      nets.add(device.gate).add(device.a).add(device.b)
      mos.push(device)
    }
  }

  function gate(owner: Part, id: string, kind: Logic, rawInputs: readonly Wire[], out = id + '.Y'): Wire {
    const inputs = [...new Set(rawInputs)]
    const node = addPart(owner, id, kind, 'gate', [port('输入', ...inputs), port('输出', out)])

    if (kind === 'NOT') {
      emit(node, inverter(id, inputs[0], out))
    } else if (kind === 'AND' || kind === 'OR') {
      const inverse = gate(node, id + '.inverse', kind === 'AND' ? 'NAND' : 'NOR', inputs)
      gate(node, id + '.restore', 'NOT', [inverse], out)
    } else if (kind === 'XOR' || kind === 'XNOR') {
      const [a, b] = rawInputs
      const ab = gate(node, id + '.ab', 'NAND', [a, b])
      const left = gate(node, id + '.left', 'NAND', [a, ab])
      const right = gate(node, id + '.right', 'NAND', [b, ab])
      const result = gate(node, id + '.merge', 'NAND', [left, right], kind === 'XOR' ? out : undefined)
      if (kind === 'XNOR') gate(node, id + '.restore', 'NOT', [result], out)
    } else {
      // NAND has a series pull-down and parallel pull-up. NOR is its dual.
      const series = kind === 'NAND' ? 'NMOS' : 'PMOS'
      const rail = series === 'NMOS' ? 'GND' : 'VDD'
      const parallel = series === 'NMOS' ? 'PMOS' : 'NMOS'
      const oppositeRail = rail === 'GND' ? 'VDD' : 'GND'
      let from = out
      for (const [i, gate] of inputs.entries()) {
        const to = i === inputs.length - 1 ? rail : `${id}.stack${i}`
        emit(node, [
          { id: `${id}.series${i}`, type: series, gate, a: from, b: to, strength: strength.peripheral },
          { id: `${id}.parallel${i}`, type: parallel, gate, a: oppositeRail, b: out, strength: strength.peripheral },
        ])
        from = to
      }
    }
    return out
  }

  function transmission(owner: Part, id: string, input: Wire, output: Wire, enable: Wire, enableBar: Wire) {
    const node = addPart(owner, id, '传输门', 'gate', [
      port('通道', input, output), port('使能', enable, enableBar),
    ])
    emit(node, transferGate(id, input, output, enable, enableBar))
  }

  function select(owner: Part, id: string, channels: readonly { value: Wire; enable: Wire }[], out = id + '.Y') {
    const node = addPart(owner, id, '数据选择', 'gate', [
      port('输入', ...channels.map(channel => channel.value)),
      port('使能', ...channels.map(channel => channel.enable)),
      port('输出', out),
    ])
    const active = channels.map(({ value, enable }, i) => gate(node, id + '.enable' + i, 'NAND', [value, enable]))
    return gate(node, id + '.merge', 'NAND', active, out)
  }

  function fullAdder(owner: Part, id: string, a: Wire, b: Wire, cin: Wire, sum: Wire, cout: Wire) {
    const node = addPart(owner, id, '全加器', 'group', [port('输入', a, b, cin), port('输出', sum, cout)])
    const propagate = gate(node, id + '.propagate', 'XOR', [a, b])
    const gen = gate(node, id + '.generate', 'AND', [a, b])
    const pass = gate(node, id + '.pass', 'AND', [propagate, cin])
    gate(node, id + '.sum', 'XOR', [propagate, cin], sum)
    gate(node, id + '.carry', 'OR', [gen, pass], cout)
    return node
  }

  return { nets, mos, gate, emit, transmission, select, fullAdder }
}
