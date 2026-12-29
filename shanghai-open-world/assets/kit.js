// Reusable coloured geometry. All factories work without a browser, lights or a game loop.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry,
  Euler, Matrix3, Matrix4, Mesh, MeshLambertMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three'

const cache = new Map()
const unit = (key, create) => {
  if (!cache.has(key)) cache.set(key, create())
  return cache.get(key)
}
const cube = new BoxGeometry()
const rock = new DodecahedronGeometry(1)
const tint = new Color(), axis = new Vector3(0, 1, 0)
const vec = new Vector3(), pos = new Vector3(), scale = new Vector3()
const q = new Quaternion(), euler = new Euler(), transform = new Matrix4(), normals = new Matrix3()
const matte = new MeshLambertMaterial({ vertexColors: true, name: 'Paint' })
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Assemble parts directly into indexed buffers to keep large scenery batches cheap.
export class Model {
  positions = []
  normals = []
  colors = []
  indices = []
  sections = []
  // Start a new physical finish without splitting an instanced asset into
  // different transforms. Each contiguous range becomes one glTF primitive.
  surface(material) {
    this.sections.push({ start: this.indices.length, material })
    return this
  }
  append(geom, x, y, z, w, h, d, color, rotation) {
    const { position, normal, color: source } = geom.attributes
    const base = this.positions.length / 3
    transform.compose(pos.set(x, y, z), rotation, scale.set(w, h, d))
    normals.getNormalMatrix(transform)
    if (!source) tint.set(color)
    for (let i = 0; i < position.count; i++) {
      vec.fromBufferAttribute(position, i).applyMatrix4(transform)
      this.positions.push(vec.x, vec.y, vec.z)
      vec.fromBufferAttribute(normal, i).applyNormalMatrix(normals)
      this.normals.push(vec.x, vec.y, vec.z)
      if (source) tint.fromBufferAttribute(source, i)
      this.colors.push(tint.r, tint.g, tint.b)
      if (!geom.index) this.indices.push(base + i)
    }
    if (geom.index) for (const i of geom.index.array) this.indices.push(base + i)
    return this
  }
  box(x, y, z, w, h, d, color, yaw = 0, pitch = 0, roll = 0) {
    return this.append(cube, x, y, z, w, h, d, color, q.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ')))
  }
  cyl(x, y, z, r0, r1, h, color, n = 12, yaw = 0) {
    const k = r1 / r0
    const shape = unit('c' + n + '/' + k, () => new CylinderGeometry(k, 1, 1, n))
    return this.append(shape, x, y, z, r0, h, r0, color, q.setFromAxisAngle(axis, yaw))
  }
  oval(x, y, z, w, h, d, color, n = 0, yaw = 0) {
    const shape = n ? unit('s' + n, () => new SphereGeometry(1, n, Math.max(5, Math.ceil(n / 2)))) : rock
    return this.append(shape, x, y, z, w, h, d, color, q.setFromAxisAngle(axis, yaw))
  }
  rod(a, b, r, color, n = 6, endRadius = r) {
    const k = endRadius / r
    const shape = unit('c' + n + '/' + k, () => new CylinderGeometry(k, 1, 1, n))
    const [x, y, z] = a
    vec.set(b[0] - x, b[1] - y, b[2] - z)
    const len = vec.length()
    return this.append(shape, x + vec.x / 2, y + vec.y / 2, z + vec.z / 2, r, len, r, color, q.setFromUnitVectors(axis, vec.normalize()))
  }
  face(points, color) {
    const base = this.positions.length / 3
    tint.set(color)
    vec.fromArray(points[1]).sub(pos.fromArray(points[0]))
    vec.cross(scale.fromArray(points[2]).sub(pos)).normalize()
    for (let i = 0; i < points.length; i++) {
      this.positions.push(...points[i])
      this.normals.push(vec.x, vec.y, vec.z)
      this.colors.push(tint.r, tint.g, tint.b)
      if (i >= 2) this.indices.push(base, base + i - 1, base + i)
    }
    return this
  }
  // A series of rectangular cross sections, ordered from the bottom up.
  loft(levels, paint) {
    const rims = levels.map(([y, w, d, x = 0, z = 0]) => [
      [x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2],
      [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2],
    ])
    const color = i => Array.isArray(paint) ? paint[i] : paint
    this.face(rims[0].slice().reverse(), color(0))
    for (let i = 1; i < rims.length; i++) {
      const a = rims[i - 1], b = rims[i]
      for (let j = 0; j < 4; j++) this.face([a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]], color(i - 1))
    }
    return this.face(rims.at(-1), color(rims.length - 2))
  }
  place(mesh, x, y, z, yaw = 0, size = 1) {
    return this.append(mesh.geometry, x, y, z, size, size, size, null, q.setFromAxisAngle(axis, yaw))
  }
  mesh(name, material = matte) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3))
    g.setIndex(this.indices)
    if (this.sections.length) {
      material = []
      for (const [i, section] of this.sections.entries()) {
        if (!material.includes(section.material)) material.push(section.material)
        const end = this.sections[i + 1]?.start ?? this.indices.length
        g.addGroup(section.start, end - section.start, material.indexOf(section.material))
      }
    }
    const m = new Mesh(g, material)
    m.name = name
    return m
  }
}
