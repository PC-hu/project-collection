import { Model, random } from '../../assets/kit.js'
import { atDepth } from './lens.js'
import { finish } from './materials.js'
import { conference } from '../../assets/conference.js'

// Align the long axis with the two globe centres in the reference. Keep
// playable dimensions and the off-axis camera independent of each other.
export function conventionCentre() {
  const left = atDepth(339, 929, 790), right = atDepth(516, 921, 741)
  const building = conference(1)
  building.position.set((left.x + right.x) / 2, 0, (left.z + right.z) / 2)
  building.rotation.y = -Math.atan2(right.z - left.z, right.x - left.x)
  return building
}

export function riverbank(scene) {
  scene.add(conventionCentre())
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
