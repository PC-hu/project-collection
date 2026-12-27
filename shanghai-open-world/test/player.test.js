import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/player.js'
import { bank, inRiver, Solids, stops } from '../src/layout.js'

function run(p, input, steps = 180) {
  for (let i = 0; i < steps; i++) p.step(1 / 60, input)
}
test('water stops walkers, birds cross it and can always land', () => {
  const p = new Player(new Solids())
  run(p, { forward: 1, boost: true })
  assert.ok(p.x < -bank && p.x > -bank - 1)
  p.change('fly')
  run(p, { forward: 1, up: true })
  assert.ok(p.y > 35 && inRiver(p.x, p.z))
  p.change('walk')
  assert.ok(p.y === 0 && !inRiver(p.x, p.z))
})
test('summon a car on either shore or drive across the bridge and brake', () => {
  const p = new Player(new Solids())
  for (const stop of stops) {
    p.travel(stop)
    p.change('drive')
    assert.ok(!inRiver(p.x, p.z))
  }
  p.travel(stops[3])
  p.change('drive')
  run(p, { forward: 1 }, 540)
  run(p, { up: true }, 60)
  assert.ok(p.x > bank)
  assert.equal(p.speed, 0)
})
test('a narrow fence cannot be skipped at speed and flight clears its top', () => {
  const solids = new Solids()
  solids.add(0, 0, 10, 0.1, 8)
  const p = new Player(solids)
  p.change('fly')
  p.x = 0
  p.z = 6
  p.move(0, 0, -24)
  assert.ok(p.z > 0)
  p.move(0, 6, -24)
  assert.ok(p.z < 0)
})
