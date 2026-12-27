import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { framing, views } from './src/camera.js'

async function model(filename) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const data = await readFile(new URL('./public/' + filename, import.meta.url))
  const { scene } = await loader.parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  )
  scene.scale.setScalar(10)
  scene.updateMatrixWorld(true)
  const parts = new Map()
  let triangles = 0
  scene.traverse((node) => {
    if (!node.isMesh) return
    const { name } = node.material
    const geometry = node.geometry
    const { position, normal, color, uv } = geometry.attributes
    for (const attribute of [normal, color, uv]) {
      assert.equal(attribute.count, position.count, name)
    }
    for (const i of geometry.index.array) {
      if (i >= position.count) assert.fail(name + ' has an invalid triangle')
    }
    triangles += geometry.index.count / 3
    parts.set(name, node)
  })
  return { scene, parts, triangles }
}

const high = await model('angel.glb')
const low = await model('motion.glb')

test('both levels retain the portrait, accessories, wing structure and plinth', () => {
  const essential = [
    'Skin',
    'Enamel',
    'Iris',
    'Brow',
    'Lash',
    'Hair',
    'Linen',
    'Gold',
    'Cuffs',
    'Feathers',
    'Shaft',
    'Down',
    'Silver',
    'Relief',
    'Stone',
  ]
  for (const name of essential) {
    assert.ok(high.parts.has(name) && low.parts.has(name), name)
    const bounds = new Box3().setFromObject(high.parts.get(name))
    const proxy = new Box3().setFromObject(low.parts.get(name))
    assert.ok(bounds.min.distanceTo(proxy.min) < 0.14 && bounds.max.distanceTo(proxy.max) < 0.14, name)
  }
  assert.ok(high.triangles > 1_000_000)
  assert.ok(low.triangles < high.triangles / 4)
  assert.ok(high.parts.get('Silver').material.metalness > 0.85)
})

test('whole view fits the actual geometry on phone, tablet, landscape and desktop', () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1440, 900],
  ]) {
    const { offset, center, shift } = framing('whole', width, height)
    const camera = new PerspectiveCamera(26, width / height, 0.045, 160)
    camera.position.setFromSpherical(offset).add(center)
    camera.lookAt(center)
    camera.setViewOffset(width, height, 0, shift, width, height)
    camera.updateMatrixWorld()
    const box = new Box3()
    const point = new Vector3()
    for (const part of high.parts.values()) {
      const position = part.geometry.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld).project(camera)
        box.expandByPoint(point)
      }
    }
    assert.ok(
      box.min.x >= -1 && box.max.x <= 1 && box.min.y >= -1 && box.max.y <= 1,
      JSON.stringify({ width, height, box }),
    )
  }
})

test('detail presets aim inside their corresponding surfaces', () => {
  for (const [view, name] of Object.entries({
    face: 'Hair',
    mask: 'Silver',
    wings: 'Feathers',
    plinth: 'Stone',
  })) {
    const bounds = new Box3().setFromObject(high.parts.get(name))
    const target = new Vector3(...views[view][0])
    assert.ok(bounds.containsPoint(target), view)
  }
})
