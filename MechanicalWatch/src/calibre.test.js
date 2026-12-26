import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Calibre,
  axis,
  corrector,
  lock,
  pallet,
  escapeTeeth,
  TAU,
  capacity,
  going,
  motion,
  winding,
} from './calibre.js'
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)
test('each half oscillation gates half a tooth; train locks outside lift', () => {
  const m = new Calibre()
  m.advance(0.08)
  close(m.sample().ticks, 0)
  m.advance(0.02)
  close(m.sample().ticks, 0.5)
  m.advance(0.02)
  close(m.sample().ticks, 1)
  m.advance(0.08)
  close(m.sample().angles.escape, TAU / 30)
  m.step()
  close(m.sample().angles.escape, TAU / 15)
})
test('one hour, including small seconds and the motion work', () => {
  const m = new Calibre()
  m.setting = 0
  m.advance(3600)
  const a = m.sample().angles
  for (const [key, turns] of Object.entries({
    drum: 1 / 6,
    center: -1,
    third: 8,
    fourth: -60,
    escape: 600,
    cannon: -1,
    minute: 1 / 3,
    hour: -1 / 12,
    seconds: -60,
  }))
    close(a[key], turns * TAU)
})
test('every driven pair stays in mesh through winding, running and hand setting', () => {
  const m = new Calibre()
  m.wind()
  m.advance(8.102)
  m.setting += 180
  const { angles } = m.sample()
  for (const [a, b] of [...going, ...motion, corrector, ...winding]) {
    const [x, y] = axis[a.id],
      [u, v] = axis[b.id]
    close(a.r + b.r, Math.hypot(x - u, y - v))
    close(a.r / a.n, b.r / b.n)
    const line = Math.atan2(v - y, u - x)
    const tooth = (line - a.angle - angles[a.id]) * a.n
    const gap = (line + Math.PI - b.angle - angles[b.id]) * b.n
    close(Math.cos(tooth + gap), -1)
  }
})
test('finite reserve, stop, restart, winding limit and reduced amplitude', () => {
  const m = new Calibre(1)
  close(capacity, 36 * 3600 * 5)
  close(m.wind(), 0)
  const start = m.sample()
  m.advance(40 * 3600)
  close(m.sample().ticks, capacity)
  close(m.sample().angles.ratchet, start.angles.ratchet)
  assert.ok(m.sample().amplitude < start.amplitude)
  m.step()
  close(m.sample().ticks, capacity)
  m.wind()
  m.step()
  close(m.sample().ticks, capacity + 1)
})
test('setting uses the cannon clutch; the going train and seconds hand do not jump', () => {
  const m = new Calibre()
  m.advance(120.4)
  const { angles: a } = m.sample()
  m.setMinutes(60)
  const { angles: b } = m.sample()
  close(a.seconds, b.seconds)
  close(a.center, b.center)
  close(a.cannon - b.cannon, TAU)
  close(a.hour - b.hour, TAU / 12)
  close(a.setter - b.setter, (TAU * 12) / 28)
})
test('the two locked fork positions land on alternate escape teeth', () => {
  const m = new Calibre()
  for (let beat = 0; beat < 30; beat++) {
    const {
      angles: { escape, lever },
    } = m.sample()
    const [x, y] = pallet(beat % 2 ? -1 : 1)
    const dx = lock.leverArm + x * Math.cos(lever) - y * Math.sin(lever)
    const dy = x * Math.sin(lever) + y * Math.cos(lever)
    close(Math.hypot(dx, dy), lock.radius)
    close(Math.cos((Math.atan2(dy, dx) - escape - lock.halfSpan) * escapeTeeth), 1)
    m.step()
  }
})
