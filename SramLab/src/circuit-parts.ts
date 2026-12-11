import type { Mos } from './netlist'

export type Wire = string
export type Port = { name: string; nets: readonly Wire[] }
export type PartKind = 'module' | 'group' | 'row' | 'bit' | 'gate'

export interface CircuitPart {
  readonly id: string
  readonly title: string
  readonly kind: PartKind
  readonly ports: readonly Port[]
  readonly children: readonly CircuitPart[]
  readonly devices: readonly Mos<Wire>[]
}

export type Part = Omit<CircuitPart, 'children' | 'devices' | 'ports'> & {
  children: CircuitPart[]
  devices: Mos<Wire>[]
  ports: Port[]
}

export const port = (name: string, ...nets: Wire[]): Port => ({ name, nets })

export function part(id: string, title: string, kind: PartKind, ports: Port[] = []): Part {
  return { id, title, kind, ports, children: [], devices: [] }
}

export function addPart(parent: Part, id: string, title: string, kind: PartKind, ports: Port[] = []): Part {
  const node = part(id, title, kind, ports)
  parent.children.push(node)
  return node
}
