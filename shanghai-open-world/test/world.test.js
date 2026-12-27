import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Matrix4, Vector3, Box3 } from 'three'
import { Player } from '../src/player.js'
import { TimeTrial, course } from '../src/flight.js'
import { landmarkCollision, landmarks, Solids, inRiver, stops } from '../src/layout.js'
import { streetLife } from '../src/life.js'
import * as assets from '../assets/index.js'

function city() {
  const solids = new Solids()
  for (const landmark of landmarks) landmarkCollision(solids, landmark)
  return solids
}
test('landmark aperture and lintel match the last ring', () => {
  const solids = city()
  const gate = course.at(-1)
  for (let x = gate.x - 20; x < gate.x + 21; x++) {
    assert.equal(solids.blocked(x, gate.y, gate.z, 0.65, 0.6), false)
  }
  for (const [y, z] of [[250, 94], [212, 94], [231, 73], [231, 115]]) {
    assert.ok(solids.blocked(533, y, z, 0.65, 0.6))
  }
})
test('the full route can be flown through the landmark collision volumes', () => {
  const p = new Player(city()), run = new TimeTrial()
  run.begin(p)
  for (const gate of course) {
    const dx = (gate.x - p.x) / 120, dy = (gate.y - p.y) / 120, dz = (gate.z - p.z) / 120
    for (let i = 0; i < 121; i++) {
      p.move(dx, dy, dz)
      run.advance(p, 1 / 60)
    }
    assert.ok(Math.hypot(p.x - gate.x, p.y - gate.y, p.z - gate.z) < 1.2)
  }
  assert.equal(run.index, course.length)
  assert.ok(run.time > 0)
})
test('missing a gate, returning through it and switching modes', () => {
  const p = new Player(city()), run = new TimeTrial()
  run.begin(p)
  p.y = 100
  p.x = run.goal.x + 1
  run.advance(p, 0.1)
  assert.equal(run.index, 0)
  p.y = run.goal.y
  p.x -= 2
  run.advance(p, 0.1)
  assert.equal(run.index, 1)
  p.change('walk')
  run.advance(p, 0.1)
  assert.equal(run.index, -1)
  assert.ok(!inRiver(p.x, p.z))
})
test('each stop and point above the skyline has a safe road to land on', () => {
  const p = new Player(city())
  for (const stop of stops) {
    assert.equal(p.solids.blocked(stop.x, 0, stop.z, 0.42, 1.8), false)
  }
  for (const pt of landmarks) {
    p.change('fly')
    p.x = pt.x
    p.z = pt.z
    p.y = 340
    p.change('walk')
    assert.equal(p.solids.blocked(p.x, p.y, p.z, 0.42, 1.8), false)
    assert.equal(p.y, 0)
  }
})
test('moving traffic uses the road lanes and stays in the instance budget', () => {
  const scene = new Scene()
  const animate = streetLife(scene)
  const m = new Matrix4(), v = new Vector3()
  for (const x of [-190, 0, 330, 610, 750]) {
    animate({ x, z: -32, y: 0 }, 0.1, 3, 2)
    for (const cars of scene.children.filter(c => c.name === 'Shanghai cab')) {
      assert.ok(cars.count <= cars.instanceMatrix.count)
      for (let i = 0; i < cars.count; i++) {
        cars.getMatrixAt(i, m)
        v.setFromMatrixPosition(m)
        assert.ok(Math.abs(v.x) > 180)
      }
    }
  }
})
test('standalone models have finite bounds, indexed vertex colours and valid normals', () => {
  for (const factory of Object.values(assets)) {
    const model = factory()
    const bounds = new Box3().setFromObject(model)
    assert.ok(Number.isFinite(bounds.getSize(new Vector3()).length()) && !bounds.isEmpty())
    model.traverse(part => {
      if (!part.isMesh) return
      const { position, color, normal } = part.geometry.attributes
      assert.equal(position.count, color.count)
      assert.ok(part.geometry.index.count > 0)
      assert.ok(normal.array.every(Number.isFinite))
    })
  }
})
