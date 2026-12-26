import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { buildRotor } from './rotor.js'
import { palette, tau } from './shapes.js'

const root = new Group()
const { layers, update } = buildRotor(root, palette())
const pose = { phase: 0, collective: 0.3, cyclic: 0, spread: 0 }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`)
function pitch(changes) {
  update({ ...pose, ...changes })
  return layers.blades.children.map((arm) => arm.children[0].rotation.x)
}

test('collective moves the whole plate and rolls all blades together', () => {
  const low = pitch({ collective: 0 })
  const y = layers.plate.position.y
  const high = pitch({ collective: 1 })
  assert.ok(layers.plate.position.y > y)
  assert.ok(high[0] > low[0])
  for (let i = 1; i < 4; i++) near(high[i] - low[i], high[0] - low[0])
})

test('the plate tilt stays fixed as blades travel through the cycle', () => {
  const initial = pitch({ cyclic: 1 })
  assert.ok(initial[0] > initial[2])
  const tilt = layers.plate.quaternion.clone()
  for (const step of [1, 2, 3, 4]) {
    const next = pitch({ cyclic: 1, phase: (step * tau) / 4 })
    near(tilt.angleTo(layers.plate.quaternion), 0)
    next.forEach((angle, i) => near(angle, initial[(i + step) % 4]))
  }
})

test('links meet their joints even under an external aircraft transform', () => {
  root.position.set(3, -4, 2)
  root.rotation.z = 0.6
  root.scale.setScalar(0.4)
  for (const phase of [0, 0.34, 4.72]) {
    pitch({ phase, cyclic: 0.84, collective: 0.95 })
    const rotating = layers.plate.getObjectByName('rotating')
    layers.links.children.forEach((link, i) => {
      const cuff = layers.head.getObjectsByProperty('name', 'pivot')[i].children[0]
      const [base, tip] = link.children.slice(2)
      const socket = new Vector3(0.405, 0.05, -0.17).applyAxisAngle(new Vector3(0, 1, 0), (i * tau) / 4)
      near(rotating.localToWorld(socket).distanceTo(base.getWorldPosition(new Vector3())), 0)
      const horn = cuff.localToWorld(new Vector3(0.51, 0, -0.23))
      near(horn.distanceTo(tip.getWorldPosition(new Vector3())), 0)
    })
  }
})

test('exploded layers separate and return to the assembled pose', () => {
  pitch({})
  const heights = () => [layers.plate, layers.head, layers.blades].map((o) => o.position.y)
  const assembled = heights()
  pitch({ spread: 1 })
  const [plate, hub, wing] = heights()
  assert.ok(plate > assembled[0] && hub > plate && wing > hub)
  pitch({})
  assert.deepEqual(heights(), assembled)
})
