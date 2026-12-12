import test from 'node:test'
import assert from 'node:assert/strict'
import { refs, LY } from '../src/data.js'
import {
  min,
  max,
  home,
  fraction,
  fromFraction,
  clamp,
  project,
  nearest,
  metric,
  smooth,
  pinch,
} from '../src/scale.js'

test('source dimensions and conversions', () => {
  const lengths = Object.fromEntries(refs.map((r) => [r.id, r.m]))
  assert.equal(lengths.earth, 12756 * 1000)
  assert.equal(lengths.moon, 2 * 1740 * 1000)
  assert.equal(lengths.quark, 0.43e-16 / 100)
  assert.equal(lengths.universe, 92e9 * 9.46e15)
  assert.equal(lengths.universe / LY / 2, 46e9)
  assert.equal(metric(10 ** home), '12,756 km')
  assert.equal(metric(7.5e-6), '7.5 μm')
  assert.equal(metric(1e-35), '1 × 10⁻³⁵ m')
  assert.equal(metric(0.99999999), '1 m')
  assert.equal(metric(1e18), '1 × 10¹⁸ m')
})

test('all anchors are ordered, reachable, sourced, and projected to the ruler', () => {
  for (const [i, ref] of refs.entries()) {
    assert.ok(i === 0 || refs[i - 1].x < ref.x)
    assert.equal(nearest(ref.x), ref)
    assert.ok(ref.sources.length && ref.sources.every(([, url]) => url.startsWith('https:')))
    assert.ok(Math.abs(project(ref.m, ref.x, 375) - 375) < 1e-10)
  }
  assert.equal(fromFraction(-1), min)
  assert.equal(fromFraction(1), max)
  assert.equal(clamp(max + 1), max)
  assert.equal(clamp(min - 1), min)
})

test('entire axis is continuous and logarithmic in both directions', () => {
  let last = min
  for (let i = 1; i <= 10000; i++) {
    const t = i / 10000,
      x = fromFraction(t)
    assert.ok(Math.abs(fraction(x) - t) < 1e-14)
    assert.ok(x > last && x - last < 0.007)
    assert.ok(Math.abs(project(1, x, 200) / project(1, last, 200) - 10 ** (last - x)) < 1e-13)
    last = x
  }
  assert.equal(project(1, pinch(0, 100, 200), 100), 200)
  assert.equal(pinch(min, 100, 200), min)
  for (const [start, end] of [
    [min, max],
    [max, min],
  ]) {
    let x = start
    for (let i = 0; i < 150; i++) {
      const next = smooth(x, end, 16)
      assert.ok(Math.abs(end - next) <= Math.abs(end - x))
      assert.equal(clamp(next), next)
      x = next
    }
    assert.equal(x, end)
  }
})
