// One world unit is one game metre. East is +X, south is +Z.
// Water, roads, map, movement and bridge decks all use the same centre lines.
export const bank = 146
export const bridges = [-384, 384]
export const bridgeHalf = 11
export const limit = { x: 902, z: 780 }
export const columns = [190, 330, 470, 610, 750, 890]
export const rows = Array.from({ length: 13 }, (_, i) => (i - 6) * 128)
export const landmarks = [
  { id: 'pearl', x: 254, z: -90, w: 60, d: 60, h: 216 },
  { id: 'jinmao', x: 392, z: 36, w: 43, d: 43, h: 212 },
  { id: 'world', x: 533, z: 94, w: 54, d: 32, h: 256 },
  { id: 'aurora', x: 239, z: 168, w: 24.25, d: 33.18, h: 96 },
  { id: 'tower', x: 404, z: 179, w: 64, d: 64, h: 296 },
]
export const stops = [
  { name: '外滩', en: 'The Bund', x: -155, z: 8, yaw: Math.PI / 2 },
  { name: '海关大楼', en: 'Customs House', x: -155, z: 38, yaw: -Math.PI / 2, pitch: -0.206 },
  { name: '南京东路', en: 'East Nanjing Rd', x: -505, z: -128, yaw: Math.PI / 2 },
  { name: '北岸大桥', en: 'North Bridge', x: -95, z: -384, yaw: Math.PI / 2 },
  { name: '东方明珠', en: 'Oriental Pearl', x: 166, z: -19, yaw: 0.892, pitch: -0.34 },
  { name: '陆家嘴', en: 'Lujiazui', x: 306, z: 103, yaw: 1.48, pitch: -0.28 },
  { name: '上海中心', en: 'Shanghai Tower', x: 404, z: 311, yaw: 0, pitch: -0.33 },
  { name: '滨江公园', en: 'Riverside Park', x: 238, z: 320, yaw: -1.57 },
]
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
export const toward = (v, target, delta) => v + clamp(target - v, -delta, delta)
export const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export const onBridge = (z, margin = 0) => bridges.some(b => Math.abs(z - b) <= bridgeHalf - margin)
export const inRiver = (x, z, margin = 0) => Math.abs(x) < bank + margin && !onBridge(z, margin)
export const nearest = (set, n) => set.reduce((a, b) => Math.abs(a - n) <= Math.abs(b - n) ? a : b)

export function district(x, z) {
  if (Math.abs(x) < bank) {
    if (onBridge(z)) return z < 0 ? stops[3] : { name: '南岸大桥', en: 'South Bridge' }
    return { name: '黄浦江', en: 'Huangpu River' }
  }
  if (x < -295) return Math.abs(z + 128) < 86 ? stops[2] : { name: '黄浦街区', en: 'Huangpu' }
  if (x < 0) return x < -180 && Math.abs(z - 39) < 39 ? stops[1] : stops[0]
  if (x < 330 && z > 256 && z < 384) return stops[7]
  if (x < 330 && z < 0 && z > -160) return stops[4]
  if (Math.abs(x - 404) < 67 && z > 128 && z < 326) return stops[6]
  return stops[5]
}

export function street(x, z, yaw) {
  const east = Math.sign(Math.sin(yaw) || 1)
  const north = Math.cos(yaw) >= 0
  if (Math.abs(x) < columns[0] && onBridge(z)) {
    return { x, z: nearest(bridges, z) + east * 2.36, yaw: east * Math.PI / 2 }
  }
  const cx = Math.sign(x || 1) * nearest(columns, Math.abs(x))
  const cz = nearest(rows, z)
  if (Math.abs(x) >= columns[0] && Math.abs(z - cz) < Math.abs(x - cx)) {
    return { x, z: cz + east * 2.36, yaw: east * Math.PI / 2 }
  }
  return { x: cx + (north ? 2.36 : -2.36), z, yaw: north ? 0 : Math.PI }
}

// Uniform grid for collision candidates. A collider is a box or a vertical cylinder.
export class Solids {
  cells = new Map()
  add(x, z, w, d, h, round = false, bottom = 0) {
    const item = { x, z, w: w / 2, d: d / 2, h, round, bottom }
    for (let i = Math.floor((x - w / 2) / 32); i <= Math.floor((x + w / 2) / 32); i++) {
      for (let j = Math.floor((z - d / 2) / 32); j <= Math.floor((z + d / 2) / 32); j++) {
        const key = i * 1000 + j
        if (!this.cells.has(key)) this.cells.set(key, [])
        this.cells.get(key).push(item)
      }
    }
  }
  blocked(x, y, z, radius, height) {
    for (let i = Math.floor((x - radius) / 32); i <= Math.floor((x + radius) / 32); i++) {
      for (let j = Math.floor((z - radius) / 32); j <= Math.floor((z + radius) / 32); j++) {
        const items = this.cells.get(i * 1000 + j)
        if (!items) continue
        for (const b of items) {
          if (y >= b.h || y + height <= b.bottom) continue
          const dx = Math.abs(x - b.x)
          const dz = Math.abs(z - b.z)
          if (dx > b.w + radius || dz > b.d + radius) continue
          if (b.round) {
            if (dx * dx + dz * dz < (b.w + radius) ** 2) return true
          } else if (Math.max(0, dx - b.w) ** 2 + Math.max(0, dz - b.d) ** 2 < radius ** 2) return true
        }
      }
    }
    return false
  }
}

// Fit the stepped profiles in vertical bands. The financial centre has two piers
// on either side of the opening, leaving a real flight path below its lintel.
export function landmarkCollision(solids, { id, x, z }) {
  const cylinder = (bottom, top, diameter) => solids.add(x, z, diameter, diameter, top, true, bottom)
  if (id === 'world') {
    solids.add(x, z, 43, 56, 214)
    for (let i = 0; i < 7; i++) {
      const gap = 10 + i * 1.4, depth = 28 - gap
      for (const s of [-1, 1]) solids.add(x, z + (gap + depth / 2) * s, 26, depth, 219 + i * 5, false, 214 + i * 5)
    }
    solids.add(x, z, 21, 55, 256, false, 248)
  } else if (id === 'aurora') {
    solids.add(x, z, 24.25, 33.18, 4.35)
    solids.add(x, z, 22.8, 30.2, 96, false, 4.35)
    solids.add(x + 5.46, z, 6.33, 33.18, 91.6, false, 4.35)
  } else if (id === 'tower') {
    cylinder(0, 6, 78)
    for (let i = 0; i < 10; i++) cylinder(i * 29.6, (i + 1) * 29.6, 73 - i * 2.76)
  } else if (id === 'jinmao') {
    let height = 0
    for (const [i, h] of [40, 24, 19, 17, 15, 13, 11, 9, 8, 7, 6, 5, 4, 4].entries()) {
      cylinder(height, height + h + 1.1, 54.3 - i * 3)
      height += h
    }
    cylinder(height, height + 14, 12)
    cylinder(height + 14, height + 29, 2.2)
  } else if (id === 'pearl') {
    cylinder(0, 4, 56)
    cylinder(4, 131, 13)
    cylinder(131, 178, 5.7)
    cylinder(178, 216, 2)
    for (const [y, r] of [[43.85, 11.85], [127.55, 10.8], [159.25, 3.82]]) {
      cylinder(y - r, y + r, 1.64 * r)
      cylinder(y - r * 0.61, y + r * 0.61, 2.121 * r)
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) {
      const t = i * Math.PI * 2 / 3, r = 24 - j * 2.3
      solids.add(x + Math.sin(t) * r, z + Math.cos(t) * r, 6.9, 6.9, 6 + j * 5, true, j * 5)
    }
  }
}
