import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, boundary, floor, jump, move, place, tiers, views } from './src/navigation.mjs'

const start = (index = 0) => {
  const player = {}
  place(player, views[index])
  return player
}

function walk(p, right = 0, forward = 1, run = false, steps = 60) {
  for (let i = 0; i < steps; i++) advance(p, right, forward, run, 1 / 60)
}

test('walk, strafe, sprint and move relative to the camera without a diagonal bonus', () => {
  const p = start(),
    q = start(),
    r = start()
  walk(p)
  walk(q, 1, 1)
  r.yaw = -Math.PI / 2
  walk(r, 0, 1, true)
  assert.ok(p.z < -10)
  assert.ok(Math.abs(Math.hypot(q.x, q.z + 6) - (-6 - p.z)) < 1e-6)
  assert.ok(r.x > 9 && Math.abs(r.z + 6) < 1e-6)
})

test('jump follows a single arc with no double jump, also on stands', () => {
  for (const index of [0, 2]) {
    const p = start(index),
      base = p.y
    jump(p)
    walk(p, 0, 0, false, 20)
    assert.ok(p.y > base + 1 && p.inAir)
    const before = p.vy
    jump(p)
    assert.equal(p.vy, before)
    walk(p, 0, 0, false, 35)
    assert.equal(p.y, base)
    assert.ok(!p.inAir)
  }
})

test('stage barrier stops a sprint from the front and from the side', () => {
  const p = start(1)
  p.yaw = 0
  walk(p, 0, 1, true, 240)
  assert.equal(p.z, -47.8)
  move(p, -40, 0)
  move(p, 0, -8)
  walk(p, 1, 0, true, 120)
  assert.equal(p.x, -39.7)
  walk(p, 0, -1, true, 1200)
  assert.ok(Math.abs(Math.hypot(p.x, p.z) - 108) < 1e-6)
})

test('tier ramps connect the floor, concourse and upper rows at each angle', () => {
  for (let a = 0; a < 2 * Math.PI; a += 0.075) {
    const { r, middle, concourse, lo, hi } = tiers(a)
    const height = (radius) => floor(Math.sin(a) * radius, Math.cos(a) * radius)
    assert.ok(r >= 51 - 1e-8 && r <= 89 + 1e-8 && boundary(a) === r)
    assert.ok(Math.abs(height(r)) < 1e-6)
    assert.ok(Math.abs(height(middle) - lo) < 1e-6)
    assert.ok(Math.abs(height(concourse) - lo - 2.8) < 1e-6)
    assert.ok(Math.abs(height(109) - hi) < 1e-6)
  }
})

test('return from aerial view resets velocity, jump state and floor height', () => {
  const p = start(3)
  jump(p)
  walk(p, 0, 1, true)
  assert.ok(p.aerial && !p.inAir && p.y === views[3].y && p.z < views[3].z)
  place(p, views[0])
  assert.deepEqual(p, start())
})
