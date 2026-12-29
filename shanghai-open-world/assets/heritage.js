import { DoubleSide, MeshStandardMaterial } from 'three'

export const masonry = new MeshStandardMaterial({
  name: 'Bund limestone', roughness: 0.86, metalness: 0.02, vertexColors: true,
})
const cloth = new MeshStandardMaterial({ name: 'Woven cloth', roughness: 0.91, vertexColors: true, side: DoubleSide })

// A folded flag extending along -Z above the east facade. Coordinates use
// the thirty-by-twenty grid of the flag, measured from the top of the hoist.
export function rooftopFlag(m, x, y, z, scale) {
  m.surface(cloth)
  const point = (u, v, lift = 0) => [
    x + scale * (1.24 * Math.sin(u * 0.277) + lift), y - scale * (v + 0.9 * Math.sin(u * 0.32)), z - scale * u,
  ]
  for (let i = 0; i < 30; i++) m.face([point(i, 20), point(i + 1, 20), point(i + 1, 0), point(i, 0)], 0xb92026)
  for (const [u, v, r] of [[5, 5, 3], [10, 2, 1], [12, 4, 1], [12, 7, 1], [10, 9, 1]]) {
    const start = r === 3 ? -Math.PI / 2 : Math.atan2(5 - v, 5 - u)
    const tip = i => point(u + r * Math.cos(start + i * Math.PI / 5) * (i % 2 ? 0.38 : 1),
      v + r * Math.sin(start + i * Math.PI / 5) * (i % 2 ? 0.38 : 1), 0.32)
    for (let i = 0; i < 10; i++) m.face([point(u, v, 0.32), tip(i), tip(i + 1)], 0xffcf45)
  }
}
