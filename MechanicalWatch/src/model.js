import { dialPrint } from './dial.js'
import * as T from 'three'
import {
  group,
  mesh,
  cut,
  bar,
  ring,
  gear,
  each,
  bearing,
  screw,
  batch,
  brass,
  gold,
  bronze,
  gun,
  base,
  shadow,
  steel,
  polished,
  blue,
  ruby,
  ink,
  enamel,
} from './metal.js'
import { axis, TAU, going, motion, winding, corrector, lock, pallet, escapeTeeth } from './calibre.js'

export const names = {
  drum: '发条盒',
  ratchet: '大钢轮',
  winding: '上链轮',
  crown: '表冠与柄轴',
  center: '中心轮',
  third: '三轮',
  fourth: '四轮 · 秒轮',
  escape: '擒纵轮',
  lever: '擒纵叉',
  balance: '摆轮与游丝',
  minute: '跨轮',
  setter: '拨针轮',
  cannon: '分轮与分针',
  hour: '时轮与时针',
  seconds: '小秒针',
  bridge: '夹板与宝石轴承',
  plate: '主夹板',
  case: '表壳与刻度圈',
}

function spiral(g, z, inside, outside, width, turns, mat) {
  const depth = inside > 0.7 ? 0.235 : 0.095
  const n = turns * 64,
    geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(24 * (n + 1)), 3)
  const normals = new T.BufferAttribute(new Float32Array(24 * (n + 1)), 3)
  const indices = []
  for (let i = 0; i <= n; i++) {
    for (let edge = 0; edge < 4; edge++) {
      const j = i * 8 + edge * 2
      if (i < n) indices.push(j, j + 8, j + 1, j + 8, j + 9, j + 1)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('normal', normals)
  const strip = mat.clone()
  strip.side = T.DoubleSide
  strip.onBeforeCompile = mat.onBeforeCompile
  geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(16 * (n + 1)), 2))
  mesh(g, geometry, strip).userData.dynamic = true
  let previous
  return (inner, outer) => {
    if (previous === inner - outer) return
    previous = inner - outer
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        a = (1 - t) * inner + t * outer - TAU * turns * t
      const r = inside + (outside - inside) * t
      const c = Math.cos(a),
        s = Math.sin(a)
      const j = i * 8
      for (let k = 0; k < 8; k++) {
        const d = k > 0 && k < 5 ? r + width : r
        positions.setXYZ(j + k, c * d, s * d, k < 3 || k === 7 ? z : z - depth)
        geometry.attributes.uv.setXY(j + k, c * d, s * d)
        const radial = k < 2 || k === 4 || k === 5 ? 0 : k < 4 ? 1 : -1
        normals.setXYZ(j + k, radial * c, radial * s, k < 2 ? 1 : k === 4 || k === 5 ? -1 : 0)
      }
    }
    positions.needsUpdate = normals.needsUpdate = geometry.attributes.uv.needsUpdate = true
  }
}

export function movement(scene) {
  const root = group(scene),
    parts = {},
    layers = []
  function part(id, xy, zLevel) {
    const g = group(root, ...xy)
    g.userData.part = id
    layers.push([g, zLevel])
    return g
  }
  const height = {
    center: -1.85,
    third: -1.27,
    fourth: -0.64,
    escape: 0,
    drum: 0,
    balance: 0.68,
    ratchet: 0.94,
    winding: 0.94,
    crown: 0.94,
    cannon: 1.43,
    minute: 1.43,
    setter: 1.43,
    hour: 1.92,
  }
  for (const [id, xy] of Object.entries(axis)) parts[id] = part(id, xy, height[id])
  const plate = part('plate', [0, 0], -3)
  ring(plate, 15.4, 0, -2.15, 0.75, base)
  for (const [id, r] of [
    ['third', 5.98],
    ['escape', 2.55],
    ['balance', 3.98],
    ['fourth', 4.94],
    ['drum', 6.12],
    ['winding', 4.6],
  ]) {
    const [x, y] = axis[id]
    ring(plate, r, r - 0.19, -1.74, 0.05, gun, x, y)
    ring(plate, r - 0.24, r - 0.29, -1.73, 0.05, steel, x, y)
    ring(plate, 0.89, 0, -1.72, 0.09, gun, x, y)
    bearing(plate, x, y, -1.68, 0.49)
  }
  ring(plate, 14.65, 13.9, -1.63, 0.28, gun)
  each(
    12,
    (a, c, s, i) => {
      ring(plate, 0.73, 0, -1.766, 0.04, shadow, c * 13.1, s * 13.1)
      if (i % 3 === 1) screw(plate, c * 13.1, s * 13.1, -1.72, 0.49)
      else bearing(plate, c * 13.1, s * 13.1, -1.73, 0.39)
    },
    Math.PI / 12,
  )
  const body = part('case', [0, 0], -2.45)
  ring(body, 16.12, 14.68, -0.21, 4.55, steel, 0, 0, 0.55)
  ring(body, 16.21, 16.04, 0.89, 0.47, polished)
  ring(body, 16.18, 16.04, 0.57, 0.11, gun)
  ring(body, 16.18, 16, -0.94, 0.4, polished)
  ring(body, 16, 14.55, 1.92, 0.54, polished, 0, 0, 0.18)
  ring(body, 15.66, 14.13, 2.19, 0.19, ink)
  ring(body, 15.98, 15.7, 2.19, 0.17, steel)
  ring(body, 14.52, 14.45, 2.295, 0.02, brass)
  ring(body, 15.5, 15.45, 2.295, 0.02, steel)
  ring(body, 15.76, 15.6, 2.26, 0.16, polished)
  ring(body, 14.26, 14.02, 2.23, 0.19, gold)
  each(60, (a, c, s, i) => {
    const big = i % 5 === 0
    bar(
      body,
      c * 14.92,
      s * 14.92,
      2.32,
      big ? 1.03 : 0.52,
      big ? 0.27 : 0.075,
      big ? 0.16 : 0.06,
      big ? gold : enamel,
      a,
    )
  })

  for (const [driver, pinion] of going) {
    gear(parts[driver.id], driver, brass, 5)
    gear(parts[pinion.id], pinion, steel)
  }
  const { drum, ratchet, balance, escape, fourth, crown } = parts
  ring(drum, 5.33, 0, -0.47, 0.3, bronze)
  ring(drum, 5.19, 0, -0.28, 0.11, shadow)
  ring(drum, 5.39, 5.13, -0.12, 0.6, brass)
  const spring = spiral(drum, 0.05, 0.8, 5.04, 0.124, 12, steel)
  gear(ratchet, winding[0][0], steel, 6)
  ring(ratchet, 4.42, 4.35, 0.67, 0.055, gun)
  ring(ratchet, 4.66, 4.61, 0.68, 0.04, polished)
  ring(parts.winding, 3.59, 3.52, 0.68, 0.05, polished)
  ring(ratchet, 1.24, 0, 0.77, 0.21, gun)
  screw(ratchet, 0, 0, 0.91, 0.71)
  gear(parts.winding, winding[0][1], steel, 6)
  gear(crown, winding[1][1], steel)
  gear(parts.setter, corrector[1], steel, 5)
  ring(parts.setter, 0.45, 0, 1.11, 0.14, gun)
  screw(parts.setter, 0, 0, 1.19, 0.34)
  const knob = part('crown', [0, 0], 0.94)
  knob.position.z = 0.55
  knob.rotation.y = Math.PI / 2
  ring(knob, 0.37, 0, 13, 8.55, steel)
  ring(knob, 0.74, 0, 10.12, 1.05, gun)
  each(12, (a, c, s) => bar(knob, c * 0.795, s * 0.795, 10.12, 0.24, 0.21, 1.04, polished, a))
  ring(knob, 0.58, 0, 12.25, 1.7, brass)
  each(10, (a, c, s) => bar(knob, c * 0.6, s * 0.6, 12.25, 0.12, 0.12, 1.45, gold, a))
  ring(knob, 0.76, 0, 14.99, 1.12, gun)
  for (const z of [10.8, 11.25, 13.24, 14.37]) ring(knob, 0.67, 0, z, 0.15, steel)
  ring(knob, 1.32, 0, 16.46, 0.65, gold)
  ring(knob, 1.98, 0, 17.68, 1.97, steel, 0, 0, 0.37)
  each(44, (a, c, s) => bar(knob, c * 1.95, s * 1.95, 17.68, 0.24, 0.18, 1.59, polished, a))
  ring(knob, 1.54, 0, 18.61, 0.28, polished)
  ring(knob, 1.17, 0, 18.75, 0.2, blue)
  for (const [a, b] of motion) {
    gear(parts[a.id], a, a.id === 'minute' ? steel : brass)
    gear(parts[b.id], b, brass)
  }
  const [ex, ey] = axis.escape,
    [bx, by] = axis.balance
  const line = Math.atan2(by - ey, bx - ex),
    alpha = lock.halfSpan
  gear(escape, { n: escapeTeeth, z: 0.04, r: lock.radius, angle: line + alpha }, steel, 4, true)
  const armLength = lock.leverArm
  const pivot = [ex + armLength * Math.cos(line), ey + armLength * Math.sin(line)]
  const lever = (parts.lever = part('lever', pivot, 0.25))
  const forkLength = Math.hypot(bx - ex, by - ey) - armLength - 0.79
  for (const sign of [-1, 1]) {
    const end = new T.Vector2(...pallet(sign))
    const { x, y } = end
    cut(
      lever,
      [
        [0, -0.23],
        [end.length() * 0.75, -0.16],
        [end.length(), -0.21],
        [end.length(), 0.21],
        [end.length() * 0.75, 0.16],
        [0, 0.23],
      ],
      0.3,
      0.18,
      polished,
      0.026,
      end.angle(),
    )
    bar(lever, x, y, 0.09, 0.45, 0.27, 0.34, ruby, sign * alpha)
    const f = forkLength
    cut(
      lever,
      [
        [f - 1, 0],
        [f - 0.42, 0.39 * sign],
        [f + 0.39, 0.41 * sign],
        [f + 0.14, 0.19 * sign],
        [f - 0.41, 0.17 * sign],
        [f - 0.56, 0],
      ],
      0.12,
      0.2,
      steel,
      0.028,
    )
    const bank = group(plate, ...pivot)
    bank.rotation.z = line
    ring(bank, 0.115, 0, -0.69, 1.94, polished, 1.8, sign * 0.45)
    batch(bank)
  }
  const length = forkLength - 0.65
  cut(
    lever,
    [
      [0, -0.2],
      [length, -0.14],
      [length, 0.14],
      [0, 0.2],
    ],
    0.12,
    0.21,
    steel,
    0.035,
  )
  bar(lever, length / 2, 0, 0.23, length, 0.055, 0.025, blue)
  ring(lever, 0.17, 0, -0.65, 2.1, gun)
  bearing(lever, 0, 0, 0.39, 0.33)
  ring(balance, 1, 0, 0.35, 0.18, gun)
  ring(balance, 0.15, 0, 0.15, 0.3, ruby, -0.79, 0)
  ring(balance, 3.86, 3.39, 0.65, 0.52, gold)
  ring(balance, 3.61, 3.48, 0.92, 0.04, bronze)
  each(4, (a) =>
    cut(
      balance,
      [
        [0, -0.34],
        [2.65, -0.16],
        [3.5, -0.41],
        [3.5, 0.41],
        [2.65, 0.16],
        [0, 0.34],
      ],
      0.64,
      0.29,
      brass,
      0.05,
      a,
    ),
  )
  each(16, (a, c, s, i) => {
    ring(balance, 0.172, 0, 0.92, 0.11, i % 4 ? bronze : polished, c * 3.66, s * 3.66)
    bar(balance, c * 3.66, s * 3.66, 0.98, 0.23, 0.049, 0.02, shadow, a)
  })
  ring(balance, 0.62, 0, 0.84, 0.78, brass)
  const hair = spiral(balance, 1.15, 0.56, 2.84, 0.09, 10, blue)
  const bridge = part('bridge', [0, 0], 2.4)
  const supports = {
    balance: [1.52, 3.25],
    third: [0.14, -0.43],
    fourth: [0.25, -1.77],
    escape: [0.58, -2.26],
    winding: [1.02, 0.69],
    crown: [1.05, 0.25],
    minute: [1.61, 0],
  }
  for (const [id, [z, direction]] of Object.entries(supports)) {
    const [x, y] = axis[id]
    const seat = id === 'minute' ? 0.7 : -1.8
    ring(parts[id], 0.25, 0, (z + seat) / 2, z - seat, steel)
    if (id !== 'minute') {
      const c = Math.cos(direction),
        s = Math.sin(direction)
      const l = Math.sqrt(13.12 ** 2 - (x * s - y * c) ** 2) - (x * c + y * s)
      const w = id === 'balance' ? 1.25 : 0.81
      const b = group(bridge, x, y, z)
      b.rotation.z = direction
      ring(b, w, 0, 0, 0.38, steel)
      cut(
        b,
        [
          [0, -w + 0.05],
          [l * 0.46, -w * 0.59],
          [l, -w * 1.21],
          [l, w * 1.21],
          [l * 0.46, w * 0.59],
          [0, w - 0.05],
        ],
        0,
        0.38,
        steel,
        0.055,
      )
      ring(b, w * 1.25, 0, 0, 0.38, steel, l, 0)
      ring(b, 0.58, 0, -(z + 1.8) / 2, z + 1.8, gun, l, 0)
      if (l > 3.8) {
        cut(
          b,
          [
            [1, -0.29],
            [l - 1, -0.36],
            [l - 1, 0.36],
            [1, 0.29],
          ],
          0.19,
          0.06,
          gun,
          0.015,
        )
        cut(
          b,
          [
            [1.08, -0.19],
            [l - 1.1, -0.27],
            [l - 1.1, 0.27],
            [1.08, 0.19],
          ],
          0.226,
          0.04,
          steel,
          0.012,
        )
      }
      ring(b, w * 1.03, w * 0.96, 0.183, 0.06, polished, l, 0)
      screw(b, l, 0, 0.195, 0.48)
      batch(b)
    }
    if (id !== 'fourth') bearing(bridge, x, y, z + 0.2, id === 'balance' ? 0.78 : 0.52)
  }
  // Pawl at the rim of the ratchet, and the fixed outer stud of the hairspring.
  const pawl = group(bridge, -10.32, 5.6, 0.54)
  cut(
    pawl,
    [
      [-0.35, 0.48],
      [0.84, 0.64],
      [1.52, 0.31],
      [1.24, -0.19],
      [0.93, 0.06],
      [0.51, -0.27],
      [-0.33, -0.47],
    ],
    0,
    0.26,
    steel,
    0.046,
  )
  bar(pawl, -0.38, -1.06, 0.05, 0.15, 2.8, 0.18, gold, -0.21)
  screw(pawl, 0, 0, 0.15, 0.36)
  batch(pawl)
  ring(bridge, 0.23, 0, 1.2, 0.46, polished, bx + 2.89 * Math.cos(line), by + 2.89 * Math.sin(line))
  ring(parts.center, 0.46, 0, 0.4, 3.66, steel)
  ring(parts.hour, 0.62, 0.45, 1.78, 0.89, brass)
  ring(fourth, 0.28, 0, 0.68, 2.97, steel)
  const face = part('case', [0, 0], 1.6)
  ring(face, 14.19, 0.8, 2.05, 0.14, enamel)
  each(60, (a, c, s, i) =>
    bar(face, 13.04 * c, 13.04 * s, 2.15, i % 5 ? 0.39 : 1.67, i % 5 ? 0.07 : 0.29, 0.05, ink, a),
  )
  const seconds = part('seconds', axis.fourth, 2.86)
  ring(seconds, 2.99, 2.43, 2.16, 0.17, ink)
  ring(seconds, 3.07, 2.96, 2.18, 0.15, gold)
  each(60, (a, c, s, i) => bar(seconds, 2.7 * c, 2.7 * s, 2.27, i % 5 ? 0.16 : 0.39, 0.05, 0.02, enamel, a))
  parts.seconds = part('seconds', axis.fourth, 3)
  bar(parts.seconds, 0, 0.92, 2.39, 0.107, 3.65, 0.09, gold)
  ring(parts.seconds, 0.3, 0, 2.44, 0.17, polished)
  const hands = part('hour', [0, 0], 3.25)
  const needles = {}
  for (const [id, len, w, z] of [
    ['hour', 9, 0.61, 2.73],
    ['cannon', 13.9, 0.42, 3.02],
  ]) {
    const g = (needles[id] = group(hands))
    g.userData.part = id
    cut(
      g,
      [
        [-w * 0.47, -1.63],
        [-w, 2.36],
        [0, len],
        [w, 2.36],
        [w * 0.47, -1.63],
      ],
      z,
      0.18,
      blue,
      0.052,
    )
    cut(
      g,
      [
        [-w * 0.54, 2.37],
        [0, len * 0.84],
        [w * 0.54, 2.37],
      ],
      z + 0.11,
      0.05,
      enamel,
      0.012,
    )
    ring(g, 0.76, 0, z, 0.22, blue)
    batch(g)
  }
  ring(hands, 0.57, 0, 3.19, 0.18, gold)
  ring(hands, 0.31, 0, 3.29, 0.16, polished)
  for (const [g] of layers) batch(g)
  dialPrint(face)
  root.traverse((g) => {
    if (g.isMesh && !g.material.transparent) g.castShadow = g.receiveShadow = true
  })
  return {
    root,
    face,
    bridge,
    hands,
    layers,
    update({ angles: a }, spread, setting, crownOffset) {
      for (const [id, g] of Object.entries(parts)) g.rotation.z = a[id]
      balance.rotation.z += line
      lever.rotation.z += line
      knob.rotation.z = a.crown + crownOffset
      knob.position.x = setting ? 0.71 : 0
      needles.hour.rotation.z = a.hour
      needles.cannon.rotation.z = a.cannon
      spring(a.ratchet - a.drum, 0)
      hair(0, -a.balance)
      for (const [g, level] of layers) g.position.z = level * spread + (g === knob ? 0.55 : 0)
    },
  }
}
