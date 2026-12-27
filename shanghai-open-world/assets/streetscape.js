import { Model } from './kit.js'

const black = 0x152833, glass = 0x295170, white = 0xfbf5e7, metal = 0x526563

// Less detailed silhouettes for moving traffic and crowds.
export function taxi(paint = 0x299c9e) {
  const m = new Model()
  m.loft([[0.206, 1.78, 4.18], [0.55, 1.96, 4.418], [0.913, 1.847, 4.127]], paint)
  m.loft([[0.906, 1.762, 3.103, 0, 0.148], [1.483, 1.463, 1.885, 0, 0.246]], glass)
  m.box(0, 1.5, 0.246, 1.495, 0.087, 2.035, white)
  m.box(0, 1.632, -0.29, 0.555, 0.193, 0.262, 0xffd042)
  for (const s of [-1, 1]) {
    m.rod([s * 0.881, 0.905, 0.18], [s * 0.737, 1.483, 0.18], 0.051, black, 4)
    m.box(s * 0.954, 0.661, 0, 0.075, 0.178, 2.767, white)
    for (const d of [-1, 1]) {
      m.rod([s * 0.824, 0.366, 1.329 * d], [s * 1.002, 0.366, 1.329 * d], 0.362, black, 10)
      m.rod([s * 1.003, 0.366, 1.329 * d], [s * 1.018, 0.366, 1.329 * d], 0.2, 0xc0ced3, 8)
    }
    m.box(0.621 * s, 0.648, -2.156, 0.501, 0.187, 0.126, white)
    m.box(0.621 * s, 0.648, 2.156, 0.562, 0.201, 0.126, 0xd0352c)
  }
  return m.mesh('Shanghai cab')
}

export function signal() {
  const m = new Model()
  m.cyl(0, 2.917, 0, 0.129, 0.085, 5.837, metal, 7)
  m.cyl(0, 0.383, 0, 0.185, 0.169, 0.759, black, 7)
  m.rod([0, 5.624, 0], [6.34, 5.624, 0], 0.085, metal)
  m.rod([0, 4.938, 0], [3.016, 5.624, 0], 0.049, metal)
  m.box(5.52, 5.346, 0, 2.148, 0.812, 0.426, black)
  for (let i = 0; i < 3; i++) {
    const x = 4.85 + i * 0.675
    m.rod([x, 5.36, 0.21], [x, 5.36, 0.285], 0.25, [0x713833, 0x6e5930, 0x38ef8f][i], 10)
    m.box(x, 5.677, 0.274, 0.597, 0.041, 0.406, black)
  }
  return m.mesh('Avenue signal')
}

export function kiosk() {
  const m = new Model()
  m.box(0, 1.281, 0, 2.62, 2.56, 1.513, 0x1e6660)
  m.box(0, 1.619, 0, 2.408, 1.113, 1.582, glass)
  m.box(0, 1.063, 0, 2.76, 0.095, 1.984, 0x945d43)
  m.box(0, 1.582, 0, 0.115, 1.13, 1.604, white)
  m.box(0, 2.285, 0, 2.392, 0.179, 1.594, white)
  m.loft([[2.55, 3.19, 2.13], [2.92, 2.67, 1.72]], 0x2d7f71)
  for (let i = -5; i <= 5; i++) {
    const color = i % 2 ? white : 0xfc5f45
    m.box(i * 0.272, 2.337, 1.14, 0.272, 0.083, 0.884, color, 0, 0.42)
    m.box(i * 0.272, 2.082, 1.531, 0.272, 0.179, 0.085, color)
    m.box(i * 0.222, 0.603, 0.769, 0.197, 0.496, 0.063, i % 3 ? 0x94c1b0 : 0xf7d192)
  }
  return m.mesh('News kiosk')
}
