import { Color, MeshStandardMaterial } from 'three'
import { Model, random } from './kit.js'

// The two hall centres define a local X axis. Front is +Z. Dimensions are
// fitted to the Bund photograph before the shared gameplay scale is applied.
export const halls = [
  { x: -61.23, y: 39.38, radius: 30.82 },
  { x: 61.23, y: 41.63, radius: 29.03 },
]
export const conferenceScale = 0.31
const limestone = 0xb8a99d, shadow = 0x736561, sill = 0xcbbcae
const drum = 25.6
const finish = (name, roughness, metalness) => new MeshStandardMaterial({ name, roughness, metalness, vertexColors: true })
const stone = finish('Warm limestone', 0.73, 0.03)
const mullions = finish('Weathered aluminium', 0.41, 0.47)
const glass = finish('Tinted globe panels', 0.37, 0.31)

// A small hand-drawn pattern of enamel panels on the upper hemisphere.
// Rows run from the top of the visible land mass to the equator.
const mosaic = [
  '     ggg gggg    ',
  '  gggggggggggg  g',
  ' gggggaaagggg gg ',
  ' ggaaaaagggg  g  ',
  '  aaaaaaag  g    ',
  '  gaaaaag  g     ',
  '    gg g  g      ',
  '   g gg  g       ',
  '    gg g         ',
  '     g  g  g     ',
]
function glazing(m, rand) {
  const tint = new Color()
  for (const { x, y, radius } of halls) {
    const pitch = Math.PI / 36
    const point = (i, j, r = radius) => {
      const a = i * pitch, b = j * pitch
      return [x + Math.sin(a) * Math.cos(b) * r, y + Math.sin(b) * r, Math.cos(a) * Math.cos(b) * r]
    }
    const bottom = Math.floor(Math.asin((drum - y) / radius) / pitch)
    for (let i = -36; i < 36; i++) {
      for (let j = bottom; j < 18; j++) {
        const motif = mosaic[9 - j]?.[i + (x > 0 ? 3 : 9)]
        const color = j < 0 ? (j < -3 ? 0x102d32 : 0x29474c)
          : motif === 'a' && x > 0 ? 0xdb8150 : motif && motif !== ' ' ? 0x246c66 : 0x89a7ae
        tint.set(color).multiplyScalar(0.8 + rand() * 0.36)
        const patch = [point(i, j), point(i + 1, j), point(i + 1, j + 1)]
        if (j < 17) patch.push(point(i, j + 1))
        m.face(patch, tint)
        // Thin radial ribbons avoid thousands of capped cylinders. Extend
        // across the chord of the pane so that they meet at the corners.
        const r = radius + 0.055, t = i % 4 ? 0.029 : 0.064
        if (j < 17) m.face([point(i - t, j, r), point(i + t, j, r),
          point(i + t, j + 1, r), point(i - t, j + 1, r)], 0x6f7776)
        const w = j % 3 ? 0.024 : 0.071
        m.face([point(i, j - w, r), point(i + 1, j - w, r),
          point(i + 1, j + w, r), point(i, j + w, r)], j === 0 ? 0x444749 : 0x7c8180)
      }
    }
    m.cyl(x, drum / 2, 0, radius + 0.8, radius + 0.8, drum, 0x566571, 72)
  }
}

export function conference(scale = conferenceScale) {
  const m = new Model(), rand = random(670)
  const x = 7, z = 36, width = 98, height = 57.86, spring = 47.3
  m.surface(stone)
  m.box(x, height / 2, 4, width, height, 64, 0x9b8377)
  for (const { x, radius } of halls) {
    for (const y of [0.51, 6.4, 11.2, 16, 20.8, drum]) {
      m.cyl(x, y, 0, radius + 2.2, radius + 2.2, 0.86, limestone, 72)
      m.cyl(x, y - 0.45, 0, radius + 1.75, radius + 1.75, 0.16, shadow, 72)
    }
  }
  for (const side of [-1, 1]) {
    const front = side === 1 ? z : -28
    for (let i = -4; i <= 4; i++) {
      const cx = x + i * width / 9
      for (const s of [-1, 1]) {
        const px = cx + 4.76 * s
        m.cyl(px, spring / 2, front + side, 0.85, 0.7, spring, limestone, 10)
        m.box(px, 2.25, front + side, 1.74, 4.5, 1.97, shadow)
        m.box(px, spring, front + side, 1.93, 1.32, 1.99, sill)
      }
      const arch = t => [cx + 4.76 * Math.cos(t), spring + 5.77 * Math.sin(t), front + side]
      for (let j = 0; j < 12; j++) {
        m.rod(arch(Math.PI * j / 12), arch(Math.PI * (j + 1) / 12), 0.73, limestone)
      }
      m.box(cx, 53.43, front + 1.1 * side, 1.26, 1.92, 1.54, sill)
    }
    for (const h of [1, 12, 22, 34.5, 54.6, 57.5]) {
      m.box(x, h, front + 0.79 * side, width + 1.04, 0.91, 2.42, limestone)
      m.box(x, h - 0.6, front + 0.69 * side, width, 0.21, 2.13, shadow)
    }
  }
  m.box(x, height, 4, width + 2, 0.73, 66, 0xc6bbb0)
  m.box(x, height + 0.62, 4, width - 5, 1.04, 60, 0x776961)
  m.box(0, 25, -23, 166, 50, 9, 0xa69b8f)
  m.box(0, 50, -23, 167, 0.68, 9.5, sill)
  for (let i = 0; i < 4; i++) m.box(x, 0.24 + i * 0.39, z + 2.9 - i * 0.69, 44 - i * 0.6, 0.47, 2.3, 0x847c72)
  m.surface(mullions)
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) m.box(side * 73 + i * 2, 24.7, -27.7, 0.5, 50, 0.6, 0xc3b4a4)
    for (let i = 1; i <= 10; i++) m.box(side * 73, i * 4.5, -27.7, 19.6, 0.57, 0.72, 0x98887b)
  }
  for (const { x, radius } of halls) for (let i = 0; i < 72; i++) {
    const angle = i * Math.PI / 36, r = radius + 0.89
    m.box(x + r * Math.sin(angle), drum / 2, r * Math.cos(angle), 0.31, drum, 0.39, 0xa39c97, angle)
  }
  for (const side of [-1, 1]) for (let i = -4; i <= 4; i++) {
    const cx = x + i * width / 9, front = side === 1 ? z : -28
    for (let k = -2; k <= 2; k++) {
      const h = 52.65 - k * k * 0.95
      m.box(cx + k * 1.69, h / 2, front + 0.46 * side, 0.29, h, 0.56, 0xb5ad9f)
    }
    for (let k = 1; k < 14; k++) m.box(cx, k * 3.69, front + 0.46 * side, k < 13 ? 8.33 : 6.7, 0.28, 0.44, 0xaea598)
  }
  m.surface(glass)
  for (const side of [-1, 1]) for (let i = -4; i <= 4; i++) {
    const cx = x + i * width / 9, front = side === 1 ? z : -28
    m.box(cx, spring / 2, front, 8.5, spring, 0.57, 0x3d505b)
    m.rod([cx, spring, front], [cx, spring, front + 0.28 * side], 4.31, 0x354750, 20)
  }
  for (const side of [-1, 1]) m.box(side * 73, 25, -27.43, 19.1, 48, 0.36, 0x556371)
  glazing(m, rand)
  const building = m.mesh('Shanghai International Convention Center')
  building.scale.setScalar(scale)
  return building
}
