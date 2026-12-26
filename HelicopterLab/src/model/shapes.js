import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const tau = Math.PI * 2
export const v = (x, y, z) => new T.Vector3(x, y, z)
export function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.name = name
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
export function paint(color, metalness = 0.2, roughness = 0.36) {
  return new T.MeshStandardMaterial({ color, metalness, roughness })
}
export function palette() {
  return {
    ink: paint(0x18232f, 0.52, 0.34),
    rubber: paint(0x0e151c, 0.06, 0.56),
    graphite: paint(0x394754, 0.74, 0.3),
    silver: paint(0xc3ccd1, 0.8, 0.24),
    steel: paint(0x737e89, 0.82, 0.26),
    brass: paint(0xd49848, 0.68, 0.29),
    orange: paint(0xff6506, 0.22, 0.28),
    yellow: paint(0xffb314, 0.17, 0.31),
    ivory: paint(0xf8f9f5, 0.19, 0.31),
    blade: paint(0x25303b, 0.32, 0.42),
    glass: paint(0x0e2436, 0.58, 0.155),
  }
}
export function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, material)
  obj.position.set(x, y, z)
  obj.castShadow = obj.receiveShadow = true
  parent.add(obj)
  return obj
}
export function box(p, mat, x, y, z, w, h, d, r = 0) {
  return mesh(p, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), mat, x, y, z)
}
export function oval(p, mat, x, y, z, w, h = w, d = w, n = 24) {
  const o = mesh(p, new T.SphereGeometry(1, n, n / 2), mat, x, y, z)
  o.scale.set(w, h, d)
  return o
}
export function cyl(p, mat, x, y, z, r, h, n = 32, top = r) {
  return mesh(p, new T.CylinderGeometry(top, r, h, n), mat, x, y, z)
}
// Cylinders and turned sections have a local vertical axis.
export function ring(p, mat, y, inner, outer, h, bevel = 0.007, n = 64) {
  const b = Math.min(bevel, h * 0.45, (outer - inner) * 0.45),
    t = h / 2
  const path = [
    [inner, -t + b],
    [inner + b, -t],
    [outer - b, -t],
    [outer, -t + b],
    [outer, t - b],
    [outer - b, t],
    [inner + b, t],
    [inner, t - b],
    [inner, -t + b],
  ]
  return mesh(
    p,
    new T.LatheGeometry(
      path.map(([x, y]) => new T.Vector2(x, y)),
      n,
    ),
    mat,
    0,
    y,
  )
}
const up = v(0, 1, 0)
export function span(obj, a, b) {
  const direction = b.clone().sub(a)
  obj.position.lerpVectors(a, b, 0.5)
  obj.scale.y = direction.length()
  obj.quaternion.setFromUnitVectors(up, direction.normalize())
  return obj
}
export function rod(p, mat, a, b, r, n = 16) {
  return span(cyl(p, mat, 0, 0, 0, r, 1, n), a, b)
}
export function tube(p, mat, points, r, closed = false, n = 10) {
  const curve = new T.CatmullRomCurve3(points, closed)
  return mesh(p, new T.TubeGeometry(curve, Math.max(16, points.length * 3), r, n, closed), mat)
}
// Map a regular grid onto a curved surface. Coordinates are arbitrary display units.
export function surface(parent, mat, nu, nv, point, flip = false) {
  const geo = new T.BufferGeometry()
  const pos = [],
    uv = [],
    faces = []
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        t = j / nv
      const q = point(u, t)
      pos.push(q.x, q.y, q.z)
      uv.push(u, 1 - t)
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i,
          b = a + nu + 1
        if (flip) faces.push(a, b, a + 1, a + 1, b, b + 1)
        else faces.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return mesh(parent, geo, mat)
}
// Bake only rigid pieces. Keep moving joints and visibility groups independent.
export function batch(root) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const sets = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    if (!sets.has(o.material)) sets.set(o.material, [])
    const geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
    sets.get(o.material).push(geometry)
  })
  root.clear()
  for (const [mat, list] of sets) mesh(root, mergeGeometries(list), mat)
  return root
}
