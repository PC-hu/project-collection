import { Model } from './kit.js'

const ivory = 0xfff4de, silver = 0xc6dbe2, edge = 0x7ea0b7, dark = 0x244669
const tau = Math.PI * 2
export function pearl() {
  const m = new Model()
  const pink = 0xe54374
  m.cyl(0, 2, 0, 30, 25, 4, silver, 32)
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3
    const x = Math.sin(a), z = Math.cos(a)
    m.cyl(x * 5.5, 77, z * 5.5, 2.7, 2.35, 151, i === 0 ? ivory : silver, 12)
    m.rod([x * 28, 1, z * 28], [x * 6, 48, z * 6], 3.5, ivory, 12, 2.8)
    m.cyl(x * 27, 3, z * 27, 4.4, 4.2, 5, edge)
  }
  m.cyl(0, 90, 0, 3.6, 3, 175, silver, 16)
  for (const h of [74, 91, 108]) {
    m.cyl(0, h, 0, 9.4, 9.4, 1.9, ivory, 18)
    for (let j = 0; j < 3; j++) {
      m.oval(6 * Math.cos(tau * j / 3), h, 6 * Math.sin(tau * j / 3), 4, 3.9, 4, 0xb8829f, 12)
    }
  }
  for (const [y, r] of [[47, 21], [137, 16.5], [171, 6.8]]) {
    for (let i = 0; i < 18; i++) {
      const a = Math.PI * (i / 18 - 0.5), b = a + Math.PI / 18
      const h0 = y + r * Math.sin(a), h1 = y + r * Math.sin(b)
      const r0 = r * Math.cos(a), r1 = r * Math.cos(b)
      m.cyl(0, (h0 + h1) / 2, 0, Math.max(0.01, r0), Math.max(0.01, r1), h1 - h0, i < 5 ? 0x943c68 : i > 13 ? 0xfa8396 : pink, 36)
      if (i % 2 === 0) m.cyl(0, h1, 0, r1 + 0.16, r1 + 0.16, 0.24, 0xfcadc0, 36)
    }
    for (let i = 0; i < 40; i++) {
      const a = i * tau / 40
      for (let j = -3; j < 3; j++) {
        const pt = k => [Math.cos(a) * (r + 0.25) * Math.cos(k * 0.32), y + r * Math.sin(k * 0.32), Math.sin(a) * (r + 0.25) * Math.cos(k * 0.32)]
        m.rod(pt(j), pt(j + 1), 0.105, 0xffb6bc, 4)
      }
    }
    for (const dy of [-0.27, 0.04]) {
      m.cyl(0, y + dy * r, 0, r * 1.045, r * 1.045, r * 0.16, dark, 48)
      for (const s of [-1, 1]) m.cyl(0, y + (dy + s * 0.084) * r, 0, r * 1.07, r * 1.07, r * 0.045, ivory, 48)
    }
    m.cyl(0, y + r * 0.93, 0, r * 0.52, r * 0.45, 1.5, ivory, 24)
  }
  for (let i = 0; i < 10; i++) m.cyl(0, 178 + i * 3.8, 0, 1.95 - i * 0.17, 1.7 - i * 0.17, 3.9, i % 2 ? 0xe74553 : ivory)
  return m.mesh('Oriental Pearl')
}

export function tower() {
  // A continuously twisting rounded triangle, with three curved bays and a slanted crown.
  const m = new Model(), n = 48
  function point(i, t, extra = 0) {
    const a = i * tau / n, turn = a + 2.1 * t
    const r = (33.8 - t * 13) * (1 + 0.08 * Math.cos(3 * a)) + extra
    return [Math.sin(turn) * r, 296 * t - 7 * (1 + Math.sin(turn)) * t ** 10, Math.cos(turn) * r]
  }
  for (let j = 0; j < 80; j++) {
    const t = j / 80, u = (j + 1) / 80
    for (let i = 0; i < n; i++) {
      const a = point(i, t), b = point(i + 1, t), c = point(i + 1, u), d = point(i, u)
      const glass = [0x71aaba, 0x91c8d6, 0x95cfe3, 0xbfe5ee]
      m.face([a, b, c, d], i % 16 === 4 ? 0xd1e6ed : glass[Math.floor(j / 20)])
      const v = t + (j % 9 === 0 ? 0.005 : 0.0017)
      m.face([point(i, t, 0.09), point(i + 1, t, 0.09), point(i + 1, v, 0.09), point(i, v, 0.09)], j % 9 === 0 ? 0x487794 : 0x6299b0)
      if (i % 4 === 0) m.face([point(i, t, 0.14), point(i + 0.25, t, 0.14), point(i + 0.25, u, 0.14), point(i, u, 0.14)], silver)
      if (j === 79) m.face([d, c, [0, 289, 0]], silver)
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
    m.cyl(0, y + h / 2, 0, r, r, h, 0x587386, 8, Math.PI / 8)
    for (let j = 0; j < 8; j++) {
      const a = j * tau / 8, s = Math.sin(a), c = Math.cos(a)
      m.box(s * r * 0.91, y + h * 0.5, c * r * 0.91, r * 0.56, h + 1, 1.3, silver, a)
      m.box(s * r * 0.95, y + h * 0.52, c * r * 0.95, r * 0.38, h, 1.4, 0x7795a4, a)
      for (const k of [-1, 1]) m.box(s * r * 0.96 + c * r * k * 0.23, y + h * 0.52, c * r * 0.96 - s * r * k * 0.23, 0.75, h + 1.5, 1, ivory, a)
    }
    m.cyl(0, y + h, 0, r * 1.15, r * 1.08, 1.8, ivory, 8, Math.PI / 8)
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
  m.loft([[0, 42, 55], [145, 33, 45], [213, 25, 50]], [0x5995b8, 0x79b3d2])
  for (const s of [-1, 1]) {
    m.loft([[212, 25, 14, 0, 18 * s], [249, 20, 6, 0, 24 * s]], 0xa0cadd)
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
