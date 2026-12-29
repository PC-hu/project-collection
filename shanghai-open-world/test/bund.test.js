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

test('both globe centres match the reference and the arcade fits between the roads', async () => {
  const { Scene } = await import('three')
  const { halls } = await import('../assets/conference.js')
  const { conventionCentre } = await import('../src/bund/shore.js')
  const { riversideHalls } = await import('../src/city.js')
  const camera = bundCamera(), centre = conventionCentre()
  for (const [i, { x, y }] of halls.entries()) {
    const p = centre.localToWorld(new Vector3(x, y, 0)).project(camera)
    assert.ok(Math.abs((1 + p.x) * 960 - [339, 516][i]) < 0.1)
    assert.ok(Math.abs((1 - p.y) * 640 - [929, 921][i]) < 0.1)
  }
  const solids = new Solids(), scene = new Scene()
  riversideHalls(scene, solids, [])
  const box = new Box3().setFromObject(scene)
  assert.ok(box.min.x > 210 && box.min.z > -118 && box.max.z < -10)
  assert.ok(solids.blocked(222, 2, -45, 0.43, 1.84))
  for (const z of [-64, -26]) {
    assert.ok(solids.blocked(222, 12, z, 0.43, 1.84))
    assert.ok(!solids.blocked(222, 23, z, 0.43, 1.84))
  }
  for (let z = -90; z < 0; z++) assert.ok(!solids.blocked(199, 0, z, 1.6, 1.7))
  for (let x = 201; x <= 241; x++) assert.ok(!solids.blocked(x, 0, -9, 1.6, 1.7))
})

test('street vegetation sheds at least three quarters of its triangles at distance', async () => {
  const { planeTree, planter } = await import('../assets/planting.js')
  for (const [near, far] of [[planeTree(3), planeTree(3, false)], [planter(), planter(false)]]) {
    assert.ok(far.geometry.index.count * 4 < near.geometry.index.count)
    const a = new Box3().setFromObject(near)
    const b = new Box3().setFromObject(far)
    assert.ok(Math.abs(a.max.y - b.max.y) < 0.16)
    assert.ok(b.max.x >= a.max.x * 0.78 && b.max.z >= a.max.z * 0.78)
  }
})

test('the entire last hoop is clear of the physical fins and lintel', async () => {
  const { Raycaster } = await import('three')
  const { course } = await import('../src/flight.js')
  const gate = course.at(-1), model = world()
  const ray = new Raycaster()
  const hits = (y, z) => {
    ray.set(new Vector3(-31, y, z), new Vector3(1, 0, 0))
    return ray.intersectObject(model).length
  }
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18
    assert.equal(hits(gate.y + Math.cos(a) * gate.r, Math.sin(a) * gate.r), 0)
  }
  assert.ok(hits(252, 0) && hits(231, 23) && hits(212, 0))
})

test('the golden facade fits its block, retains the plaza path and has distinct metal and stone', async () => {
  const { landmarks } = await import('../src/layout.js')
  const { aurora } = await import('../assets/aurora.js')
  const model = aurora(), entry = landmarks.find(l => l.id === 'aurora')
  model.rotation.y = -Math.PI / 2
  const size = new Box3().setFromObject(model).getSize(new Vector3())
  assert.ok(Math.abs(size.x - entry.w) < 0.01)
  assert.ok(Math.abs(size.z - entry.d) < 0.01)
  assert.ok(Math.abs(size.y - entry.h) < 0.01)
  assert.ok(model.material[1].metalness > model.material[0].metalness)
  const solids = new Solids()
  landmarkCollision(solids, entry)
  assert.ok(solids.blocked(entry.x, 95, entry.z, 0.6, 0.8))
  assert.ok(!solids.blocked(260, 0, entry.z, 1.25, 2))
  assert.ok(!solids.blocked(entry.x, 0, 192, 1.25, 2))
})

test('Bund buildings keep masonry, clock dials and roof decorations within the street frontage', async () => {
  const { bund, dome, peaceHotel } = await import('../assets/bund.js')
  const customs = bund()
  assert.equal(customs.material.length, 4)
  assert.ok(customs.material[0].roughness > customs.material[1].roughness)
  for (const [building, height] of [[customs, 69], [dome(), 48], [peaceHotel(), 70], [bund('classic'), 28.44]]) {
    const { min, max } = new Box3().setFromObject(building)
    assert.ok(min.x >= -25 && max.x <= 25 && Math.max(-min.z, max.z) <= 23.55)
    assert.ok(Math.abs(max.y - height) < 0.06 && min.y > -0.01)
    const { groups, index, attributes } = building.geometry
    if (groups.length) assert.equal(groups.reduce((n, g) => n + g.count, 0), index.count)
    assert.ok(attributes.normal.array.every(Number.isFinite))
  }
})
