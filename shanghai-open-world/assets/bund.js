import { customsHouse } from './customs.js'
import { masonry, rooftopFlag } from './heritage.js'
import { Model } from './kit.js'

const pale = 0xc4b5a3, stone = 0xa39585, trim = 0xb4a392, glass = 0x393c40, green = 0x284238
const tau = Math.PI * 2
// The river façade faces +X. The base has a 44 × 46 footprint.
export function bund(style = 'clock') {
  if (style === 'clock') return customsHouse()
  const m = new Model()
  const hotel = style === 'hotel', dome = style === 'dome'
  const h = hotel ? 32 : 24
  if (hotel) m.surface(masonry)
  m.box(0, h / 2, 0, 42, h, 46, hotel ? 0x907461 : stone)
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
  if (dome || hotel) {
    for (let j = 1; j < h; j++) {
      m.box(21.001, j, 0, 0.109, 0.04, 45.91, 0x726759)
      for (const side of [-1, 1]) m.box(0, j, side * 23.01, 41.99, 0.04, 0.1, 0x726759)
    }
    for (let j = -18; j <= 18; j++) {
      m.box(21.71, h - 0.78, 1.22 * j, 0.896, 0.783, 0.494, trim)
    }
    for (let j = -5; j <= 5; j++) for (let y = 8.8; y < h; y += 4.3) {
      m.box(21.29, y + 0.79, j * 4.06, 0.115, 0.11, 2.39, 0x705b4c)
      m.box(21.31, y + 1.52, j * 4.06, 0.43, 0.29, 2.69, trim)
      for (const s of [-1, 1]) {
        m.box(j * 3.7, y, 23.17 * s, 0.111, 2.74, 0.13, 0x897663)
        m.box(j * 3.7, y + 0.78, 23.16 * s, 2.1, 0.134, 0.11, 0x756250)
        m.box(j * 3.7, y - 1.47, 23.17 * s, 2.59, 0.154, 0.41, trim)
      }
    }
  }
  if (!hotel) {
    m.box(22.28, 20.54, 0, 4.26, 1.73, 29.7, pale)
    m.box(22.28, 21.69, 0, 4.52, 0.58, 30.8, stone)
    if (!dome) m.face([[24.56, 21.98, 15], [24.56, 21.98, -15], [24.56, 27.9, 0]], pale)
    if (!dome) for (const s of [-1, 1]) m.box(23.5, 24.94, 7.47 * s, 2.79, 0.66, 16.79, trim, 0, 0.39 * s)
  }
  if (dome) {
    m.box(22.38, 22.94, 0, 4.13, 2.32, 31, trim)
    m.box(22.38, 24.39, 0, 4.23, 0.56, 31.63, pale)
    for (let i = -12; i <= 12; i++) m.box(24.11, 23.81, 1.21 * i, 0.719, 0.86, 0.419, pale)
    m.cyl(0, 28.18, 0, 13.38, 13.27, 7.14, trim, 24)
    m.cyl(0, 32.37, 0, 10.76, 10.76, 4.74, glass, 24)
    for (let i = 0; i < 20; i++) m.cyl(10.83 * Math.sin(i * tau / 20), 32.46, 10.83 * Math.cos(i * tau / 20), 0.43, 0.41, 5.34, pale, 6)
    m.oval(0, 34.51, 0, 11.7, 8.84, 11.71, 0xc1b9a9, 32)
    m.cyl(0, 35.13, 0, 12.37, 12.39, 1.14, pale, 32)
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16
      const pt = t => [11.74 * Math.sin(a) * Math.cos(t), 34.51 + 8.86 * Math.sin(t), 11.74 * Math.cos(a) * Math.cos(t)]
      for (let j = 1; j < 9; j++) m.rod(pt(j * Math.PI / 20), pt((j + 1) * Math.PI / 20), 0.103, trim, 4)
    }
    m.cyl(0, 43.48, 0, 3.47, 3.23, 1.26, 0x8e7f71, 16)
    m.cyl(0, 44.41, 0, 3.88, 3.92, 0.63, pale, 24)
    m.cyl(0, 45.88, 0, 1.47, 1.18, 2.31, 0xa39a89, 12)
    m.cyl(0, 47.42, 0, 0.37, 0.121, 1.14, 0x443832, 10)
  } else if (hotel) {
    m.box(3, 38, 0, 26, 11.83, 26, 0x896f5f)
    for (let i = -3; i <= 3; i++) m.box(16.15, 38.45, i * 3.52, 0.563, 9.58, 1.96, glass)
    m.box(3, 44, 0, 27.11, 1.21, 27.11, pale)
    for (const h of [36, 39.1, 42.2]) m.box(16.3, h, 0, 0.51, 0.74, 26.12, 0x977961)
    const ridge = 0x9d4633
    m.box(3, 45.34, 0, 24.12, 2.31, 24.12, green)
    m.box(3, 46.53, 0, 24.37, 0.44, 24.37, ridge)
    m.loft([[46.67, 24, 24, 3], [61.9, 4.6, 4.6, 3]], green)
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      m.rod([3 + a * 12, 46.56, b * 12], [3 + a * 2.31, 61.99, b * 2.31], 0.199, ridge, 5)
      m.box(3 + a * 1.38, 64.12, b * 1.38, 0.39, 3.95, 0.39, ridge)
    }
    m.box(3, 63.98, 0, 2.73, 4.03, 2.73, glass)
    for (const h of [62.2, 65.75]) m.box(3, h, 0, 3.91, 0.67, 3.91, ridge)
    m.cyl(3, 67.4, 0, 0.138, 0.076, 5.06, pale, 8)
    rooftopFlag(m, 3, 69.88, 0, 0.106)
  }
  return m.mesh('Bund ' + style, masonry)
}
export const peaceHotel = () => bund('hotel')
export const dome = () => bund('dome')
