import { Model, random } from './kit.js'

const iron = 0x214343, gold = 0xe6ad50, stone = 0xf0dec0, wood = 0xa05431
export function lamppost() {
  const m = new Model()
  m.cyl(0, 0.095, 0, 0.34, 0.32, 0.19, iron, 8)
  m.cyl(0, 0.59, 0, 0.233, 0.159, 0.94, iron, 8)
  m.cyl(0, 2.88, 0, 0.132, 0.079, 4.22, iron, 10)
  for (const y of [0.24, 1.04, 1.17, 3.86, 4.59]) m.cyl(0, y, 0, y < 2 ? 0.206 : 0.139, y < 2 ? 0.198 : 0.142, 0.082, gold, 10)
  for (const s of [-1, 1]) {
    m.rod([0, 3.9, 0], [s * 0.71, 4.48, 0], 0.055, iron)
    m.rod([s * 0.71, 4.48, 0], [s * 0.71, 4.74, 0], 0.052, iron)
  }
  m.box(0, 4.43, 0, 1.58, 0.1, 0.134, iron)
  for (const s of [-1, 0, 1]) {
    const x = s * 0.71, y = s ? 4.73 : 5.07
    m.cyl(x, y - 0.07, 0, 0.127, 0.18, 0.21, iron, 8)
    m.cyl(x, y + 0.02, 0, 0.198, 0.2, 0.063, gold, 8)
    m.oval(x, y + 0.297, 0, 0.293, 0.35, 0.293, 0xfff6c4, 10)
    m.cyl(x, y + 0.586, 0, 0.227, 0.048, 0.141, iron, 8)
    m.cyl(x, y + 0.715, 0, 0.054, 0.022, 0.143, gold, 8)
  }
  return m.mesh('Promenade lantern')
}

export function bench() {
  const m = new Model()
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) m.box(s * 0.77, 0.24, d * 0.242, 0.076, 0.48, 0.078, iron)
    m.box(s * 0.77, 0.41, 0, 0.084, 0.079, 0.708, iron)
    m.box(s * 0.77, 0.71, 0.309, 0.076, 0.593, 0.074, iron, 0, 0.148)
    m.box(s * 0.81, 0.706, 0, 0.093, 0.048, 0.653, iron)
    m.box(s * 0.81, 0.551, -0.25, 0.049, 0.28, 0.049, iron)
  }
  for (let i = -2; i <= 2; i++) m.box(0, 0.473, 0.119 * i, 1.944, 0.064, 0.103, wood)
  for (let i = 0; i < 3; i++) m.box(0, 0.68 + 0.116 * i, 0.262 + 0.017 * i, 1.948, 0.098, 0.04, wood, 0, 0.148)
  return m.mesh('Wooden bench')
}

export function planeTree(seed = 3) {
  const m = new Model(), rand = random(seed)
  m.cyl(0, 1.56, 0, 0.29, 0.19, 3.12, 0x6c5040, 7)
  m.cyl(0, 0.58, 0, 0.302, 0.271, 1.16, 0xe3d7ba, 7)
  for (let i = 0; i < 6; i++) {
    const a = (i + rand() * 0.52) * Math.PI / 3
    const x = Math.sin(a) * 1.84, z = Math.cos(a) * 1.84, y = 4.02 + rand() * 1.51
    m.rod([0, 2.27 + rand() * 0.7, 0], [x, y, z], 0.17, 0x634534, 6, 0.061)
    m.oval(x, y + 0.72, z, 2.12, 1.86, 2.08, [0x377354, 0x498343, 0x5a9245][i % 3], 0, a)
    m.oval(x * 0.914, y + 1.62, z * 0.914, 1.93, 1.39, 1.96, i % 2 ? 0x74a546 : 0x96b94c, 0, a)
  }
  m.oval(0, 7.17, 0, 2.66, 1.88, 2.58, 0x88af42)
  return m.mesh('London plane')
}

export function planter() {
  const m = new Model(), rand = random(726)
  m.loft([[0, 2.82, 0.784], [0.46, 3, 1], [0.544, 3.06, 1.04]], [0xa98f7f, stone])
  m.box(0, 0.609, 0, 2.914, 0.238, 0.916, 0x336443)
  for (let i = 0; i < 64; i++) {
    const x = (rand() - 0.5) * 2.9, z = (rand() - 0.5) * 0.92
    m.oval(x, 0.708 + rand() * 0.139, z, 0.145, 0.143, 0.133, [0xff532a, 0xffb833, 0xdb213b, 0x769e3b][i % 4])
  }
  return m.mesh('Marigolds')
}

export function railing() {
  const m = new Model()
  for (const y of [0.206, 0.797, 0.972]) m.box(0, y, 0, 4, 0.054, 0.073, iron)
  m.box(0, 1.021, 0, 4, 0.087, 0.138, wood)
  for (let i = -7; i <= 7; i++) m.box(i * 0.233, 0.574, 0, 0.036, 0.795, 0.042, iron)
  for (const s of [-1, 1]) {
    m.box(1.88 * s, 0.539, 0, 0.24, 1.077, 0.37, stone)
    m.box(1.88 * s, 1.087, 0, 0.24, 0.097, 0.471, 0xead3ac)
    m.box(1.88 * s, 0.113, 0, 0.24, 0.223, 0.494, 0xb9a684)
  }
  return m.mesh('Quay railing')
}
