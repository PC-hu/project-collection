import { Color, MeshStandardMaterial } from 'three'
import { Model, random } from './kit.js'

const gold = new MeshStandardMaterial({
  name: 'Champagne solar glass', roughness: 0.16, metalness: 0.6, vertexColors: true,
})
const frame = new MeshStandardMaterial({
  name: 'Bronze anodised panels', roughness: 0.43, metalness: 0.35, vertexColors: true,
})
const stone = new MeshStandardMaterial({
  name: 'Travertine', roughness: 0.81, vertexColors: true,
})

// The river facade is a shallow bow. The back and side returns are straight.
// The changing normals of the individual panes pick up the environment.
export function aurora() {
  const m = new Model(), rand = random(133), pane = new Color()
  const width = 30, bays = 30
  const edge = (i, y, lift = 0) => {
    const u = 2 * i / bays - 1
    return [width * u / 2, y, 8.16 + 3.08 * (1 - u * u) + lift]
  }
  function strip(i, k, bottom, top, lift, paint) {
    m.face([edge(i, bottom, lift), edge(k, bottom, lift), edge(k, top, lift), edge(i, top, lift)], paint)
  }
  m.surface(stone)
  m.box(0, 0.32, 0, 32.5, 0.64, 24.25, 0x867464)
  m.box(0, 2.11, -0.23, 31.7, 3.64, 22.8, 0x514942)
  m.box(0, 4.08, 0, 32.5, 0.54, 24.25, 0xad937e)
  for (let i = -7; i <= 7; i++) m.box(i * 2.13, 2.14, 11.27, 0.36, 3.34, 0.66, 0xa68b6e)
  m.surface(gold)
  m.box(0, 49.77, -1.28, width, 91.34, 18.71, 0x93764e)
  for (let i = 0; i < bays; i++) {
    const sheen = 1 - 0.16 * (i / bays) - 0.056 * Math.sin(i * 0.68)
    for (let j = 0; j < 30; j++) {
      const y = 4.3 + 3.05 * j
      const louvre = j === 25 || j === 24
      pane.set(louvre ? 0x4c4943 : j >= 26 ? 0xe4bb79 : 0xd3b785)
      pane.multiplyScalar(sheen * (0.92 + rand() * 0.13) * (0.61 + 0.39 * Math.min(1, j / 6)))
      strip(i, i + 1, y, y + 3.05, 0, pane)
    }
  }
  m.surface(frame)
  for (let i = 0; i < bays; i++) {
    const a = i % 5 === 0 ? 0.049 : 0.027
    strip(i, i + a, 4.3, 95.8, 0.033, 0x806e59)
    for (let j = 0; j < 27; j++) {
      const y = 4.3 + 3.05 * j
      strip(i, i + 1, y, y + (j >= 24 ? 0.65 : 0.57), 0.041, j >= 24 ? 0xd5af70 : 0xa59b83)
      strip(i, i + 1, y + 0.52, y + 0.61, 0.052, 0x958577)
    }
    strip(i, i + 1, 95.47, 96, 0.07, 0xc5a071)
    m.face([edge(i, 95.88), edge(i + 1, 95.88), [0, 95.88, 0]], 0x735c43)
  }
  for (const side of [-1, 1]) {
    m.box(side * 14.83, 50, -2.2, 0.46, 91.6, 17.43, 0x766147)
    m.box(side * 15.61, 47.8, -5.46, 1.96, 87.4, 6.33, 0x745735)
    for (let i = 0; i < 30; i++) {
      const y = 4.38 + i * 3.05
      m.box(side * 15.06, y, -1.254, 0.29, 0.55, 18.64, 0xbd935a)
      if (side === 1) m.box(0, y, -10.64, 30.1, 0.49, 0.12, 0x5b5551)
    }
  }
  m.box(0, 95.63, -1.31, 30.1, 0.5, 18.77, 0x796b59)
  m.box(0, 81.48, 11.31, 11.8, 5.19, 0.27, 0x322e2d)
  for (const dx of [-5.93, -1.92, 1.92, 5.93]) m.box(dx, 81.48, 11.54, 0.43, 5.45, 0.5, 0xaa8c5c)
  for (const y of [78.73, 81.41, 84.2]) m.box(0, y, 11.61, 12.2, 0.29, 0.39, 0xa4875c)
  return m.mesh('Aurora Plaza')
}
