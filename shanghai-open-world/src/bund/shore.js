import { Model, random } from '../../assets/kit.js'
import { riverCrown } from '../../assets/planting.js'
import { atDepth, frame } from './lens.js'
import { finish } from './materials.js'
import { conference } from '../../assets/conference.js'

// Align the long axis with the two globe centres in the reference. Keep
// playable dimensions and the off-axis camera independent of each other.
export function conventionCentre() {
  const left = atDepth(339, 929, 790), right = atDepth(516, 921, 741)
  const building = conference(1)
  building.position.set((left.x + right.x) / 2, 0, (left.z + right.z) / 2)
  building.rotation.y = -Math.atan2(right.z - left.z, right.x - left.x)
  return building
}

// The promenade bends away to the south. Positive setbacks move a point
// inland along its sightline and keep the far edge of the piers aligned.
function bank(u, setback = 0) {
  const d = 538 + 0.000147 * (u - 700) ** 2 + Math.max(0, u - 1280) ** 2 * 0.00028
  return atDepth(u, frame.horizon, d + setback)
}

function edge(u, h, setback = 0) {
  const { x, z } = bank(u, setback)
  return [x, h, z]
}

function landings(m) {
  const rand = random(70)
  const band = (a, b, y0, y1, setback, color) => m.face([
    edge(a, y0, setback), edge(b, y0, setback), edge(b, y1, setback), edge(a, y1, setback),
  ], color)
  for (const [a, b] of [[18, 156], [444, 503], [961, 1018], [1361, 1470], [1506, 1591], [1650, 1760]]) {
    // Floating platforms, dark waterline, individual fenders and bollards.
    for (let u = a; u < b; u += 9) {
      band(u, u + 9, 0, 0.81, -8, 0x2a2322)
      band(u, u + 9, 0.81, 1.46, -8, 0xa59e91)
      m.face([edge(u, 1.46, -8), edge(u + 9, 1.46, -8), edge(u + 9, 1.46), edge(u, 1.46)], 0x706764)
      const [x, y, z] = edge(u, 1.23, -8.43)
      m.cyl(x, y, z, 0.197, 0.215, 1.58, 0x262322, 6)
      m.oval(x, 0.69, z, 0.46, 0.44, 0.31, 0x181517)
    }
  }
  for (const [a, b, paint] of [[31, 95, 0x7a453e], [449, 486, 0x14604e], [1516, 1589, 0xc9beb1]]) {
    for (let u = a; u < b; u += 11) {
      m.rod(edge(u, 1.47, -6), edge(u, 6.86, -6), 0.135, 0xbcb1a3, 5)
      band(u, u + 11, 5.75, 6.64, -6, paint)
      if (a === 449) band(u, u + 11, 1.4, 5.76, -6, paint)
    }
  }
  band(1367, 1468, 3, 8.76, -1, 0x807879)
  for (let i = 0; i < 9; i++) {
    const h = 1.47 + i * 0.28
    band(989, 1002, h, h + 0.3, -6 + i * 0.46, i % 2 ? 0xc1b4a0 : 0x746861)
  }
  for (const u of [1615, 1627, 1660, 1674, 1705, 1722, 1747]) {
    const { x, z } = bank(u, 2)
    m.cyl(x, 4.4, z, 0.069, 0.052, 3, 0xcbc2b9, 5)
    m.cyl(x, 6, z, 2.04, 0.28, 0.69, u < 1640 ? 0x99212b : 0x23406e, 8)
  }
  const ferry = bank(1880, -23)
  m.loft([[0, 24, 6, ferry.x, ferry.z], [1.76, 29, 7, ferry.x, ferry.z]], 0x56332e)
  m.box(ferry.x, 3.86, ferry.z, 23, 4.43, 6.91, 0xdacdb6)
  m.loft([[6, 24, 7, ferry.x, ferry.z], [8, 14, 4, ferry.x, ferry.z]], 0xad5242)
  for (let i = -4; i <= 4; i++) m.box(ferry.x + i * 2.51, 4.51, ferry.z + 3.47, 2, 1.48, 0.22, 0x473d38)
  const coats = [0x212024, 0x334057, 0x841320, 0xb28a66, 0x433a36, 0xb3a8a1]
  for (const [a, b, count] of [[300, 613, 25], [628, 912, 59], [1005, 1198, 28], [1377, 1465, 32], [1500, 1773, 28]]) {
    for (let i = 0; i < count; i++) {
      const { x, z } = bank(a + rand() * (b - a), a === 1377 ? -1.26 : 0.15 + rand())
      const h = 1.44 + rand() * 0.31
      m.cyl(x, 3.51, z, 0.152, 0.169, 0.91, 0x232027, 4)
      m.cyl(x, 3.85 + h * 0.225, z, 0.248, 0.189, h * 0.53, coats[Math.floor(rand() * coats.length)], 5)
      m.oval(x, 3.2 + h, z, 0.143, 0.166, 0.143, 0x412a22)
    }
  }
}

export function riverbank(scene) {
  scene.add(conventionCentre())
  const quay = new Model(), foliage = new Model(), rand = random(221)
  const twigs = random(38)
  const colors = [0x1c231d, 0x2a301e, 0x323c20, 0x464724, 0x445227, 0x49352a]
  for (let i = -4; i < 196; i++) {
    const u = i * 10, v = u + 10
    for (const [low, high, color] of [[0, 0.95, 0x302b29], [0.95, 2.11, 0x887f75], [2.11, 2.57, 0x3b4036],
      [2.57, 3.11, 0xb7ab9f]]) {
      quay.face([edge(u, low), edge(v, low), edge(v, high), edge(u, high)], color)
    }
    quay.rod(edge(u, 4), edge(v, 4), 0.067, 0xa19791)
    quay.rod(edge(u, 3), edge(u, 4), 0.075, 0x544c44)
    if (i % 6 === 0) {
      const { x, z } = bank(u)
      quay.cyl(x, 5.3, z, 0.091, 0.064, 4.5, 0x473c37, 5)
      quay.oval(x, 7.63, z, 0.245, 0.28, 0.245, 0xe6d9c0)
    }
    quay.face([edge(u, 3.11), edge(v, 3.11), edge(v, 3.11, 146), edge(u, 3.11, 146)], 0x5b594b)
    if (i % 11 < 9 && u > 260 && u < 1350) {
      quay.face([edge(u, 3.11, 1), edge(v, 3.11, 1), edge(v, 4.31, 1), edge(u, 4.31, 1)], 0x414911)
      quay.face([edge(u, 4.31, 1), edge(v, 4.31, 1), edge(v, 4.31, 6), edge(u, 4.31, 6)], 0x818822)
    }
    if (rand() < 0.105 || i < 16) continue
    const r = (1.6 + rand() * 3.1) * (i > 126 ? 1.56 : 1)
    const { x, z } = bank(u + rand() * 3, 8 + rand() * 14)
    quay.cyl(x, 6, z, 0.38, 0.25, 6, 0x2f231d, 5)
    const y = 7.8 + r * 0.43
    riverCrown(foliage, x, y, z, r, rand, colors)
    for (let branch = 0; branch < 12; branch++) {
      const a = branch * Math.PI / 6
      const k = 0.26 + twigs() * 0.39
      const light = colors[1 + Math.floor(twigs() * 5)]
      const dx = Math.sin(a) * r * 1.43, dy = Math.cos(a) * r * 0.92
      foliage.oval(x + dx, y + dy + r * 0.57, z + 1.09 * r, k * r, 0.74 * k * r, 0.49 * r, light, 0, a)
    }
  }
  landings(quay)
  scene.add(quay.mesh('Embankment', finish(0.75, 0.03)), foliage.mesh('Binjiang tree line', finish(0.94, 0)))
}
