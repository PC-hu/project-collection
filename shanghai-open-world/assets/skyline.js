import { Model } from './kit.js'

const ivory = 0xbfb9ad, silver = 0x87898c, edge = 0x4b5b68, dark = 0x233448
const tau = Math.PI * 2
export function pearl() {
  const m = new Model()
  const concrete = 0x89827e, steel = 0x57555b, lip = 0xb3a8a0, black = 0x292b33
  m.cyl(0, 1.35, 0, 28, 26, 2.7, concrete, 48)
  // The six little capsules hang *between* the three shafts.
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3, x = Math.sin(a), z = Math.cos(a)
    m.cyl(x * 4.4, 66, z * 4.4, 2.18, 1.92, 132, concrete, 20)
    m.rod([x * 24, 1, z * 24], [x * 4.4, 43.5, z * 4.4], 2.64, concrete, 20, 2.23)
    m.cyl(x * 24, 2, z * 24, 3.6, 3.54, 4, steel)
    m.oval(x * 14.2, 22.25, z * 14.2, 2.9, 2.9, 2.9, lip, 16)
    m.rod([x * 14.2, 22.25, z * 14.2], [x * 4.4, 14.4, z * 4.4], 0.86, concrete, 10)
  }
  for (let i = 0; i < 6; i++) {
    const y = 56.7 + i * 10.5
    m.oval(0, y - 0.8, 0, 3.83, 3, 3.83, steel, 20)
    for (const [dy, r, h, c] of [[-1, 3.9, 0.32, black], [0, 3.78, 1.7, 0x9a4051], [0.94, 3.87, 0.42, lip]]) {
      m.cyl(0, y + dy, 0, r, r, h, c, 24)
    }
  }
  m.cyl(0, 153, 0, 2.54, 1.36, 50, concrete, 20)
  for (const y of [137, 144, 156, 165, 177, 191]) {
    const r = y > 177 ? 1.23 : y > 165 ? 1.78 : 2.74
    m.cyl(0, y, 0, r, r, 0.41, steel, 20)
    m.cyl(0, y + 0.29, 0, r * 1.03, r * 1.03, 0.17, lip, 20)
  }
  for (const [level, r] of [[43.85, 11.85], [127.55, 10.8], [159.25, 3.82]]) {
    const point = (a, v, offset) => {
      const radius = (r + offset) * Math.cos(v)
      return [Math.sin(a) * radius, level + r * Math.sin(v), Math.cos(a) * radius]
    }
    for (let i = 0; i < 32; i++) {
      const a = Math.PI * (i / 32 - 0.5), b = a + Math.PI / 32
      const paint = i < 10 ? 0x867f7f : i < 12 ? black : i < 17 ? 0x8f5c6b :
        i < 20 ? 0xc5788a : i === 20 ? 0x8b6d60 : level < 50 ? 0xbdb3a4 : 0x9e696a
      m.cyl(0, level + r * (Math.sin(a) + Math.sin(b)) / 2, 0,
        Math.max(0.01, r * Math.cos(a)), Math.max(0.01, r * Math.cos(b)), r * (Math.sin(b) - Math.sin(a)), paint, 48)
    }
    for (const v of [-0.584, -0.432, -0.31, -0.065, 0.058, 0.284, 0.48, 0.563]) {
      const radius = (r + (v < -0.42 ? 0.69 : 0.18)) * Math.cos(v)
      m.cyl(0, level + r * Math.sin(v), 0, radius, radius, r * 0.028, v < -0.4 ? lip : 0xb49591, 48)
    }
    // Diamond trusses on the ruby glass and portholes in the aluminium cap.
    for (let j = 0; j < 32; j++) {
      const a = j * tau / 32, b = (j + 1) * tau / 32
      for (const v of [-0.304, 0.063]) {
        m.rod(point(a, v, 0.16), point(b, v + 0.218, 0.16), 0.048, 0xe9b0a0, 4)
        m.rod(point(b, v, 0.16), point(a, v + 0.218, 0.16), 0.048, 0xe9b0a0, 4)
      }
      const [x, y, z] = point(a, level < 50 ? 0.56 : -0.37, 0)
      m.oval(x, y, z, r * 0.034, r * 0.035, r * 0.034, black, 6)
    }
  }
  for (const [y, h, r, end] of [[176, 15, 0.96, 0.72], [191, 17, 0.55, 0.36], [208, 8, 0.24, 0.085]]) {
    m.cyl(0, y + h / 2, 0, r, end, h, steel)
  }
  return m.mesh('Oriental Pearl')
}

export function tower() {
  // A continuously twisting rounded triangle, with three curved bays and a slanted crown.
  const m = new Model(), n = 72
  function point(i, t, extra = 0) {
    const a = i * tau / n, turn = a + 2.1 * t
    const r = (33.8 - t * 13) * (1 + 0.08 * Math.cos(3 * a)) + extra
    return [Math.sin(turn) * r, 296 * t - 2.2 * (1 + Math.sin(turn)) * t ** 10, Math.cos(turn) * r]
  }
  for (let j = 0; j < 122; j++) {
    const t = j / 122, u = (j + 1) / 122
    for (let i = 0; i < n; i++) {
      const a = point(i, t), b = point(i + 1, t), c = point(i + 1, u), d = point(i, u)
      const glass = [0x4b6070, 0x546675, 0x5e7284, 0x637786, 0x576d7d, 0x5f7386, 0x4e5f71]
      m.face([a, b, c, d], i % 24 === 4 || j === 111 || j === 112 ? 0x293b50 : glass[Math.floor(j / 20)])
      const v = t + (j % 15 < 2 ? 0.0034 : 0.0014)
      m.face([point(i, t, 0.09), point(i + 1, t, 0.09), point(i + 1, v, 0.09), point(i, v, 0.09)], j % 15 < 2 ? 0x283447 : 0x95a3ac)
      if (i % 3 === 0 || j > 115) m.face([point(i, t, 0.14), point(i + 0.09, t, 0.14), point(i + 0.09, u, 0.14), point(i, u, 0.14)], j > 115 ? 0x282f37 : 0x8195a1)
      if (j === 121) m.face([d, c, [0, 289, 0]], silver)
    }
  }
  m.cyl(0, 3, 0, 39, 37, 6, dark, 32)
  return m.mesh('Shanghai Tower')
}

export function jinmao() {
  const m = new Model()
  let y = 0
  for (let i = 0; i < 14; i++) {
    const r = 23.5 - i * 1.32
    const h = [40, 24, 19, 17, 15, 13, 11, 9, 8, 7, 6, 5, 4, 4][i]
    m.cyl(0, y + h / 2, 0, r, r, h, 0x384257, 8, Math.PI / 8)
    for (let j = 0; j < 8; j++) {
      const a = j * tau / 8, s = Math.sin(a), c = Math.cos(a)
      m.box(s * r * 0.91, y + h * 0.5, c * r * 0.91, r * 0.56, h + 1, 1.3, silver, a)
      m.box(s * r * 0.95, y + h * 0.52, c * r * 0.95, r * 0.38, h, 1.4, 0x4b5362, a)
      for (const k of [-1, 1]) m.box(s * r * 0.96 + c * r * k * 0.23, y + h * 0.52, c * r * 0.96 - s * r * k * 0.23, 0.69, h + 1.5, 1, silver, a)
    }
    m.cyl(0, y + h, 0, r * 1.08, r * 1.02, 1.1, silver, 8, Math.PI / 8)
    for (let j = 2; j < h; j += 2.5) m.cyl(0, y + j, 0, r * 1.08, r * 1.08, 0.35, edge, 8, Math.PI / 8)
    y += h
  }
  m.cyl(0, y + 7, 0, 6, 1, 14, silver, 8)
  m.cyl(0, y + 21, 0, 1.1, 0.15, 16, ivory)
  return m.mesh('Jin Mao Tower')
}

export function world() {
  const m = new Model()
  // Model the through-opening as two piers beneath a lintel.
  m.loft([[0, 42, 55], [145, 33, 45], [213, 25, 50]], [0x637686, 0x97aab4])
  for (const s of [-1, 1]) {
    m.loft([[212, 25, 14, 0, 18 * s], [249, 20, 6, 0, 24 * s]], 0x808f96)
    for (const l of [-1, 1]) {
      m.rod([l * 21, 0, s * 27.5], [l * 16.5, 145, s * 22.5], 0.98, silver)
      m.rod([l * 16.5, 145, s * 22.5], [l * 12.5, 213, s * 25], 0.98, ivory)
      m.rod([l * 12.5, 213, s * 25], [l * 10, 250, s * 27], 1.1, ivory)
      m.rod([l * 12.5, 213, s * 11], [l * 10, 250, s * 21], 1.1, ivory)
    }
  }
  for (let i = 3; i < 213; i += 3) {
    const w = i < 145 ? 42 - 9 * i / 145 : 33 - 8 * (i - 145) / 68
    const d = i < 145 ? 55 - 10 * i / 145 : 45 + 5 * (i - 145) / 68
    m.box(0, i, 0, w + 0.32, 0.48, d + 0.32, edge)
  }
  m.box(0, 213, 0, 25.6, 1.6, 51, silver)
  m.box(0, 252, 0, 20, 7, 54, edge)
  m.box(0, 255, 0, 20.4, 2, 54.5, ivory)
  return m.mesh('World Financial Center')
}
