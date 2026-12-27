import { Group } from 'three'
import { Model } from './kit.js'

const black = 0x172033, denim = 0x283957, white = 0xfff7db, red = 0xf34619, orange = 0xff6e1d
const skin = 0xe09a72, hair = 0x392638

function attach(group, part, name, x, y, z) {
  const obj = part.mesh(name)
  obj.position.set(x, y, z)
  group.add(obj)
}

// Models face local -Z, Y points up. Limb origins double as animation pivots in glTF.
export function walker() {
  const root = new Group()
  root.name = 'Riverside runner'
  const m = new Model()
  m.loft([[0, 0.38, 0.28], [0.11, 0.45, 0.33], [0.47, 0.52, 0.32], [0.59, 0.44, 0.25], [0.64, 0.24, 0.24]], [0xb42f22, red, orange, red])
  m.box(0, 0.06, 0, 0.423, 0.063, 0.322, black)
  m.box(0, 0.09, 0, 0.443, 0.018, 0.333, white)
  m.box(0, 0.43, 0, 0.521, 0.072, 0.331, white)
  m.box(0, 0.38, 0, 0.519, 0.024, 0.333, black)
  m.box(0, 0.31, -0.165, 0.022, 0.49, 0.018, black)
  m.cyl(0, 0.67, 0, 0.094, 0.083, 0.2, skin)
  m.oval(0, 0.572, 0.105, 0.238, 0.137, 0.132, 0xc73017, 10)
  m.oval(0, 0.6, 0.12, 0.205, 0.118, 0.139, orange, 10)
  // Cross-body canvas bag, zip, clasp and badge.
  m.rod([-0.202, 0.59, 0.141], [0.173, 0.1, 0.195], 0.044, black, 5)
  m.rod([-0.21, 0.577, 0.14], [-0.204, 0.589, -0.131], 0.04, black)
  m.box(0.046, 0.263, 0.201, 0.305, 0.196, 0.117, 0x1d2d45, 0, 0, -0.28)
  m.box(0.051, 0.293, 0.264, 0.284, 0.014, 0.008, 0x657687, 0, 0, -0.28)
  m.box(0.116, 0.215, 0.263, 0.071, 0.044, 0.008, 0xffb547, 0, 0, -0.28)
  m.oval(0, 0.812, -0.023, 0.148, 0.188, 0.145, skin, 12)
  m.oval(0, 0.864, 0.023, 0.165, 0.163, 0.158, hair, 12)
  for (const s of [-1, 1]) {
    m.oval(s * 0.148, 0.797, 0, 0.023, 0.051, 0.035, skin, 8)
    m.box(s * 0.057, 0.824, -0.155, 0.036, 0.023, 0.015, hair)
    m.box(s * 0.056, 0.853, -0.153, 0.055, 0.01, 0.012, hair)
  }
  m.oval(0, 0.931, -0.006, 0.184, 0.128, 0.186, white, 12)
  m.cyl(0, 0.917, -0.006, 0.183, 0.179, 0.055, white, 14)
  m.oval(0, 0.897, -0.171, 0.162, 0.019, 0.136, black, 12)
  m.box(0, 0.917, 0.171, 0.106, 0.041, 0.018, black)
  m.oval(0, 1.054, 0, 0.024, 0.012, 0.024, red, 8)
  attach(root, m, 'Jacket', 0, 0.864, 0)
  for (const s of [-1, 1]) {
    const leg = new Model()
    leg.cyl(0, -0.203, 0, 0.103, 0.123, 0.42, denim, 9)
    leg.oval(0, -0.407, -0.003, 0.102, 0.103, 0.102, denim, 8)
    leg.cyl(0, -0.602, 0.018, 0.071, 0.105, 0.39, 0x223452, 9)
    leg.cyl(0, -0.737, 0.018, 0.081, 0.082, 0.06, black, 9)
    leg.box(0, -0.802, -0.039, 0.167, 0.115, 0.287, white)
    leg.box(0, -0.832, -0.04, 0.177, 0.051, 0.301, 0xbfcbd1)
    leg.box(0, -0.784, 0.066, 0.174, 0.055, 0.091, red)
    attach(root, leg, 'Leg' + s, s * 0.113, 0.866, 0)
    const arm = new Model()
    arm.oval(0, 0, 0, 0.118, 0.119, 0.134, orange, 10)
    arm.rod([0, 0, 0], [s * 0.056, -0.315, 0.046], 0.117, red, 9, 0.097)
    arm.cyl(s * 0.021, -0.11, 0.014, 0.116, 0.117, 0.068, white, 10)
    arm.cyl(s * 0.029, -0.165, 0.023, 0.114, 0.115, 0.025, black, 10)
    arm.rod([s * 0.055, -0.29, 0.044], [s * 0.061, -0.553, -0.061], 0.1, red, 9, 0.079)
    arm.cyl(s * 0.061, -0.54, -0.061, 0.081, 0.083, 0.06, black, 10)
    arm.oval(s * 0.061, -0.621, -0.075, 0.072, 0.108, 0.075, skin, 8)
    attach(root, arm, 'Arm' + s, s * 0.263, 1.339, 0)
  }
  return root
}

export function gull() {
  const root = new Group()
  root.name = 'Black-tipped gull'
  const m = new Model()
  m.oval(0, 0, 0, 0.136, 0.134, 0.385, white, 12)
  m.oval(0, 0.07, 0.035, 0.128, 0.087, 0.314, 0xc3d5dd, 12)
  m.oval(0, 0.086, -0.316, 0.107, 0.114, 0.146, white, 12)
  m.rod([0, 0.07, -0.403], [0, 0.048, -0.571], 0.046, 0xff9a22, 6, 0.005)
  for (const s of [-1, 1]) {
    m.oval(s * 0.088, 0.104, -0.38, 0.014, 0.019, 0.019, black, 8)
    for (let i = 0; i < 4; i++) m.oval(s * i * 0.044, 0.008, 0.39, 0.062, 0.028, 0.26, white, 8, 0.17 * s * i)
    const wing = new Model()
    const rim = [[0, 0, -0.176], [0.47, 0.153, -0.196], [0.72, 0.188, -0.12], [1.25, 0.087, 0.346],
      [0.71, 0.161, 0.213], [0.46, 0.129, 0.221], [0, 0, 0.226]]
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i].slice(), b = rim[(i + 1) % rim.length].slice()
      a[0] *= s
      b[0] *= s
      const order = s === 1 ? [b, a] : [a, b]
      const paint = i === 2 || i === 3 ? black : i > 3 ? white : 0xe5eef2
      wing.face([[0.49 * s, 0.206, 0], ...order], paint)
      wing.face([[0.49 * s, 0.083, 0], ...order.reverse()], paint)
    }
    for (let i = 0; i < 6; i++) wing.oval(s * (0.761 + 0.081 * i), 0.151 - i * 0.012, 0.142 + i * 0.038, 0.057, 0.018, 0.114, black, 6, s * 0.77)
    attach(root, wing, 'Wing' + s, s * 0.062, 0.02, 0)
  }
  attach(root, m, 'Gull', 0, 0, 0)
  return root
}
