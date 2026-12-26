import { Group, MeshBasicMaterial } from 'three'
import { buildCabin, buildSkids } from './cabin.js'
import { buildTail } from './tail.js'
import { buildRotor } from './rotor.js'
import { palette } from './shapes.js'

// No renderer or browser state. Caller supplies optional painted insignia.
export function createHelicopter(markings = {}) {
  const root = new Group()
  root.name = 'KITE-04'
  const m = {
    ...palette(),
    red: new MeshBasicMaterial({ color: 0xff3126 }),
    green: new MeshBasicMaterial({ color: 0x00ecb8 }),
    light: new MeshBasicMaterial({ color: 0xfff9dd }),
    ...markings,
  }
  const rotor = buildRotor(root, m)
  const cabin = buildCabin(root, m)
  const skids = buildSkids(root, m)
  const { tail, fan } = buildTail(root, m)
  const layers = { ...rotor.layers, cabin, skids, tail }

  function update({ phase = 0, collective = 0.35, cyclic = 0, spread = 0 } = {}) {
    rotor.update({ phase, collective, cyclic, spread })
    cabin.position.y = -spread * 0.24
    skids.position.y = -spread * 1.03
    tail.position.x = spread * 0.73
    tail.position.y = -spread * 0.24
    fan.rotation.z = phase * 3
  }
  update()
  return { root, layers, update }
}
