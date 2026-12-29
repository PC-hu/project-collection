import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { atDepth, bundCamera, frame } from '../src/bund/lens.js'
import { pearl, tower, world, jinmao } from '../assets/skyline.js'
import { landmarkCollision, Solids } from '../src/layout.js'

test('the 27 mm shifted camera preserves the surveyed roof anchors at 3:2', () => {
  const camera = bundCamera()
  assert.equal(camera.aspect, 1.5)
  for (const [u, v, depth] of [[558, 199, 827], [1466, 338, 1370], [1314, 542, 1530],
    [1274, 562, 1400], [383, 888, 729], [960, 984, 630]]) {
    const { x, y, z } = atDepth(u, v, depth)
    const projected = new Vector3(x, y, z).project(camera)
    assert.ok(Math.abs((projected.x + 1) * frame.width / 2 - u) < 0.001)
    assert.ok(Math.abs((1 - projected.y) * frame.height / 2 - v) < 0.001)
  }
})

test('the new silhouettes still fit the game height bands', () => {
  for (const [factory, top] of [[pearl, 216], [tower, 296], [world, 256], [jinmao, 211]]) {
    const bounds = new Box3().setFromObject(factory())
    assert.ok(Math.abs(bounds.max.y - top) < 1, factory.name + ' at ' + bounds.max.y)
  }
  const solids = new Solids()
  landmarkCollision(solids, { id: 'pearl', x: 0, z: 0 })
  for (const [y, r] of [[43.85, 11.85], [127.55, 10.8], [159.25, 3.82]]) {
    assert.ok(solids.blocked(r, y, 0, 0.65, 0.6))
    assert.ok(!solids.blocked(r + 3, y, 0, 0.65, 0.6))
  }
})

test('lantern stone, metal and diffuser have separate GLB-ready surfaces', async () => {
  const { lamppost, railing } = await import('../assets/street.js')
  const { geometry, material } = lamppost()
  assert.equal(material.length, 3)
  let count = 0
  for (const group of geometry.groups) {
    assert.equal(group.start, count)
    assert.ok(material[group.materialIndex].isMeshStandardMaterial)
    count += group.count
  }
  assert.equal(count, geometry.index.count)
  assert.ok(material[0].roughness > material[1].roughness)
  const rail = new Box3().setFromObject(railing()).getSize(new Vector3())
  assert.equal(rail.x, 4)
  assert.ok(rail.z > 0.31 && rail.y > 1)
})
