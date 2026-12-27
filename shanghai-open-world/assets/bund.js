import { Model } from './kit.js'

const pale = 0xffe6bd, stone = 0xd7b895, trim = 0xf5d6a8, glass = 0x345268, green = 0x36746a
const tau = Math.PI * 2
// The river façade faces +X. The base has a 44 × 46 footprint.
export function bund(style = 'clock') {
  const m = new Model()
  const clock = style === 'clock', hotel = style === 'hotel', dome = style === 'dome'
  const h = hotel ? 32 : 24
  m.box(0, h / 2, 0, 42, h, 46, hotel ? 0xac735c : stone)
  for (const y of [0.8, 6.2, h - 4.2, h, h + 0.94]) m.box(0, y, 0, 43.4, 0.83, 47, trim)
  m.box(0, h + 1.7, 0, 41, 0.58, 44, 0x92796b)
  for (let i = -5; i <= 5; i++) {
    const z = i * 4.06
    m.box(21.14, 3.14, z, 0.55, 5.35, 2.62, glass)
    m.rod([20.86, 5.51, z], [21.48, 5.51, z], 1.34, glass, 12)
    m.box(21.51, 3.2, z, 0.16, 5.81, 0.185, trim)
    for (let y = 8.8; y < h; y += 4.3) {
      m.box(21.068, y, z, 0.28, 3.15, 2.29, glass)
      m.box(21.216, y, z, 0.154, 3.26, 0.124, pale)
      m.box(21.27, y - 1.51, z, 0.535, 0.245, 2.86, trim)
      for (const s of [-1, 1]) m.box(z * 0.911, y, s * 23, 2.13, 2.91, 0.28, glass)
    }
    if (Math.abs(i) < 4 && !hotel) {
      const x = 23
      m.cyl(x, 12.21, z, 0.82, 0.651, 15.18, pale, 10)
      for (const y of [5.24, 18.96, 19.49]) m.box(x, y, z, 2, 0.46, 2.14, pale)
      m.box(x, 2.56, z, 2.33, 4.98, 2.32, stone)
    } else m.box(21.46, h / 2, z + 1.94, 0.87, h, 0.88, trim)
  }
  if (!hotel) {
    m.box(22.28, 20.54, 0, 4.26, 1.73, 29.7, pale)
    m.box(22.28, 21.69, 0, 4.52, 0.58, 30.8, stone)
    m.face([[24.56, 21.98, 15], [24.56, 21.98, -15], [24.56, 27.9, 0]], pale)
    for (const s of [-1, 1]) m.box(23.5, 24.94, 7.47 * s, 2.79, 0.66, 16.79, trim, 0, 0.39 * s)
  }
  if (clock) {
    for (const [y, w, size] of [[29, 21, 7], [36.52, 17.8, 8], [47.51, 14, 14], [57, 10.13, 5]]) {
      m.box(10, y, 0, w, size, w, stone)
      m.box(10, y + size / 2, 0, w + 1.13, 0.773, w + 1.13, pale)
      for (const s of [-1, 1]) {
        m.box(10 + s * (w / 2 - 0.552), y, 0, 1.22, size, w + 0.41, trim)
        if (y !== 47.51) for (let j = -1; j <= 1; j++) m.box(10 + w / 2, y, j * w / 4, 0.31, size * 0.71, w * 0.15, glass)
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = tau * i / 4
      const pt = (r, s, y) => [10 + r * Math.cos(a) - s * Math.sin(a), 47.48 + y, r * Math.sin(a) + s * Math.cos(a)]
      m.rod(pt(6.94, 0, 0), pt(7.36, 0, 0), 5.47, glass, 36)
      m.rod(pt(7.36, 0, 0), pt(7.426, 0, 0), 4.96, 0xfff5d1, 36)
      for (let j = 0; j < 12; j++) {
        const t = j * tau / 12
        m.rod(pt(7.53, 4.61 * Math.cos(t), 4.61 * Math.sin(t)), pt(7.53, 3.94 * Math.cos(t), 3.94 * Math.sin(t)), 0.145, glass)
      }
      m.rod(pt(7.59, 0, 0), pt(7.59, -1.52, 3.45), 0.162, glass)
      m.rod(pt(7.59, 0, 0), pt(7.59, 2.21, 1.83), 0.222, glass)
    }
    m.cyl(10, 60.7, 0, 7.51, 4.28, 2.36, green, 4, Math.PI / 4)
    m.cyl(10, 65.12, 0, 0.194, 0.121, 7, pale)
  } else if (dome) {
    m.cyl(0, 28.18, 0, 13.38, 13.27, 7.14, trim, 24)
    m.cyl(0, 32.37, 0, 10.76, 10.76, 4.74, glass, 24)
    for (let i = 0; i < 20; i++) m.cyl(10.83 * Math.sin(i * tau / 20), 32.46, 10.83 * Math.cos(i * tau / 20), 0.43, 0.41, 5.34, pale, 6)
    m.oval(0, 34.51, 0, 11.7, 8.84, 11.71, green, 24)
    m.cyl(0, 35.13, 0, 12.37, 12.39, 1.14, pale, 32)
    m.cyl(0, 44, 0, 2.47, 2.35, 3.65, pale, 12)
    m.oval(0, 45.85, 0, 2.81, 2.13, 2.81, green, 12)
  } else if (hotel) {
    m.box(3, 38, 0, 26, 11.83, 26, 0x99654f)
    for (let i = -3; i <= 3; i++) m.box(16.15, 38.45, i * 3.52, 0.563, 9.58, 1.96, glass)
    m.box(3, 44, 0, 27.11, 1.21, 27.11, pale)
    m.cyl(3, 55.4, 0, 18.04, 0.502, 22.37, green, 4, Math.PI / 4)
    m.cyl(3, 67.83, 0, 0.162, 0.091, 4.63, pale, 8)
  }
  return m.mesh('Bund ' + style)
}
export const peaceHotel = () => bund('hotel')
export const dome = () => bund('dome')
