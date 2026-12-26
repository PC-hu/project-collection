import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advanceFlight, beacons, emitPulse, newFlight, terrainHeight } from './rules.js'

const idle = { forward: 0, side: 0, lift: 0, turn: 0, sensitivity: 1 }
function advance(flight, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds * 60); i++)
    advanceFlight(flight, { ...idle, ...input }, 1 / 60)
}

test('takes off, moves relative to heading, hovers and lands on terrain', () => {
  const flight = newFlight()
  advance(flight, 1, { forward: 1 })
  assert.equal(flight.x, 0)
  advance(flight, 1, { lift: 1 })
  assert.equal(flight.landed, false)
  assert.ok(flight.y > 7)
  advance(flight, 1, { forward: 1 })
  assert.ok(flight.x < -17)
  assert.equal(flight.z, 0)
  advance(flight, 1, { turn: -1 })
  assert.ok(flight.yaw < -1.5)
  const height = flight.y
  advance(flight, 1, { forward: 1 })
  assert.ok(flight.z < -17)
  assert.ok(Math.abs(flight.y - height) < 0.02)
  const x = flight.x
  advance(flight, 1, { side: 1 })
  assert.ok(flight.x > x + 17)
  advance(flight, 4, { lift: -1 })
  assert.equal(flight.y, terrainHeight(flight.x, flight.z))
  assert.equal(flight.landed, true)
  assert.equal(flight.vy, 0)
})

test('pulses start in the air, expand to the active beacon only and cool down', () => {
  const flight = newFlight()
  assert.equal(emitPulse(flight), false)
  advance(flight, 1, { lift: 1 })
  assert.equal(emitPulse(flight), true)
  assert.equal(emitPulse(flight), false)
  advance(flight, 1.3)
  assert.equal(flight.score, 0)
  const second = beacons[1]
  Object.assign(flight, { x: second.x, y: second.y - 1.5, z: second.z })
  emitPulse(flight)
  advance(flight, 1.3)
  assert.equal(flight.visited, 0)
  for (const beacon of beacons) {
    Object.assign(flight, { x: beacon.x + 10, y: beacon.y - 1.5, z: beacon.z })
    assert.equal(emitPulse(flight), true)
    advance(flight, 0.1)
    assert.equal(flight.score, beacons.indexOf(beacon) * 100)
    advance(flight, 1.2)
  }
  assert.equal(flight.pulse, null)
  assert.equal(flight.visited, 4)
  assert.equal(flight.score, 400)
})

test('settles the challenge once after landing on the starting pad', () => {
  const flight = { ...newFlight(), visited: 4, score: 400, started: true, x: -24, y: 8 }
  advance(flight, 2, { lift: -1 })
  assert.equal(flight.complete, false)
  Object.assign(flight, { x: 0, z: 0, y: 10 })
  advance(flight, 2, { lift: -1 })
  assert.equal(flight.complete, true)
  assert.equal(flight.score, 550)
  const time = flight.elapsed
  advance(flight, 2)
  assert.equal(flight.score, 550)
  assert.equal(flight.elapsed, time)
  assert.equal(newFlight().score, 0)
})

test('turn sensitivity changes yaw and arena bounds contain continuous input', () => {
  const flight = newFlight()
  advance(flight, 1, { turn: 1, sensitivity: 0.5 })
  assert.ok(Math.abs(flight.yaw - 0.775) < 1e-6)
  advance(flight, 1, { turn: -1, sensitivity: 0.5 })
  advance(flight, 20, { lift: 1, forward: 1 })
  assert.equal(flight.x, -178)
  assert.equal(flight.y, 51)
})
