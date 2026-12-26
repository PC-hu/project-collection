import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { buildHull } from './hull.mjs'
import { buildRings } from './rings.mjs'

const assets = new URL('../dist/assets/', import.meta.url)
const [glb, compressed, metadata] = await Promise.all([
  readFile(new URL('orbital-r07.glb', assets)),
  readFile(new URL('orbital-r07.glb.gz', assets)),
  readFile(new URL('model.json', assets), 'utf8').then(JSON.parse),
])

assert.ok(gunzipSync(compressed).equals(glb), 'Viewer payload differs from downloadable GLB')
assert.equal(metadata.bytes, glb.length, 'File size in model.json')
const doc = await new NodeIO().readBinary(glb)
const scenes = doc.getRoot().listScenes()
assert.equal(scenes.length, 1, 'Expected a single assembled spacecraft scene')

// Count construction elements before batching. They are combined by finish in the GLB.
let parts = 0
const counter = {
  add() { parts++ },
  box() { parts++ },
  beam(_finish, start, end) {
    if (Math.hypot(start[0]-end[0], start[1]-end[1], start[2]-end[2]) > 1e-7) parts++
  },
}
buildRings(counter)
buildHull(counter)
assert.equal(metadata.parts, parts, 'Construction element count in model.json')

const sections = []
scenes[0].traverse(node => {
  if (node.getMesh()) sections.push(node)
})
assert.equal(metadata.sections, sections.length, 'Scene section count in model.json')
assert.ok(sections.length >= 6 && sections.length <= 16, 'Expected distinct ring and hull sections')
const names = sections.map(node => node.getName())
assert.ok(names.every(Boolean) && new Set(names).size === names.length, 'Sections need distinct names')

const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
const coordinates = []
const emissive = new Set()
let triangles = 0
let colorMin = 1
let colorMax = 0
const p = [], n = [], c = [], uv = []

function checkAttribute(primitive, key, count, types) {
  const accessor = primitive.getAttribute(key)
  assert.ok(accessor && types.includes(accessor.getType()), 'Missing or invalid ' + key)
  assert.equal(accessor.getCount(), count, key + ' length mismatch')
  return accessor
}

for (const node of sections) {
  const matrix = node.getWorldMatrix()
  const primitives = node.getMesh().listPrimitives()
  assert.ok(primitives.length, 'Empty section ' + node.getName())
  for (const primitive of primitives) {
    assert.equal(primitive.getMode(), 4, 'Expected triangle primitives')
    const pos = primitive.getAttribute('POSITION')
    assert.equal(pos?.getType(), 'VEC3', 'Invalid position accessor')
    const count = pos.getCount()
    assert.ok(count >= 3, 'Empty primitive')
    const normal = checkAttribute(primitive, 'NORMAL', count, ['VEC3'])
    const color = checkAttribute(primitive, 'COLOR_0', count, ['VEC3', 'VEC4'])
    if (color.getComponentType() !== 5126) assert.ok(color.getNormalized(), 'Integer colors must be normalized')
    const indices = primitive.getIndices()
    assert.ok(indices && indices.getType() === 'SCALAR', 'Missing triangle indices')
    assert.equal(indices.getCount() % 3, 0, 'Incomplete triangle')
    for (const index of indices.getArray()) {
      if (!Number.isInteger(index) || index < 0 || index >= count) assert.fail('Vertex index out of bounds')
    }
    triangles += indices.getCount() / 3

    const material = primitive.getMaterial()
    assert.ok(material, 'Missing material')
    const emits = material.getEmissiveFactor().some(channel => channel > 0)
    if (emits) emissive.add(material)
    const texture = material.getBaseColorTexture()
    const texcoord = texture ? checkAttribute(primitive, 'TEXCOORD_0', count, ['VEC2']) : null
    if (texture) assert.ok(texture.getImage()?.length, 'Missing embedded texture')

    for (let i = 0; i < count; i++) {
      pos.getElement(i, p)
      normal.getElement(i, n)
      color.getElement(i, c)
      const length = Math.hypot(n[0], n[1], n[2])
      if (!(Math.abs(length - 1) < 0.02)) assert.fail('Invalid normal in ' + node.getName())
      for (let channel = 0; channel < color.getElementSize(); channel++) {
        if (!(c[channel] >= 0 && c[channel] <= 1)) assert.fail('Invalid vertex color')
      }
      if (color.getElementSize() === 4 && c[3] === 0) assert.fail('Unexpected fully transparent vertex')
      if (!emits) {
        colorMin = Math.min(colorMin, c[0], c[1], c[2])
        colorMax = Math.max(colorMax, c[0], c[1], c[2])
      }
      if (texcoord) {
        texcoord.getElement(i, uv)
        if (!Number.isFinite(uv[0]) || !Number.isFinite(uv[1])) assert.fail('Invalid UV coordinate')
      }
      const world = [0, 1, 2].map(j => matrix[j]*p[0] + matrix[4+j]*p[1] + matrix[8+j]*p[2] + matrix[12+j])
      for (let j = 0; j < 3; j++) {
        if (!Number.isFinite(world[j])) assert.fail('Invalid vertex in ' + node.getName())
        bounds.min[j] = Math.min(bounds.min[j], world[j])
        bounds.max[j] = Math.max(bounds.max[j], world[j])
      }
      coordinates.push(...world)
    }
  }
}

assert.equal(triangles, metadata.triangles, 'Triangle count in model.json')
assert.ok(triangles > 30000, 'High-detail geometry is missing')
assert.ok(emissive.size >= 1, 'No emissive strips')
assert.ok(colorMax - colorMin > 0.08, 'Baked shading has no usable variation')
const [length, height, width] = bounds.max.map((value, axis) => value - bounds.min[axis])
assert.ok(length > Math.max(height, width) * 1.6 && length < Math.min(height, width) * 5, 'Hull proportions')
assert.ok(Math.min(height, width) / Math.max(height, width) > 0.85, 'Ring cross-section is distorted')

// Look for two substantial circumferential peaks far apart along the spine.
// Each radius is a lower quartile across 16 angular sectors, so a single long
// aerial cannot be mistaken for a complete ring. Distances scale with the hull.
const bins = Array.from({ length: 64 }, () => new Float64Array(16))
for (let i = 0; i < coordinates.length; i += 3) {
  const x = coordinates[i], y = coordinates[i + 1], z = coordinates[i + 2]
  const bin = Math.min(63, Math.floor(64 * (x - bounds.min[0]) / length))
  const sector = Math.min(15, Math.floor(16 * (Math.atan2(z, y) + Math.PI) / (2 * Math.PI)))
  bins[bin][sector] = Math.max(bins[bin][sector], Math.hypot(y, z))
}
const radii = bins.map(bin => bin.sort()[4])
const primary = radii.indexOf(Math.max(...radii))
const secondary = radii.findIndex((r, index) => Math.abs(index - primary) >= bins.length / 4 && r > radii[primary] * 0.5)
assert.ok(radii[primary] > Math.max(height, width) * 0.40 && secondary >= 0, 'Separated ring structures missing')
const between = radii.slice(Math.min(primary, secondary) + 1, Math.max(primary, secondary))
assert.ok(Math.min(...between) < radii[secondary] * 0.72, 'Rings should be separated by a narrow spine')

console.log(`Verified ${sections.length} sections, ${triangles.toLocaleString('en-US')} triangles, ${parts.toLocaleString('en-US')} construction elements and matching viewer/download files.`)
