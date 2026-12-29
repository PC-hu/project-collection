import { Color, DoubleSide, MeshStandardMaterial } from 'three'
import { Model, random } from './kit.js'

const tau = Math.PI * 2
const leaves = new MeshStandardMaterial({ name: 'Leaves', roughness: 0.89, vertexColors: true, side: DoubleSide })
const wood = new MeshStandardMaterial({ name: 'Plane bark', roughness: 0.94, vertexColors: true })
const castIron = new MeshStandardMaterial({ name: 'Iron grate', roughness: 0.73, metalness: 0.41, vertexColors: true })
const ceramic = new MeshStandardMaterial({ name: 'Decorative cast stone', roughness: 0.71, vertexColors: true })
const greens = [0x25371b, 0x3e531e, 0x546627, 0x657131, 0x82903d]
const autumn = [0x544824, 0x78602c, 0xa37032, 0xb08a3d, 0xc89542, 0x9b8a36]

// A folded pointed leaf, two triangles with a common midrib. No alpha
// blending or cutout texture is required in the game or the exported GLB.
function leaf(m, x, y, z, angle, width, rise, color) {
  const u = Math.cos(angle) * width, v = Math.sin(angle) * width
  const root = [x, y, z], tip = [x + u * 2, y + rise, z + v * 2]
  const h = y + rise * 0.48 + 0.32 * width
  m.face([root, [x + u - 0.65 * v, h, z + v + 0.65 * u], tip], color)
  m.face([tip, [x + u + 0.65 * v, h, z + v - 0.65 * u], root], color)
}

// Shared, asymmetrical distant crowns for the two scales of the riverfront.
export function riverCrown(m, x, y, z, r, rand, palette) {
  m.oval(x, y - r * 0.24, z, r * 1.3, r * 0.72, r, palette[0])
  for (let i = 0; i < 8; i++) {
    const a = tau * i / 8 + rand() * 0.48
    const w = r * (0.61 + rand() * 0.59)
    const shade = i < 2 ? 0 : Math.floor(rand() * palette.length)
    m.oval(x + r * Math.cos(a), y + r * (rand() - 0.2), z + r * Math.sin(a),
      w, w * 0.83, w * 0.88, palette[shade], 0, a)
  }
  m.oval(x + r * (rand() - 0.5), y + r * 0.82, z, r * 0.98, r * 0.69, r * 0.83, palette[2])
}

export function planeTree(seed = 3, detail = true) {
  const m = new Model(), rand = random(seed), fleck = random(seed + 900)
  const bark = 0x66523f, tint = new Color()
  if (detail) {
    m.surface(castIron)
    m.cyl(0, -0.013, 0, 0.991, 0.987, 0.046, 0x403632, 32)
    for (const r of [0.58, 0.731, 0.956]) {
      const arc = i => [r * Math.sin(i * tau / 32), 0.017, r * Math.cos(i * tau / 32)]
      for (let i = 0; i < 32; i++) m.rod(arc(i), arc(i + 1), 0.021, 0x76706b, 4)
    }
    for (let i = 0; i < 24; i++) {
      const a = i * tau / 24
      m.box(Math.sin(a) * 0.769, 0.018, Math.cos(a) * 0.769, 0.041, 0.032, 0.401, 0x625d56, a)
    }
    m.surface(wood)
  }
  m.cyl(0, 0.58, 0, 0.304, 0.25, 1.16, 0xb4a99b, 10)
  m.rod([0, 1.14, 0], [0.078, 3.25, -0.11], 0.25, bark, 9, 0.18)
  if (detail) {
    // Root flare and mottling on the lifted trunk.
    for (let i = 0; i < 7; i++) {
      const a = i * tau / 7
      m.rod([0.41 * Math.cos(a), -0.05, 0.41 * Math.sin(a)], [0, 0.6, 0], 0.113, 0xa79781, 5, 0.04)
      const point = h => {
        const t = (h - 1.14) / 2.11, r = 0.255 - t * 0.07
        return [0.078 * t + r * Math.cos(a), h, -0.11 * t + r * Math.sin(a)]
      }
      m.rod(point(1.19 + fleck() * 0.52), point(2.04 + fleck() * 0.81), 0.034, i % 2 ? 0x867156 : 0x554432, 5, 0.013)
    }
  }
  const tips = []
  for (let i = 0; i < 8; i++) {
    const a = (i + rand() * 0.54) * tau / 8
    const length = i === 7 ? 0.41 : 1.73 + rand() * 0.82
    const h = i === 7 ? 7.56 : 5.56 + rand() * 1.25
    const knee = [Math.cos(a) * length * 0.54, h * 0.66, Math.sin(a) * length * 0.49]
    m.rod([0.05, 2.45 + rand() * 0.68, -0.06], knee, 0.136, bark, 6, 0.089)
    for (let j = 0; j < 3; j++) {
      const b = a + (j - 1) * (i === 7 ? 2.08 : 0.43)
      const reach = length + rand() * 0.71, r = 0.85 + rand() * 0.56
      const tip = [Math.cos(b) * reach, h + (j === 1 ? 0.74 : -0.38) + rand() * 0.5, Math.sin(b) * reach]
      if (detail || j === 1) m.rod(knee, tip, 0.087, 0x4b392d, 5, 0.027)
      tips.push({ tip, r, shade: (j === 1 ? 3 : 1) + Math.floor(rand() * 3) })
    }
  }
  if (detail) m.surface(leaves)
  for (const { tip: [x, y, z], r, shade } of tips) {
    const mass = detail ? r * 0.88 : r * 1.18
    m.oval(x, y, z, mass, mass, mass * 0.98, autumn[shade], 0, x)
    if (!detail) continue
    for (let i = 0; i < 66; i++) {
      const a = i * 2.4, v = fleck() * 2 - 1
      const w = r * (0.84 + fleck() * 0.22) * Math.sqrt(1 - v * v)
      const px = x + Math.cos(a) * w, py = y + r * v * 0.96, pz = z + Math.sin(a) * w
      tint.set(autumn[Math.floor(fleck() * autumn.length)]).multiplyScalar(0.95 + v * 0.31)
      if (i % 10 === 0) m.oval(px, py, pz, r * 0.271, r * 0.25, r * 0.277, tint, 0, a)
      for (let j = 0; j < 2; j++) leaf(m, px, py, pz, a + j - 0.52, 0.068 + fleck() * 0.1, (fleck() - 0.6) * 0.36, tint)
    }
  }
  return m.mesh('London plane')
}

export function planter(detail = true) {
  const m = new Model(), rand = random(726)
  const stone = 0xd1bd9f, lip = 0xb29b83, bronze = 0x483b35
  m.surface(ceramic)
  m.box(0, 0.035, 0, 2.61, 0.07, 0.82, bronze)
  m.box(0, 0.106, 0, 2.03, 0.092, 0.59, 0x675449)
  m.loft([[0.137, 2.52, 0.74], [0.51, 2.95, 0.963], [0.56, 3.03, 1.03]], [stone, lip])
  if (detail) for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.905
      m.box(x, 0.34, side * 0.459, 0.215, 0.428, 0.076, lip)
      m.box(x, 0.346, side * 0.501, 0.172, 0.381, 0.02, 0xdfd0bd)
      for (const s of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          const point = t => [x + s * (0.119 + 0.302 * (1 - Math.cos(t))), 0.158 + 0.079 * j + 0.132 * Math.sin(t), side * 0.492]
          for (let k = 0; k < 4; k++) m.rod(point(k * tau / 16), point((k + 1) * tau / 16), 0.015, bronze, 4)
        }
      }
    }
  }
  m.box(0, 0.57, 0, 2.88, 0.088, 0.94, 0x2a2e15)
  m.surface(leaves)
  for (let i = 0; i < 16; i++) {
    const x = (i % 8 - 3.5) * 0.354, z = i < 8 ? -0.21 : 0.21
    m.oval(x, 0.632, z, 0.298, 0.147, 0.31, greens[i % 3])
    if (!detail) {
      m.oval(x, 0.783, z, 0.192, 0.072, 0.136, i % 3 ? 0xcc5346 : 0xdda68f)
      continue
    }
    for (let j = 0; j < 30; j++) {
      const a = j * 2.4
      leaf(m, x + 0.21 * Math.cos(a), 0.62 + rand() * 0.089, z + 0.22 * Math.sin(a), a,
        0.04 + rand() * 0.076, rand() * 0.196 - 0.067, greens[j % 5])
    }
  }
  if (!detail) return m.mesh('Flower trough from afar')
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const x = s * (1.352 + rand() * 0.2)
    for (let j = 0; j < 15; j++) {
      leaf(m, x + s * Math.sin(j * 0.18) * 0.09, 0.71 - j * 0.026, i * 0.19, j * 2.4, 0.06, -0.096, greens[(i + j + 5) % 5])
    }
  }
  const colors = [0xb83238, 0xd65953, 0xe68d7b, 0xf5ceb1, 0xd84d59]
  for (let i = 0; i < 70; i++) {
    const x = (rand() - 0.5) * 2.6, z = (rand() - 0.5) * 0.8
    const y = 0.809 - Math.abs(z) * 0.187 + rand() * 0.074
    m.face([[x - 0.008, 0.672, z], [x + 0.008, 0.672, z], [x, y + 0.01, z]], greens[3])
    leaf(m, x, y - 0.047, z, i * 2.4, 0.079, 0.04, greens[i % 5])
    for (let j = 0; j < 6; j++) leaf(m, x, y, z, j * tau / 6 + i, 0.044, 0.006 + rand() * 0.057, colors[i % 5])
    m.oval(x, y + 0.018, z, 0.027, 0.023, 0.027, 0xd49a47)
  }
  return m.mesh('Riverside flower trough')
}
