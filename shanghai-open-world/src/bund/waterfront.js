import { Color } from 'three'
import { Model, random } from '../../assets/kit.js'
import { atDepth } from './lens.js'
import { finish } from './materials.js'

// Two or more surveyed roof corners define the visible returns of each
// facade. Place each course in metres, with actual projecting sills/reveals.
function wall(left, right) {
  const a = atDepth(...left), b = atDepth(...right)
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz)
  const point = (u, y, offset = 0) => [a.x + dx * u - dz * offset / length, y, a.z + dz * u + dx * offset / length]
  const panel = (m, u, v, y, top, offset, paint) => {
    m.face([point(u, y, offset), point(v, y, offset), point(v, top, offset), point(u, top, offset)], paint)
  }
  function shell(m, paint) {
    m.face([point(0, 0), point(1, 0), point(1, b.y), point(0, a.y)], paint)
  }
  return { point, panel, shell, h: Math.min(a.y, b.y) }
}

// Glass office blocks on either side of the gold facade.
function offices(glazing, trim, rand) {
  const color = new Color()
  for (const [path, columns, tint, levels] of [
    [[[1450, 734, 1080], [1509, 735, 1068]], 15, 0x596675, 35],
    [[[1509, 722, 1068], [1536, 737, 1079], [1558, 740, 1097]], 6, 0x334052, 32],
    [[[1647, 699, 1270], [1689, 691, 1256], [1722, 704, 1276]], 9, 0x4d5a5c, 35],
  ]) {
    for (let i = 1; i < path.length; i++) {
      const { shell, point, panel, h } = wall(path[i - 1], path[i])
      const side = i === 2, floor = (h - 21) / levels
      shell(glazing, side ? 0x535e69 : tint)
      const a = atDepth(...path[i - 1]), b = atDepth(...path[i])
      trim.rod(point(0, a.y, 0.32), point(1, b.y, 0.32), 0.67, 0x736a5f)
      for (let j = 0; j < levels; j++) {
        const y = j * floor
        const shadow = 0.38 + 0.55 * (j / levels) + (side ? 0.38 : 0)
        panel(trim, 0, 1, y, y + floor * 0.32, 0.13, j % 4 ? 0x292e35 : 0x424952)
        panel(trim, 0, 1, y + floor * 0.32, y + floor * 0.413, 0.15, side ? 0x909199 : 0x6f6d68)
        for (let k = 0; k < columns; k++) {
          color.set(tint).multiplyScalar(shadow * (0.47 + rand() * 1.27))
          panel(glazing, k / columns, (k + 0.84) / columns, y + floor * 0.41, y + floor * 0.95, 0.08, color)
        }
      }
      for (let k = 0; k < columns; k++) {
        const u = k / columns
        const rib = path[0][0] === 1509
        panel(trim, u, u + (rib ? 0.027 : 0.006), 0, h - 1, 0.31, rib ? 0x191c26 : 0x394147)
      }
    }
  }
  for (const [u, v, span, paint] of [[1494, 803, 13, 0x20242a], [1517, 919, 34, 0x686f73], [1481, 938, 49, 0x413235]]) {
    const { x, y, z, scale } = atDepth(u, v, 870)
    trim.box(x, y / 2, z, span * scale, y, 9, paint)
    for (let j = 0; j < y; j += 3.7) trim.box(x, j, z, span * scale + 0.4, 0.36, 9.4, 0x2f2c2e)
  }
}

function riversideHotel(glazing, trim, rand) {
  const west = [1354, 804, 941], corner = [1413, 791, 917], east = [1461, 798, 933]
  const tint = new Color()
  for (const [a, b, columns, base] of [[west, corner, 7, 6], [corner, east, 6, 5]]) {
    const { point, panel, shell, h } = wall(a, b)
    const step = (h - 22) / 18
    shell(trim, a === west ? 0xa18071 : 0x84685b)
    for (let k = 0; k < columns; k++) {
      const u = (k + 0.21) / columns, v = (k + 0.73) / columns
      const d = k / columns
      panel(trim, d, d + 0.024, 0, h, 0.45, 0x896b5d)
      for (let j = 1; j <= 17; j++) {
        const y = j * step + base
        tint.set(0x92776c).multiplyScalar(0.39 + 0.037 * j)
        panel(trim, d + 0.025, d + 0.975 / columns, y, y + step, 0.14, tint)
        panel(trim, u - 0.009, v + 0.009, y, y + step * 0.78, 0.27, 0x635044)
        tint.set(0x77787a).multiplyScalar((0.29 + j / 19) * (0.61 + 1.54 * rand()))
        panel(glazing, u, v, y + 0.53, y + step * 0.68, 0.35, tint)
        panel(trim, u, v, y + 0.26, y + 0.55, 0.51, 0xb39679)
      }
      panel(glazing, u - 0.02, v + 0.02, h - 14, h - 2, 0.72, 0x45555d)
    }
    for (const h0 of [h - 15, h - 1, h]) {
      trim.rod(point(0, h0, 1), point(1, h0, 1), 0.6, 0x55433b)
    }
    const rise = a === west ? 13 : 8
    trim.face([point(0, h), point(1, h), point(1, h + rise), point(0.32, h + rise - 2)], 0x90695a)
  }
  const { x, y, z } = atDepth(1432, 788, 899)
  trim.box(x, y, z, 26, 7.42, 6.13, 0x443235)
  for (let i = 0; i < 10; i++) trim.box(x - 14, y - 26 - i * 4.75, z, 1.73, 2.62, 0.76, 0xc29a42)
}

// Rounded ochre podium and low blue return along the water.
function gallery(glazing, trim, rand) {
  const { x, y, z, scale } = atDepth(1221, 885, 795)
  const r = scale * 64
  glazing.cyl(x, y / 2, z, r, r, y, 0x33434e, 48)
  for (let i = 0; i < 7; i++) {
    const h = y - 7.55 * i
    trim.cyl(x, h, z, r + 0.73, r + 0.71, 2.97, i < 2 ? 0xbe9d68 : 0x925a49, 48)
    trim.cyl(x, h - 1.66, z, r + 0.73, r + 0.73, 0.41, 0x4f3e34, 48)
  }
  for (let i = -15; i < 14; i++) {
    const a = i * Math.PI / 26
    trim.cyl(x + Math.sin(a) * r, y / 2, z + Math.cos(a) * r, 0.28, 0.28, y, 0x77695b, 5)
  }
  for (const [a, b] of [[[1283, 897, 756], [1352, 904, 772]], [[1158, 932, 750], [1214, 934, 744]]]) {
    const { panel, shell, h } = wall(a, b)
    shell(glazing, 0x293b4a)
    for (let j = 0; j < h - 3; j += 3.94) {
      panel(trim, 0, 1, j, j + 0.88, 0.4, a[0] < 1200 ? 0x8a8581 : 0x335a65)
      for (let k = 0; k < 13; k++) {
        panel(glazing, k / 13, (k + 0.83) / 13, j + 1.1, j + 3.63, 0.32, rand() < 0.33 ? 0x324f5b : 0x192935)
      }
    }
  }
}

export function waterfront(scene) {
  const panes = new Model(), trim = new Model(), rand = random(628)
  offices(panes, trim, rand)
  riversideHotel(panes, trim, rand)
  gallery(panes, trim, rand)
  scene.add(panes.mesh('Pujiang glazing', finish(0.31, 0.36)), trim.mesh('Riverside masonry', finish(0.65, 0.12)))
}
