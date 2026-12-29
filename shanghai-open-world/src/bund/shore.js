import { Model, random } from '../../assets/kit.js'
import { atDepth } from './lens.js'
import { finish, curtainWall } from './materials.js'

// Shanghai International Convention Center. Curved ribs surround two glazed
// globes. The blue/green variations are vertex colours on the actual facets.
function conventionCentre(scene) {
  const rand = random(670), globe = new Model(), skeleton = new Model(), arcade = new Model()
  const bronze = 0x837668, limestone = 0xc0afa1, joint = 0x484346
  for (const [u, v, size, depth] of [[339, 929, 60, 790], [516, 921, 54, 741]]) {
    const { x, y, z, scale } = atDepth(u, v, depth)
    const r = size * scale
    function pt(i, j) {
      const a = i * Math.PI / 30, b = j * Math.PI / 24
      return [x + Math.sin(a) * Math.cos(b) * r, y + Math.sin(b) * r, z + Math.cos(a) * Math.cos(b) * r]
    }
    for (let i = 0; i < 60; i++) {
      for (let j = -6; j < 12; j++) {
        const patch = Math.cos(i * 0.6 + j) + Math.sin(i * 0.46 - j * 0.63) + rand()
        const color = j < 0 ? 0x173138 : patch < 0.83 ? 0x6199a6 : patch > 2 ? 0xcf8b65 : 0x507e6b
        const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1)
        globe.face([a, b, c, d], color)
        if (i % 2 === 0) skeleton.rod(a, d, 0.135, bronze, 4)
        if (j % 2 === 0) skeleton.rod(a, b, j === 0 ? 0.42 : 0.14, j === 0 ? joint : limestone, 4)
      }
    }
    arcade.cyl(x, 10, z, r + 1, r + 1, 19, 0x536376, 44)
    for (const h of [8, 13, 18, 19.1]) skeleton.cyl(x, h, z, r + 3, r + 3, 0.78, limestone, 44)
  }
  const { x, y, z, scale: k } = atDepth(383, 888, 729)
  const w = k * 150
  arcade.box(x, y / 2, z - 8, w, y, 16, 0x745e55)
  for (let i = 0; i < 9; i++) {
    const cx = x + w * (i - 4) / 9
    const radius = w / 18 - 0.75
    for (const side of [-1, 1]) {
      const px = cx + radius * side
      skeleton.cyl(px, (y - 9) / 2, z + 0.8, 0.83, 0.77, y - 9, limestone, 8)
      skeleton.cyl(px, y - 9, z + 0.8, 0.96, 1, 1.16, bronze, 8)
    }
    const arch = t => [cx + radius * Math.cos(t), y - 9 + 5.3 * Math.sin(t), z + 0.8]
    for (let j = 0; j < 10; j++) skeleton.rod(arch(Math.PI * j / 10), arch(Math.PI * (j + 1) / 10), 0.67, limestone)
    for (const offset of [-1.15, 0, 1.15]) skeleton.box(cx + offset, (y - 7) / 2, z + 0.32, 0.24, y - 7, 0.33, limestone)
  }
  for (const h of [12, 29, y - 4, y - 1, y]) skeleton.box(x, h, z + 0.6, w + 1.3, 1, 2.6, limestone)
  scene.add(skeleton.mesh('Convention Centre arcades', finish(0.6, 0.1)), globe.mesh('Globe curtain walls', finish(0.21, 0.43)),
    arcade.mesh('Conference halls', curtainWall()))
}

export function riverbank(scene) {
  conventionCentre(scene)
  const quay = new Model(), foliage = new Model(), rand = random(221)
  const colors = [0x233023, 0x303623, 0x2b331a, 0x454324, 0x3b4b26, 0x493328]
  function bank(u) {
    const d = 551 + 0.00032 * (u - 720) ** 2 + Math.max(0, 177 - u) * 2 + Math.max(u - 1415, 0) ** 2 * 0.0031
    return atDepth(u, 984, d)
  }
  for (let i = -4; i < 196; i++) {
    const a = bank(i * 10), b = bank(i * 10 + 10)
    const point = (p, h, back = 0) => [p.x, h, p.z - back]
    for (const [low, high, color] of [[0, 1.25, 0x443932], [1.25, 2.78, 0x93877a], [2.78, 3.11, 0x3d4936]]) {
      quay.face([point(a, low), point(b, low), point(b, high), point(a, high)], color)
    }
    quay.rod(point(a, 4), point(b, 4), 0.067, 0xa19791)
    quay.rod(point(a, 3), point(a, 4), 0.075, 0x544c44)
    if (i % 6 === 0) {
      quay.cyl(a.x, 5.3, a.z, 0.091, 0.064, 4.5, 0x473c37, 5)
      quay.oval(a.x, 7.63, a.z, 0.245, 0.28, 0.245, 0xe6d9c0)
    }
    quay.face([point(a, 3.11), point(b, 3.11), point(b, 3.11, 180), point(a, 3.11, 180)], 0x5b594b)
    if (rand() < 0.063 || i < 6) continue
    const r = (1.6 + rand() * 3.4) * (i > 145 ? 1.32 : 1)
    const x = a.x + rand() * 3, z = a.z - 6 - rand() * 9
    quay.cyl(x, 6, z, 0.38, 0.25, 6, 0x2f231d, 5)
    for (let j = 0; j < 8; j++) {
      const shade = Math.floor(rand() * colors.length)
      foliage.oval(x + r * (rand() - 0.5) * 2, 7 + r * rand() * 1.55, z + rand() * r, r, r * 0.76, r,
        colors[j < 2 ? 0 : shade])
    }
    if (i % 3 === 0) quay.box(a.x, 3.78, a.z - 1, 9, 1.3, 2.1, 0x4c591b)
  }
  scene.add(quay.mesh('Embankment', finish(0.75, 0.03)), foliage.mesh('Binjiang tree line', finish(0.94, 0)))
}
