import * as T from 'three'
export const { sin, cos, abs, max, min, sqrt, exp, PI, atan2, hypot } = Math,
  tau = PI * 2
export const clamp = (x, a, b) => max(a, min(x, b))
export const V = (...p) => new T.Vector3(...p)
export function group(parent, x = 0, y = 0, z = 0) {
  const o = new T.Group()
  o.position.set(x, y, z)
  if (parent) parent.add(o)
  return o
}
const mats = new Map(),
  shapes = new Map()
export function mat(c) {
  if (c.isMaterial) return c
  if (!mats.has(c)) mats.set(c, new T.MeshLambertMaterial({ color: c, side: T.DoubleSide }))
  return mats.get(c)
}
export const glow = (c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })
export function mesh(p, geo, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  let m = new T.Mesh(geo, mat(c))
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  p.add(m)
  return m
}
function shape(id, create) {
  if (!shapes.has(id)) shapes.set(id, create())
  return shapes.get(id)
}
export const box = (p, c, x, y, z, w, h, d) =>
  mesh(
    p,
    shape('box', () => new T.BoxGeometry()),
    c,
    x,
    y,
    z,
    w,
    h,
    d,
  )
export const ball = (p, c, x, y, z, w, h = w, d = w, n = 0) =>
  mesh(
    p,
    shape('b' + n, () => new T.IcosahedronGeometry(1, n)),
    c,
    x,
    y,
    z,
    w,
    h,
    d,
  )
export const gem = (p, c, x, y, z, w, h = w, d = w) =>
  mesh(
    p,
    shape('gem', () => new T.OctahedronGeometry(1)),
    c,
    x,
    y,
    z,
    w,
    h,
    d,
  )
export function cyl(p, c, x, y, z, r, t, h, n = 10) {
  let k = Math.round((t / (r || 1)) * 100) / 100
  return mesh(
    p,
    shape('cy' + k + '_' + n, () => new T.CylinderGeometry(k, 1, 1, n)),
    c,
    x,
    y,
    z,
    r,
    h,
    r,
  )
}
export function rod(p, c, a, b, w, t = w, n = 7) {
  let av = V(...a),
    bv = V(...b),
    mid = av.clone().lerp(bv, 0.5)
  let m = cyl(p, c, mid.x, mid.y, mid.z, w, t, av.distanceTo(bv), n)
  m.quaternion.setFromUnitVectors(V(0, 1, 0), bv.sub(av).normalize())
  return m
}
export function ring(p, c, x, y, z, r, thick = 0.04, n = 40) {
  return mesh(
    p,
    shape('ri' + thick / r + '_' + n, () => new T.TorusGeometry(1, thick / r, 5, n)),
    c,
    x,
    y,
    z,
    r,
    r,
    r,
  )
}
export function grid(p, c, n, m, fn) {
  let v = [],
    idx = [],
    uv = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      let a = i / n,
        b = j / m,
        k = v.length / 3
      v.push(...fn(a, b))
      uv.push(a, b)
      if (i * j) idx.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
    }
  let g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return mesh(p, g, c)
}
const mergedMaterial = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
export function merge(p) {
  let parts = [],
    count = 0,
    indices = 0
  p.updateWorldMatrix(true, true)
  const inv = p.matrixWorld.clone().invert()
  p.traverse((o) => {
    if (
      !o.isMesh ||
      !o.material.isMeshLambertMaterial ||
      o.material.map ||
      o.material.transparent
    )
      return
    parts.push(o)
    count += o.geometry.attributes.position.count
    indices += o.geometry.index?.count || o.geometry.attributes.position.count
  })
  if (!parts.length) return
  let pos = new Float32Array(count * 3),
    col = new Float32Array(count * 3),
    norm = new Float32Array(count * 3),
    ix = count >= 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
    v = V(),
    a = 0,
    b = 0
  for (let o of parts) {
    const mm = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld),
      mn = new T.Matrix3().getNormalMatrix(mm)
    const { position, normal, color } = o.geometry.attributes,
      idx = o.geometry.index,
      c = o.material.color
    const len = idx ? idx.count : position.count
    for (let j = 0; j < len; j++) ix[b++] = a + (idx ? idx.array[j] : j)
    for (let j = 0; j < position.count; j++) {
      v.fromBufferAttribute(position, j)
        .applyMatrix4(mm)
        .toArray(pos, a * 3)
      v.fromBufferAttribute(normal, j)
        .applyMatrix3(mn)
        .normalize()
        .toArray(norm, a * 3)
      if (color) v.fromBufferAttribute(color, j).toArray(col, a * 3)
      else c.toArray(col, a * 3)
      a++
    }
    o.removeFromParent()
  }
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.BufferAttribute(norm, 3))
  geo.setAttribute('color', new T.BufferAttribute(col, 3))
  geo.setIndex(new T.BufferAttribute(ix, 1))
  return mesh(p, geo, mergedMaterial)
}
export function texture(w, h, fn) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  fn(cv.getContext('2d'), w, h)
  const t = new T.CanvasTexture(cv)
  t.colorSpace = T.SRGBColorSpace
  return t
}
const shadowMat = new T.MeshBasicMaterial({
  map: texture(64, 64, (g) => {
    let a = g.createRadialGradient(32, 32, 2, 32, 32, 32)
    a.addColorStop(0, '#16334fb3')
    a.addColorStop(0.54, '#19385d66')
    a.addColorStop(1, '#26434d00')
    g.fillStyle = a
    g.fillRect(0, 0, 64, 64)
  }),
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
})
export function shadow(p, s) {
  let m = mesh(
    p,
    shape('plane', () => new T.PlaneGeometry()),
    shadowMat,
    0,
    0.04,
    0,
    s,
    s,
  )
  m.rotation.x = -PI / 2
  return m
}
export const seedRand =
  (s = 0) =>
  () =>
    (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
