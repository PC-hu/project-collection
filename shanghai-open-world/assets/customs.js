import { Color, MeshStandardMaterial } from 'three'
import { masonry, rooftopFlag } from './heritage.js'
import { Model, random } from './kit.js'

const tau = 2 * Math.PI
const finish = (name, roughness, metalness) => new MeshStandardMaterial({ name, roughness, metalness, vertexColors: true })
const glazing = finish('Recessed windows', 0.32, 0.24)
const bronze = finish('Patinated metal', 0.46, 0.54)
const stone = 0xad9583, edge = 0xbda990, shadow = 0x675953
const iron = 0x24252a, slate = 0x534539, cap = 0xaf792e
const bays = [-18.38, -9.48, -4.74, 0, 4.74, 9.48, 18.38]
const centre = 8.2

// Horizontal coordinates increase to the viewer's right on all four faces.
function elevation(m, x, z, front, angle) {
  const s = Math.sin(angle), c = Math.cos(angle)
  const point = (u, h, d = 0) => [x + c * (front + d) + s * u, h, z + s * (front + d) - c * u]
  const block = (u, h, d, w, height, depth, paint) => m.box(...point(u, h, d), depth, height, w, paint, -angle)
  const panel = (u, h, d, w, height, paint) => {
    const a = u - w / 2, b = u + w / 2
    m.face([point(a, h, d), point(b, h, d), point(b, h + height, d), point(a, h + height, d)], paint)
  }
  return { point, block, panel }
}

// Course joints are gaps revealing the darker wall, without photo textures.
function ashlar(wall, width, base, top, pitch, rand) {
  const paint = new Color()
  for (let j = 0; base + pitch * j < top; j++) {
    const y = base + pitch * j, step = pitch * 1.84
    for (let u = -width / 2 - (j % 2) * step / 2; u < width / 2; u += step) {
      const a = Math.max(-width / 2, u), b = Math.min(width / 2, u + step)
      if (b - a < 0.06) continue
      paint.set(stone).multiplyScalar(0.84 + 0.22 * rand())
      wall.panel((a + b) / 2, y, 0.031, b - a - 0.022, Math.min(top - y, pitch - 0.024), paint)
    }
  }
}

function stonework(m, rand) {
  m.surface(masonry)
  m.box(0, 15.45, 0, 43.6, 30.9, 45, 0x76695f)
  for (const [h, x, y, w, paint] of [
    [0.4, 44.3, 0.81, 45.7, shadow], [5.52, 44.6, 0.54, 45.78, stone],
    [6.28, 44.7, 0.51, 46, edge], [10.76, 44.9, 0.59, 46.1, shadow],
    [11.17, 45.26, 0.29, 46.6, edge], [28.46, 44.77, 0.47, 46, stone],
    [29.7, 44.68, 0.41, 46.22, edge], [30.21, 45.11, 0.52, 46.5, shadow],
    [30.78, 45.63, 0.64, 46.97, edge], [31.18, 45.3, 0.17, 46.63, 0x58514c],
  ]) m.box(0, h, 0, x, y, w, paint)
  for (let i = 0; i < 4; i++) {
    const wall = elevation(m, 0, 0, i % 2 ? 22.5 : 21.8, tau * i / 4)
    ashlar(wall, i % 2 ? 43.58 : 44.96, 0.8, 30.4, 0.876, rand)
    for (let n = -16; n <= 16; n++) {
      wall.block(n * 1.29, 29.08, 0.14, 1.14, 0.88, 0.22, stone)
      wall.panel(n * 1.29, 28.82, 0.28, 0.71, 0.56, 0x8b786a)
      wall.panel(n * 1.29, 28.9, 0.31, 0.55, 0.4, 0xb19b85)
      wall.block(n * 1.29, 30.05, 0.63, 0.56, 0.61, 0.77, edge)
    }
    for (const u of bays) {
      for (const side of [-1, 1]) {
        wall.block(u + side * 1.62, 19.8, 0.21, 0.33, 16.58, 0.45, 0xa18976)
      }
      wall.block(u, 11.48, 0.31, 3.57, 0.41, 0.73, edge)
    }
    for (let n = 1; n < 6; n++) wall.block(0, n * 0.91, 0.1, 43.58, 0.07, 0.11, shadow)
  }
  const front = elevation(m, 0, 0, 21.8, 0)
  for (let i = -13; i <= 13; i++) {
    front.block(i * 1.47, 11.09, 0.88, 1.34, 0.918, 0.44, stone)
    front.panel(i * 1.47, 10.82, 1.117, 0.93, 0.58, shadow)
    front.panel(i * 1.47, 10.91, 1.142, 0.69, 0.4, 0x948270)
    if (i % 2 === 0) {
      front.block(i * 1.47, 11.87, 0.796, 0.563, 0.65, 0.624, 0x756153)
      front.block(i * 1.47, 12.18, 0.83, 0.71, 0.11, 0.73, 0x826f5e)
    }
  }
  // Short fluted entrance columns and a deep beam below the first storey.
  m.box(23, 5.57, 0, 2.7, 0.92, 27.1, stone)
  m.box(23, 6.16, 0, 2.89, 0.33, 27.63, edge)
  for (let i = 0; i < 3; i++) m.box(23.06 - i * 0.23, 0.145 + i * 0.23, 0, 2.86 - i * 0.47, 0.27, 26.9 - i * 0.23, 0x998578)
  for (const z of [-7.26, -2.42, 2.42, 7.26]) {
    m.cyl(23.18, 2.94, z, 0.639, 0.584, 4.29, stone, 18)
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16
      m.cyl(23.18 + 0.59 * Math.cos(a), 2.99, z + 0.59 * Math.sin(a), 0.094, 0.061, 4.03, edge, 5)
    }
    for (const h of [0.81, 4.92]) {
      m.cyl(23.18, h, z, 0.79, 0.76, 0.26, edge, 16)
      m.box(23.18, h + (h > 1 ? 0.23 : -0.21), z, 1.65, 0.23, 1.67, stone)
    }
  }
  for (const s of [-1, 1]) {
    m.box(16.55, 33.54, 17.38 * s, 9.39, 4.68, 9.58, stone)
    m.box(16.55, 35.89, 17.38 * s, 9.95, 0.45, 10.22, edge)
    m.box(16.55, 36.41, 17.38 * s, 9.29, 0.58, 9.62, shadow)
    const tower = elevation(m, 16.55, 17.38 * s, 4.697, 0)
    ashlar(tower, 9.37, 31.24, 35.61, 0.714, rand)
    for (const end of [-1, 1]) {
      m.cyl(20.94, 33.45, s * 17.38 + end * 2.34, 0.64, 0.59, 4.37, 0xa48b73, 12)
      tower.block(end * 1.17, 35.41, 0.49, 1.85, 0.36, 0.65, edge)
    }
    tower.panel(0, 31.62, 0.135, 2.28, 2.93, iron)
    m.rod(tower.point(0, 34.43, 0.09), tower.point(0, 34.43, 0.23), 1.1, iron, 20)
    tower.block(0, 33.06, 0.39, 0.113, 3.74, 0.16, slate)
    tower.block(0, 32.1, 0.52, 3.02, 0.24, 0.34, edge)
  }
  for (const [base, top, w] of [[31.2, 36.2, 22.5], [36.2, 43.3, 16.84], [43.3, 55.05, 13.04], [55.05, 58.76, 9.46]]) {
    m.box(centre, (base + top) / 2, 0, w, top - base, w, 0x746557)
    for (let i = 0; i < 4; i++) {
      const wall = elevation(m, centre, 0, w / 2, i * tau / 4)
      ashlar(wall, w, base, top, 0.79, rand)
      for (const s of [-1, 1]) wall.block(s * (w / 2 - 0.53), (base + top) / 2, 0.104, 0.86, top - base, 0.2, 0xaa9582)
    }
    m.box(centre, top - 0.44, 0, w + 0.49, 0.22, w + 0.49, shadow)
    m.box(centre, top, 0, w + 0.88, 0.63, w + 0.88, edge)
    m.box(centre, top + 0.28, 0, w + 1.05, 0.17, w + 1.05, 0x807064)
  }
}

function windows(m) {
  m.surface(glazing)
  for (let i = 0; i < 4; i++) {
    const wall = elevation(m, 0, 0, i % 2 ? 22.5 : 21.8, tau * i / 4)
    for (const u of bays) {
      wall.panel(u, 0.73, 0.19, 3.11, 4.42, 0x343132)
      wall.panel(u, 6.8, 0.13, 2.27, 3.35, 0x6a6767)
      wall.panel(u, 11.59, 0.106, 2.89, 16.74, 0x392f2d)
      for (let j = 0; j < 4; j++) {
        const y = 11.9 + j * 4.27
        wall.panel(u, y, 0.131, 2.62, 3.12, (j + i) % 3 ? 0x62646a : 0x7b7e80)
      }
    }
    for (let j = -1; j <= 1; j++) {
      elevation(m, centre, 0, 8.45, i * tau / 4).panel(j * 3.18, 36.74, 0.13, 1.81, 5.65, 0x2f343d)
    }
  }
}

function dial(m, angle) {
  const { point } = elevation(m, centre, 0, 6.52, angle)
  const base = 49.17
  const disk = (r, a, b, paint) => m.rod(point(0, base, a), point(0, base, b), r, paint, 60)
  disk(4.82, 0.02, 0.29, 0x65534a)
  disk(4.57, 0.28, 0.46, iron)
  disk(4.29, 0.46, 0.491, 0xf1eee4)
  const polar = (a, r, d, offset = 0) => point(Math.sin(a) * r + Math.cos(a) * offset,
    base + Math.cos(a) * r - Math.sin(a) * offset, d)
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  for (let k = 0; k < 60; k++) {
    const a = k * tau / 60
    m.rod(polar(a, 3.96, 0.53), polar(a, 4.29, 0.53), k % 5 ? 0.047 : 0.081, iron, 4)
    for (const r of [3.99, 2.75]) m.rod(polar(a, r, 0.528), polar(a + tau / 60, r, 0.528), 0.046, iron, 4)
    if (k % 5) continue
    const label = numerals[k / 5]
    for (const [j, letter] of [...label].entries()) {
      const dx = (j + 0.5 - label.length / 2) * 0.366
      const line = (s, t) => m.rod(polar(a, 2.91, 0.562, dx + s), polar(a, 3.85, 0.562, dx + t), 0.071, iron, 5)
      if (letter === 'I') line(0, 0)
      else {
        line(letter === 'V' ? 0 : -0.149, 0.149)
        line(letter === 'X' ? 0.149 : 0, -0.149)
      }
    }
    const high = polar(a, 2.78, 0.57), low = polar(a + tau / 24, 1.86, 0.57)
    m.rod(high, low, 0.051, iron, 4)
    m.rod(low, polar(a + tau / 12, 2.78, 0.57), 0.051, iron, 4)
    m.rod(low, polar(a - tau / 8, 1.86, 0.57), 0.037, iron, 4)
    m.rod(polar(a, 0.17, 0.59), high, 0.048, iron, 4)
  }
  // 14:20, the time on the Bund reference photograph.
  for (const [a, r, w, offset] of [[tau / 3, 3.89, 0.099, 0.7], [tau * 7 / 36, 2.73, 0.163, 0.88]]) {
    m.rod(polar(a, -0.71, offset), polar(a, r, offset), w, 0x14161c, 6, w * 0.59)
    m.rod(polar(a, 0.52 * r, offset), polar(a, 0.82 * r, offset), 1.34 * w, iron, 6, w)
  }
  disk(0.319, 0.71, 1.062, iron)
}

function metalwork(m) {
  m.surface(bronze)
  for (let i = 0; i < 4; i++) {
    const angle = tau * i / 4
    const wall = elevation(m, 0, 0, i % 2 ? 22.5 : 21.8, angle)
    for (const u of bays) {
      for (const dx of [-0.7, 0, 0.7]) {
        wall.block(u + dx, 2.91, 0.31, 0.112, 4.37, 0.109, 0x564638)
        wall.block(u + dx, 19.95, 0.229, 0.068, 16.33, 0.077, iron)
        wall.block(u + dx, 8.45, 0.185, 0.061, 3.34, 0.127, iron)
      }
      wall.block(u, 4.15, 0.35, 3.12, 0.19, 0.152, slate)
      for (let k = 0; k < 4; k++) {
        const y = 11.9 + k * 4.27
        wall.block(u, y + 2.65, 0.23, 2.72, 0.123, 0.12, iron)
        wall.block(u, y + 3.18, 0.196, 2.81, 0.142, 0.16, slate)
        if (k < 3) {
          wall.block(u, y + 3.71, 0.191, 2.41, 0.59, 0.102, 0x635044)
          wall.panel(u, y + 3.54, 0.27, 2.14, 0.35, 0x312c29)
        }
      }
    }
    const belfry = elevation(m, centre, 0, 8.42, angle)
    for (const x of [-3.18, 0, 3.18]) {
      for (let k = 0; k < 3; k++) {
        const h = 36.85 + 1.81 * k
        for (const s of [-1, 1]) m.rod(belfry.point(x + s * 0.83, h, 0.25), belfry.point(x - s * 0.83, h + 1.68, 0.25), 0.084, iron, 4)
        belfry.block(x, h, 0.23, 1.82, 0.19, 0.25, iron)
      }
    }
    for (let k = -4; k <= 4; k++) {
      belfry.block(k * 1.72, 35.5, 2.95, 1.51, 0.909, 0.21, 0x726254)
      belfry.panel(k * 1.72, 35.21, 3.08, 1.23, 0.62, 0xa29484)
    }
    const roof = elevation(m, centre, 0, 4.73, angle)
    roof.panel(0, 55.64, 0.125, 5.33, 2.05, 0x181a20)
    for (let j = 0; j < 5; j++) roof.block(0, 55.81 + j * 0.35, 0.23, 5.25, 0.12, 0.26, slate)
    dial(m, angle)
  }
  m.loft([[59, 8, 8, centre], [59.73, 7, 7, centre], [62.26, 6.8, 6.8, centre],
    [62.98, 7.03, 7.03, centre], [63.75, 5.01, 5.01, centre]], [0x896844, cap, 0xd89c3a, 0x77614d])
  for (let i = 0; i < 4; i++) {
    const wall = elevation(m, centre, 0, 3.53, tau * i / 4)
    for (let u = -1; u <= 1; u++) wall.panel(u * 1.24, 59.87, 0.042, 0.88, 2.27, 0x44362b)
    for (const s of [-1, 1]) {
      m.rod(wall.point(s * 2.81, 63.31, -0.73), [centre, 66.44, 0], 0.037, slate, 4)
    }
  }
  m.cyl(centre, 66.26, 0, 0.135, 0.069, 5.44, 0x857761, 10)
}

export function customsHouse() {
  const m = new Model()
  stonework(m, random(1927))
  windows(m)
  metalwork(m)
  rooftopFlag(m, centre, 68.91, 0, 0.115)
  return m.mesh('Bund clock')
}
