import { Color, MeshStandardMaterial } from 'three'
import { Model } from './kit.js'

const silver = 0x87898c, dark = 0x233448
const tau = Math.PI * 2
const finish = (name, roughness, metalness) => new MeshStandardMaterial({ name, roughness, metalness, vertexColors: true })
const blueGlass = finish('Blue grey curtain wall', 0.47, 0.32)
const zinc = finish('Folded stainless fins', 0.48, 0.46)
const coated = finish('Silver coated glazing', 0.39, 0.29)
const cement = finish('Pearl concrete', 0.57, 0.1)

export function pearl() {
  const m = new Model()
  const concrete = 0x89827e, steel = 0x57555b, lip = 0xb3a8a0, black = 0x292b33
  m.cyl(0, 1.35, 0, 28, 26, 2.7, concrete, 48)
  // Three shafts joined by the suspended capsules and their access decks.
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
    for (let k = 0; k < 3; k++) {
      const a = (k - 0.5) * tau / 3
      for (const [dy, w, h, color] of [[-0.88, 5.38, 0.3, black], [-0.27, 6.34, 0.95, steel],
        [0.38, 6.46, 0.45, 0x943946], [0.86, 6.5, 0.43, 0x847a73]]) {
        m.box(Math.sin(a) * 4.1, y + dy, Math.cos(a) * 4.1, w, h, 1.46, color, a)
      }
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
      const paint = i < 10 ? 0x978f89 : i < 12 ? (level < 50 ? 0x7e7175 : 0x63595b) :
        i < 14 ? 0x8b5e6b : i < 18 ? 0xb77288 : level < 50 ? 0xb6aaa2 : i < 20 ? 0xa25b70 : i === 20 ? 0x7f6158 :
        0x9f7374
      m.cyl(0, level + r * (Math.sin(a) + Math.sin(b)) / 2, 0,
        Math.max(0.01, r * Math.cos(a)), Math.max(0.01, r * Math.cos(b)), r * (Math.sin(b) - Math.sin(a)), paint, 48)
    }
    for (const v of [-0.584, -0.432, -0.31, -0.065, 0.058, 0.284, 0.48, 0.563, 0.724]) {
      const radius = (r + (v < -0.42 ? 0.69 : 0.18)) * Math.cos(v)
      m.cyl(0, level + r * Math.sin(v), 0, radius, radius, r * 0.028, v < -0.4 ? lip : 0x916e75, 48)
    }
    // Diamond trusses on the ruby glass and portholes in the aluminium cap.
    for (let j = 0; j < 32; j++) {
      const a = j * tau / 32, b = (j + 1) * tau / 32
      for (const v of [-0.304, 0.063]) {
        m.rod(point(a, v, 0.16), point(b, v + 0.218, 0.16), 0.048, 0xe9b0a0, 4)
        m.rod(point(b, v, 0.16), point(a, v + 0.218, 0.16), 0.048, 0xe9b0a0, 4)
      }
      for (const v of [-0.37, 0.36]) {
        const rise = v < 0 ? 0.176 : 0.072
        m.face([point(a, v, 0.086), point(b, v, 0.086), point((a + b) / 2, v + rise, 0.086)], 0x733044)
        if (v < 0) m.rod(point(a, v, 0.121), point(a, v + 0.63, 0.121), 0.039, 0x6c4f54, 4)
      }
      const [x, y, z] = point(a, level < 50 ? 0.56 : -0.37, 0)
      m.oval(x, y, z, r * 0.034, r * 0.035, r * 0.034, black, 6)
    }
  }
  for (const [y, h, r, end] of [[176, 15, 0.96, 0.72], [191, 17, 0.55, 0.36], [208, 8, 0.24, 0.085]]) {
    m.cyl(0, y + h / 2, 0, r, end, h, steel)
  }
  return m.mesh('Oriental Pearl', cement)
}

export function tower() {
  const m = new Model(), n = 72
  // One revolution is 72 panels. The three spiral corners carry a recessed
  // vertical joint. The screen above the last mechanical floor is open.
  function point(i, t, extra = 0) {
    const a = i * tau / n, turn = a - 2.1 * t
    const r = (33.8 - t * 13) * (1 + 0.076 * Math.cos(3 * a)) + extra
    return [Math.sin(turn) * r, 296 * t - 1.2 * (1 - Math.sin(turn)) * t ** 10, Math.cos(turn) * r]
  }
  const glass = [0x4b5b69, 0x546675, 0x536471, 0x526775, 0x5a6874, 0x596a77, 0x535e68]
  const pane = (i, k, low, high, r, color) => m.face([
    point(i, low, r), point(k, low, r), point(k, high, r), point(i, high, r),
  ], color)
  m.surface(blueGlass)
  for (let j = 0; j < 122; j++) {
    const t = j / 122, u = (j + 1) / 122
    for (let i = 0; i < n; i++) {
      const joint = i % 24 === 8, bay = (i + 15) % 24
      if (j >= 116 && bay >= 2 && bay <= 16) {
        // Inner wall behind the steel lattice catches the bright cloud deck.
        pane(i, i + 1, t, u, -1.87, (i + j) % 5 === 2 ? 0xa5b2b9 : 0x8296a2)
      } else {
        const vent = bay >= 1 && bay <= 15 && j >= 108 && j <= 110
        pane(i, i + 1, t, u, 0, vent ? 0x262e3b : joint ? 0x364652 : glass[Math.floor(j / 20)])
      }
      // Two narrow, spaced service bands, separated by ordinary glazing.
      const service = j % 15 === 0 || j % 15 === 14
      pane(i, i + 1, t, t + (service ? 0.0017 : 0.00091), 0.079, service ? 0x252935 : 0x758490)
      if (j < 108 && i % 2 === 0) pane(i, i + 0.043, t, u, 0.093, 0x7a8997)
    }
  }
  m.surface(zinc)
  for (let i = 0; i < n; i++) {
    const bay = (i + 15) % 24
    for (let j = 111; j < 122; j++) {
      const t = j / 122, u = (j + 1) / 122
      if (bay < 2 || bay > 17) continue
      if (j !== 113) pane(i, i + (j >= 116 ? 0.17 : 0.28), t, u, 0.145, 0x313846)
      if (j >= 116) {
        pane(i, i + 1, t, t + 0.0019, 0.17, 0x43454e)
        if (j % 2 === 0) m.rod(point(i, t, -0.3), point(i + 1, u, -0.3), 0.081, 0x818585, 4)
      }
    }
    pane(i, i + 1, 0.997, 1, 0.18, 0x343f47)
    m.face([point(i, 1), point(i + 1, 1), [0, 289, 0]], silver)
  }
  m.cyl(0, 3, 0, 39, 37, 6, dark, 32)
  return m.mesh('Shanghai Tower')
}

export function jinmao() {
  const m = new Model()
  const pewter = 0x999593, shade = 0x666b76
  let y = 0
  m.surface(coated)
  for (const [i, h] of [40, 24, 19, 17, 15, 13, 11, 9, 8, 7, 6, 5, 4, 4].entries()) {
    const r = 23.5 - i * 1.32
    m.cyl(0, y + h / 2, 0, r, r, h, shade, 8, Math.PI / 8)
    for (let j = 0; j < 8; j++) {
      const a = j * tau / 8, s = Math.sin(a), c = Math.cos(a)
      const pt = (dx, radius, height) => [s * radius + c * dx, y + height, c * radius - s * dx]
      // Flared bays and slender corner ribs continue up to the open spire.
      const w = 0.22 * r, reach = r * 1.054
      const base = r * 0.943
      m.face([pt(-w, base, 0), pt(w, base, 0), pt(w, reach, h), pt(-w, reach, h)], j % 2 ? 0x727a82 : 0x545e6c)
      for (const k of [-1, 1]) {
        m.rod(pt(k * w, base, 0), pt(k * w, reach, h + 0.57), 0.24, pewter, 5)
        m.face([pt(k * w, base, 0), pt(k * w, reach, h), pt(k * w, 0.9 * r, h)], 0x414958)
      }
      for (let k = -1; k <= 1; k++) m.rod(pt(k * w / 2, base, 0), pt(k * w / 2, reach, h), 0.085, 0x656b76, 4)
      for (let k = 2.8; k < h; k += 2.8) {
        const d = base + (reach - base) * k / h
        m.rod(pt(-w, d, k), pt(w, d, k), 0.071, 0x8d8784, 4)
      }
    }
    m.cyl(0, y + h, 0, r * 1.078, r * 1.043, 0.61, pewter, 8, Math.PI / 8)
    y += h
  }
  m.surface(zinc)
  m.cyl(0, y + 7, 0, 3.6, 1, 14, shade, 8)
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    const pt = (dx, r, h) => [Math.sin(a) * r + Math.cos(a) * dx, y + h, Math.cos(a) * r - Math.sin(a) * dx]
    for (const [h, r, end, top] of [[0, 5.2, 3.08, 6], [6, 3.08, 4.52, 11], [11, 1.9, 2.69, 16]]) {
      m.face([pt(-0.88, r, h), pt(0.88, r, h), pt(0.72, end, top), pt(-0.72, end, top)], i % 2 ? shade : pewter)
      m.rod(pt(0, r, h), pt(0, end, top + 0.7), 0.23, silver, 5)
    }
  }
  m.cyl(0, y + 21, 0, 1, 0.2, 16, 0x56575a)
  return m.mesh('Jin Mao Tower')
}

export function world() {
  const m = new Model()
  const frame = 0x44505d, cladding = 0x96aab5
  m.surface(coated)
  // Each tapered pier has a narrow copper-grey reveal above the last office
  // floor. Keep the centre clear for the final flight gate.
  for (const s of [-1, 1]) m.loft([[212, 25, 14, 0, 18 * s], [249, 20, 6, 0, 24 * s]], 0x718494)
  const span = y => {
    if (y <= 145) return [21 - 4.5 * y / 145, 27.5 - 5 * y / 145]
    if (y <= 213) return [16.5 - 4 * (y - 145) / 68, 22.5 + 2.5 * (y - 145) / 68]
    return [12.5 - 2.5 * (y - 213) / 36, 25 + 2 * (y - 213) / 36]
  }
  const lower = new Color(0x637787), upper = new Color(cladding), tint = new Color()
  for (const side of [-1, 1]) {
    // The slanted crease divides the glazing into two differently lit faces.
    const point = (y, ratio, lift = y > 213 ? 0.21 : 0) => {
      const [x, z] = span(y)
      const fold = Math.min(z - 0.5, 0.286 * (249 - y))
      return [side * (x + lift), y, -side * (z - fold * ratio)]
    }
    for (let y = 0; y < 249; y += 3) {
      const end = y + 3
      for (let k = 0; k < 6; k++) {
        const a = k / 6, b = (k + 1) / 6
        m.face([point(y, b), point(y, a), point(end, a), point(end, b)], k % 2 ? 0x394657 : 0x444f5c)
      }
      m.rod(point(y, 1, 0.16), point(end, 1, 0.16), 0.19, frame, 5)
      if (y < 213) {
        // Abut the two colours, rather than placing one wall just above
        // another. At city distances the depth buffer cannot separate them.
        const lip = (h, lift = 0) => [side * (span(h)[0] + lift), h, side * span(h)[1]]
        const corner = h => [-side * span(h)[0], h, side * span(h)[1]]
        tint.lerpColors(lower, upper, Math.min(1, Math.max(0, (y - 74) / 115)))
        m.face([corner(y), lip(y), lip(end), corner(end)], tint)
        m.face([lip(y), point(y, 1), point(end, 1), lip(end)], tint)
        m.face([lip(y, 0.09), point(y, 1, 0.09), point(y + 0.18, 1, 0.09), lip(y + 0.18, 0.09)], 0x596772)
      }
    }
  }
  m.surface(zinc)
  for (const s of [-1, 1]) for (const l of [-1, 1]) {
    m.rod([l * 21, 0, s * 27.5], [l * 16.5, 145, s * 22.5], 0.47, silver)
    m.rod([l * 16.5, 145, s * 22.5], [l * 12.5, 213, s * 25], 0.45, silver)
    m.rod([l * 12.5, 213, s * 25], [l * 10, 250, s * 27], 0.49, frame)
    m.rod([l * 12.5, 213, s * 11], [l * 10, 249, s * 21], 0.54, frame)
    for (let i = 1; i < 12; i++) {
      const t = i / 12
      m.rod([l * (12.6 - 2.5 * t), 213 + t * 36, s * (11 + t * 10)],
        [l * (12.6 - 2.5 * t), 213 + t * 36, s * (25 + t * 2)], 0.095, frame, 4)
    }
  }
  m.box(0, 213, 0, 25.6, 1.6, 51, frame)
  m.box(0, 252, 0, 20, 7, 54, 0x687783)
  for (let i = 0; i < 4; i++) m.box(0, 249 + i * 1.86, 0, 20.3, 0.36, 54.21, frame)
  m.box(0, 255.7, 0, 20.4, 0.6, 54.5, silver)
  return m.mesh('World Financial Center')
}
