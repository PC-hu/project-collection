import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TAU } from './calibre.js'

import { metal } from './finish.js'
let compact = false
export function setCompact(value) {
  compact = value
}

export const brass = metal(0xdb8e3e),
  gold = metal(0xf8c474, 0.22),
  bronze = metal(0xac6c36)
export const steel = metal(0xabb1b6, 0.31),
  polished = metal(0xf2ebe2, 0.16, 0.97)
export const gun = metal(0x556073, 0.37),
  base = metal(0x46505e, 0.46),
  shadow = metal(0x101620, 0.48, 0.4)
export const blue = metal(0x0d315d, 0.21, 0.62),
  ruby = metal(0xc20642, 0.16, 0.38)
export const enamel = metal(0xf9f2de, 0.34, 0.1),
  ink = metal(0x0c2336, 0.36, 0.47)

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, rot = 0) {
  const m = new T.Mesh(geometry, material)
  parent.add(m)
  m.position.set(x, y, z)
  m.rotation.z = rot
  return m
}

// Revolve a chamfered section around the arbor.
export function ring(g, r, hole, z, h, mat, x = 0, y = 0, bevel = 0.055, steps) {
  const b = Math.min(bevel, h * 0.35, (r - hole) * 0.32)
  let section = [
    [hole, -h / 2 + b],
    [hole + b, -h / 2],
    [r - b, -h / 2],
    [r, -h / 2 + b],
    [r, h / 2 - b],
    [r - b, h / 2],
    [hole + b, h / 2],
    [hole, h / 2 - b],
    [hole, -h / 2 + b],
  ]
  if (compact) {
    section = [
      [hole, -h / 2],
      [r, -h / 2],
      [r, h / 2 - b],
      [r - b, h / 2],
      [hole, h / 2],
      [hole, -h / 2],
    ]
    steps = Math.min(132, Math.round(10 + r * 9))
  }
  const geom = new T.LatheGeometry(
    section.map((p) => new T.Vector2(...p)),
    steps || Math.min(192, Math.ceil(26 + 12 * r)),
  )
  geom.rotateX(Math.PI / 2)
  return mesh(g, geom, mat, x, y, z)
}
export function bar(g, x, y, z, w, h, d, m, rot = 0) {
  return mesh(g, new T.BoxGeometry(w, h, d), m, x, y, z, rot)
}
export function cut(g, points, z, h, mat, bevel = 0.03, rot = 0) {
  const shape = new T.Shape(points.map((p) => new T.Vector2(...p)))
  const geom = new T.ExtrudeGeometry(shape, {
    depth: h - 2 * bevel,
    bevelSegments: 1,
    bevelEnabled: !!bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
  })
  return mesh(g, geom, mat, 0, 0, z - h / 2 + bevel, rot)
}
export function each(n, fn, offset = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + offset
    fn(a, Math.cos(a), Math.sin(a), i)
  }
}
export function screw(g, x, y, z, r = 0.43) {
  const a = (x * 32 + y * 19) % Math.PI
  ring(g, r * 1.25, 0, z, 0.08, shadow, x, y)
  ring(g, r * 1.14, r * 0.88, z + 0.03, 0.08, polished, x, y)
  ring(g, r, 0, z + 0.09, 0.14, blue, x, y)
  bar(g, x, y, z + 0.165, r * 1.57, r * 0.22, 0.02, shadow, a)
}
export function bearing(g, x, y, z, r = 0.52) {
  ring(g, r * 1.17, 0, z, 0.14, shadow, x, y)
  ring(g, r, r * 0.53, z + 0.08, 0.18, gold, x, y)
  ring(g, r * 0.76, r * 0.59, z + 0.17, 0.05, bronze, x, y)
  ring(g, r * 0.65, r * 0.19, z + 0.16, 0.16, ruby, x, y, 0.08, 16)
  ring(g, r * 0.22, 0, z + 0.2, 0.11, polished, x, y)
}
export function gear(g, { n, r, z, angle }, mat = brass, arms = 5, escapement = false) {
  const mod = (2 * r) / n,
    pinion = n <= 14
  const root = escapement ? r * 0.72 : r - mod * 1.14
  const rim = pinion ? 0 : root * 0.88
  const points = []
  each(
    n,
    (a) => {
      const profile = escapement
        ? [
            [-0.5, root],
            [-0.37, root],
            [-0.14, r * 0.96],
            [-0.2, r * 0.99],
            [0.03, r],
            [0.065, 0.94 * r],
            [-0.015, 0.92 * r],
            [0.02, root],
          ]
        : [
            [-0.5, root],
            [-0.345, root],
            [-0.3, r - mod * 0.39],
            [-0.23, r],
            [-0.135, r + 0.82 * mod],
            [0.135, r + 0.82 * mod],
            [0.23, r],
            [0.3, r - mod * 0.39],
            [0.345, root],
          ]
      if (compact && !escapement) {
        profile.splice(6, 2)
        profile.splice(1, 2)
      }
      for (const [t, radius] of profile) {
        const p = a + (t * TAU) / n
        points.push(new T.Vector2(radius * Math.cos(p), radius * Math.sin(p)))
      }
    },
    angle,
  )
  const shape = new T.Shape(points)
  if (rim) {
    const hole = new T.Path()
    hole.absarc(0, 0, rim, 0, TAU, true)
    shape.holes.push(hole)
  }
  const depth = pinion ? 0.32 : 0.22,
    b = Math.min(0.024, mod * 0.075)
  const geom = new T.ExtrudeGeometry(shape, {
    curveSegments: compact ? 24 : 50,
    bevelEnabled: !compact,
    depth: depth - 2 * b,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
  })
  mesh(g, geom, mat, 0, 0, z - depth / 2 + b)
  if (!rim) return
  ring(g, rim + 0.07, rim - 0.05, z, 0.26, mat === steel ? polished : gold)
  ring(g, r * 0.23, 0, z, 0.28, mat)
  each(
    arms,
    (a) => {
      const w = r * 0.037
      cut(
        g,
        [
          [0.14 * r, -2 * w],
          [0.31 * r, -w],
          [0.66 * r, -w],
          [rim, -1.9 * w],
          [rim + 0.02, 1.9 * w],
          [0.66 * r, w],
          [0.31 * r, w],
          [0.14 * r, 2 * w],
        ],
        z,
        0.21,
        mat,
        0.025,
        a,
      )
    },
    angle + 0.2,
  )
}

// Static solids in the same coordinate frame can share a single draw per alloy.
export function batch(g) {
  const batches = new Map()
  for (const child of [...g.children]) {
    if (!child.isMesh || child.userData.dynamic) continue
    const geom = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry
    const { position, uv } = geom.attributes
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getY(i))
    child.updateMatrix()
    geom.applyMatrix4(child.matrix)
    if (!batches.has(child.material)) batches.set(child.material, [])
    batches.get(child.material).push(geom)
    g.remove(child)
  }
  for (const [m, gs] of batches) mesh(g, mergeGeometries(gs), m)
}
