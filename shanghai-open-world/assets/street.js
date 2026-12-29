import { MeshStandardMaterial } from 'three'
import { Model } from './kit.js'

const iron = 0x393a3a, steel = 0x727274, stone = 0xa49d93, wood = 0x885539
const powderCoat = new MeshStandardMaterial({ name: 'Enamel', vertexColors: true, metalness: 0.34, roughness: 0.43 })
const granite = new MeshStandardMaterial({ name: 'Granite', vertexColors: true, metalness: 0, roughness: 0.86 })
const diffuser = new MeshStandardMaterial({ name: 'Frosted lens', vertexColors: true, roughness: 0.23, emissive: 0x524b42 })
const steelFinish = new MeshStandardMaterial({ name: 'Brushed steel', vertexColors: true, metalness: 0.61, roughness: 0.31 })

// A tapered four-sided stone plinth supports one faceted lantern at the quay.
export function lamppost() {
  const m = new Model()
  m.surface(granite)
  m.loft([[0, 1.13, 0.76], [1.18, 1.01, 0.63]], stone)
  m.box(0, 0.74, 0, 1.065, 0.019, 0.689, 0x726e6c)
  m.box(0, 1.19, 0, 1.056, 0.047, 0.664, 0xbfb9b3)
  m.surface(powderCoat)
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    m.cyl(a * 0.16, 1.233, b * 0.115, 0.017, 0.017, 0.029, steel, 6)
  }
  m.box(0, 1.224, 0, 0.409, 0.031, 0.321, iron)
  m.cyl(0, 1.245, 0, 0.152, 0.137, 0.078, steel, 12)
  m.cyl(0, 2.48, 0, 0.094, 0.066, 2.42, iron, 12)
  m.cyl(0, 3.71, 0, 0.068, 0.135, 0.18, 0x28272b, 12)
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * i / 3, x = Math.cos(a), z = Math.sin(a)
    m.rod([0.121 * x, 3.79, 0.121 * z], [0.256 * x, 4.46, 0.256 * z], 0.015, iron)
  }
  for (const [h, r] of [[3.8, 0.133], [4.42, 0.26], [4.46, 0.294]]) {
    m.cyl(0, h, 0, r, r, 0.036, iron, 16)
  }
  m.cyl(0, 4.53, 0, 0.294, 0.211, 0.135, steel, 20)
  m.cyl(0, 4.634, 0, 0.211, 0.055, 0.073, steel, 20)
  m.cyl(0, 4.686, 0, 0.061, 0.045, 0.038, iron)
  m.surface(diffuser)
  m.cyl(0, 4.125, 0, 0.118, 0.245, 0.648, 0xe8e7dd, 12)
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

export function railing() {
  const m = new Model()
  // The lower edge sits in the granite curb. Each support rakes outboard.
  for (let j = -2; j < 2; j++) {
    const x = j + 0.5
    m.box(x, 0.188, -0.108, 0.126, 0.071, 0.175, steel)
    for (const s of [-1, 1]) {
      const u = x + s * 0.028
      m.rod([u, 0.195, -0.115], [u, 1.05, 0.202], 0.032, iron, 4)
    }
    for (const y of [0.288, 0.92]) {
      const z = -0.115 + (y - 0.195) * 0.37
      m.rod([x - 0.055, y, z], [x + 0.055, y, z], 0.021, 0xb4b2ae)
    }
  }
  for (let j = 0; j < 6; j++) {
    const y = 0.29 + j * 0.133
    const z = -0.115 + (y - 0.195) * 0.37
    m.rod([-2, y, z], [2, y, z], 0.011, steel, 6)
  }
  m.box(0, 1.047, 0.202, 4, 0.043, 0.097, iron)
  m.rod([-2, 1.108, 0.202], [2, 1.108, 0.202], 0.061, 0x6e6b67, 14)
  return m.mesh('Quay railing', steelFinish)
}
