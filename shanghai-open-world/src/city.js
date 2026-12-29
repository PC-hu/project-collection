import * as T from 'three'
import * as assets from '../assets/index.js'
import { riverCrown } from '../assets/planting.js'
import { conferenceScale, halls } from '../assets/conference.js'
import { Model, random } from '../assets/kit.js'
import { bank, bridges, columns, landmarkCollision, landmarks, rows, Solids } from './layout.js'
import { shops } from './shops.js'
import { plane, paving, facadeMaterial } from './surfaces.js'

const asphalt = 0x515a65, ivory = 0xfff2d4, yellow = 0xffc655
const across = Math.PI / 2
const randChoice = (set, r) => set[Math.floor(r() * set.length)]

function roads(scene) {
  const base = new Model(), paint = new Model()
  const tiles = paving()
  function stripe(x, z, w, d, color = ivory) {
    paint.face([[x - w / 2, 0.057, z + d / 2], [x + w / 2, 0.057, z + d / 2],
      [x + w / 2, 0.057, z - d / 2], [x - w / 2, 0.057, z - d / 2]], color)
  }
  for (const s of [-1, 1]) {
    plane(scene, s * (bank + 930), -0.055, 0, 1860, 4600, 0xc7bfab)
    plane(scene, s * (bank + 18), 0, 0, 36, 1810, 0xffffff, tiles, 7.2, true)
    base.box(s * (bank + 0.31), -1.56, 0, 0.62, 3.29, 1900, 0x8d8175)
    base.box(s * (bank + 0.18), 0.109, 0, 0.64, 0.222, 1900, 0x98928b)
    for (const x of columns) {

      for (let z = -832; z <= 832; z += 128) {
        base.box(x * s, -0.075, z, 20, 0.182, 128, asphalt)
        stripe(x * s, z, 0.199, 99, yellow)
        for (const side of [-1, 1]) {
          stripe(x * s + side * 9.38, z, 0.141, 100)
          for (let i = -5; i <= 5; i++) stripe(x * s + side * 4.74, z + i * 9, 0.166, 3.86)
        }
      }
    }
    for (const z of rows) {
      base.box(s * 586, -0.096, z, 812, 0.213, 20, asphalt)
      for (let x = 260; x < 890; x += 140) {
        stripe(x * s, z, 111, 0.198, yellow)
        for (const side of [-1, 1]) {
          stripe(x * s, z + side * 9.38, 112, 0.141)
          for (let i = -6; i <= 6; i++) stripe(x * s + i * 8.3, z + side * 4.74, 3.86, 0.167)
        }
      }
      for (const x of columns.slice(0, 3)) {
        for (let j = -6; j <= 6; j++) {
          const offset = j * 1.44
          for (const side of [-1, 1]) {
            stripe(x * s + offset, z + side * 11.88, 0.68, 3.19)
            if (x > 190 || side === 1 || bridges.includes(z)) stripe((x + side * 11.88) * s, z + offset, 3.19, 0.68)
          }
        }
      }
    }
  }
  for (const z of bridges) {
    base.box(0, -0.463, z, 362, 0.967, 22, asphalt)
    stripe(0, z, 350, 0.22, yellow)
    for (const side of [-1, 1]) {
      stripe(0, z + side * 9.427, 350, 0.17)
      for (let x = -170; x < 176; x += 9) stripe(x, z + side * 4.78, 4, 0.181)
    }
  }
  const road = base.mesh('Roads'), markings = paint.mesh('Lane markings')
  markings.material = new T.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1.4, polygonOffsetUnits: -2 })
  road.receiveShadow = markings.receiveShadow = true
  scene.add(road, markings)
}

function bridgesAndBanks(scene, solids) {
  const m = new Model()
  for (const z of bridges) {
    for (const side of [-1, 1]) {
      const lineZ = z + 10.82 * side
      m.box(0, 0.37, lineZ, 314, 0.74, 0.38, 0xbac8c5)
      m.box(0, 1.13, lineZ, 314, 0.11, 0.16, 0x428389)
      solids.add(0, lineZ, 314, 0.45, 1.24)
      for (let i = -156; i <= 156; i += 4) m.box(i, 0.87, lineZ, 0.14, 0.59, 0.14, 0x477f81)
      for (const x of [-87, 87]) {
        m.box(x, 22, lineZ, 3.2, 52, 2.56, 0xffe8c8)
        solids.add(x, lineZ, 3.2, 2.56, 48)
        if (side > 0) {
          m.box(x, 41, z, 3, 3, 24, ivory)
          solids.add(x, z, 3, 24, 42.5, false, 39.5)
        }
        for (let i = -5; i <= 5; i++) {
          if (i) m.rod([x, 46 - (5 - Math.abs(i)) * 2.5, lineZ], [x + i * 12, 0, lineZ], 0.137, 0xffe3bf)
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let i = -904; i < 904; i += 4) {
      if (bridges.some(z => Math.abs(z - i - 2) < 12)) continue
      // Lightweight core only. Avoid a second set of opaque bars in the close-up silhouette.
      m.box(s * (bank + 0.018), 1.156, i + 2, 0.064, 0.06, 4, 0x4b4746)
      solids.add(s * (bank + 0.18), i + 2, 0.49, 4, 1.22)
    }
  }
  scene.add(m.mesh('Twin bridges'))
}

// The central arcade and two drum-shaped halls leave both adjacent roads
// and the circular podium of the Pearl Tower clear.
export function riversideHalls(scene, solids, blocks) {
  const x = 223.2, z = -45, k = conferenceScale
  const centre = assets.conference()
  centre.position.set(x, 0, z)
  centre.rotation.y = -across
  centre.layers.enable(1)
  scene.add(centre)
  solids.add(x - k * 4, z + k * 7, 68 * k, 100 * k, 59 * k)
  solids.add(x - k * 39, z + k * 7, 2.1 * k, 44 * k, 1.67 * k)
  blocks.push({ x: x - k * 4, z: z + k * 7, w: 68 * k, d: 100 * k, h: 59 * k })
  solids.add(x + 23 * k, z, 10 * k, 167 * k, 50 * k)
  for (const hall of halls) {
    const d = (hall.radius + 2.2) * 2 * k, cz = z + hall.x * k
    solids.add(x, cz, d, d, 26 * k, true)
    solids.add(x, cz, 2 * hall.radius * k, 2 * hall.radius * k, (hall.y + hall.radius) * k, true, 26 * k)
    blocks.push({ x, z: cz, w: d, d, h: hall.y * k })
  }
}

function buildings(scene, solids, blocks) {
  const rand = random(916)
  const cladding = new Model(), homes = new Model(), caps = new Model()
  const historic = [assets.bund('classic'), assets.bund(), assets.dome(), assets.peaceHotel()]
  const outlines = historic.map(building => {
    const box = new T.Box3().setFromObject(building)
    return { centre: box.getCenter(new T.Vector3()), size: box.getSize(new T.Vector3()), top: box.max.y }
  })
  const add = (x, z, w, d, h, modern, distant) => {
    const body = modern ? cladding : homes
    const color = randChoice(modern ? [0x627689, 0x90979d, 0x818686, 0xa9978a, 0x657d79, 0x9ba1a6] :
      [0xe7bba4, 0xe3c9a8, 0xffe5c7, 0xcfa992, 0xc9b8a5, 0xd9c5b6], rand)
    body.box(x, h / 2 - 0.05, z, w, h, d, color)
    const tier = modern && rand() < 0.42 ? h * 0.134 : 1.18
    if (!distant) {
      const trim = modern ? 0x798186 : 0xbaa997
      caps.box(x, h - 0.21, z, w + 0.638, 0.69, d + 0.638, trim)
      caps.box(x, 0.49, z, w + 0.344, 1.11, d + 0.344, 0x867a72)
      caps.box(x, 4.69, z, w + 0.672, 0.44, d + 0.672, trim)
      if (modern) {
        for (const side of [-1, 1]) {
          caps.box(x + side * w * 0.44, h / 2, z, 0.943, h, d + 0.92, trim)
          caps.box(x, h / 2, z + side * d * 0.449, w + 0.744, h, 0.91, trim)
        }
      }
      solids.add(x, z, w + 0.793, d + 0.793, h + tier)
      blocks.push({ x, z, w, d, h })
    }
    if (modern) body.box(x, h + tier / 2 - 0.22, z, w * 0.781, tier, d * 0.781, color)
    else if (rand() < 0.481) caps.loft([[h, w + 1, d + 1, x, z], [h + 3.91, w * 0.651, d * 0.318, x, z]], 0xa65839)
    else caps.box(x, h + 0.63, z, w * 0.633, 1.39, d * 0.648, 0x938e84)
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 12; j++) {
      const x = s * (260 + i * 140), z = rows[j] + 64
      if (x === -260 && Math.abs(z) < 450) {
        for (const offset of [-25, 25]) {
          const id = z === 64 && offset < 0 ? 1 : z === 64 ? 2 : z === -64 && offset < 0 ? 3 : 0
          const dz = z + offset
          const building = historic[id].clone()
          building.position.set(-235, 0, dz)
          building.layers.enable(1)
          scene.add(building)
          const { centre, size, top } = outlines[id]
          solids.add(-235 + centre.x, dz + centre.z, size.x, size.z, top)
          blocks.push({ x: -235, z: dz, w: size.x, d: size.z, h: [26, 31, 26, 33][id] })
          add(-287, dz, 43, 43, 18 + rand() * 13, false)
        }
        continue
      }
      const occupied = landmarks.some(l => Math.abs(l.x - x) < 70 && Math.abs(l.z - z) < 64)
      if (occupied || (x === 260 && [64, 192, 320].includes(z))) {
        if (!occupied || x === 260) {
          caps.box(x, 0.007, z, 107, 0.082, 94, 0x84ac5c)
          caps.box(x, 0.054, z, 105, 0.04, 4, 0xd9c3a7)
          caps.box(x, 0.055, z, 5, 0.048, 96, 0xd9c3a7)
        }
        continue
      }
      if (s > 0 && rand() > 0.423) {
        const h = (i === 0 ? 39 : 66) + rand() * (i === 0 ? 56 : 87)
        add(x - 14, z + 11, 49, 52, h, true)
        add(x + 33, z - 19, 34, 43, h * 0.793, true)
      } else {
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          const h = 13 + rand() * (s > 0 && i ? 64 : 28) + (i > 2 && rand() < 0.25 ? 57 : 0)
          add(x + a * 29, z + b * 26, 38 + rand() * 11, 35 + rand() * 9, h, h > 50)
        }
      }
    }
  }
  for (let i = 0; i < 1180; i++) {
    const x = (rand() < 0.5 ? -1 : 1) * (192 + rand() * 1510), z = (rand() - 0.5) * 3340
    if (Math.abs(x) > 956 || Math.abs(z) > 860) add(x, z, 30 + rand() * 50, 31 + rand() * 41, 19 + rand() ** 2 * 120, true, true)
  }
  for (const { x, z, id, w, d, h } of landmarks) {
    const building = assets[id]()
    if (id === 'aurora') building.rotation.y = -across
    building.position.set(x, 0, z)
    building.layers.enable(1)
    scene.add(building)
    landmarkCollision(solids, { id, x, z })
    blocks.push({ x, z, w, d, h })
  }
  riversideHalls(scene, solids, blocks)
  const distantTrees = new Model()
  const leaves = [0x223021, 0x394122, 0x454f27, 0x5d542a, 0x644529]
  for (let i = -330; i <= 330; i += 6 + rand() * 5) {
    if (rows.some(z => Math.abs(i - z) < 13) || (i > -78 && i < -10)) continue
    const size = 1.48 + rand() * 1.64, x = 207.7 + rand() * 1.8
    riverCrown(distantTrees, x, 2.36 + size, i, size, rand, leaves)
    distantTrees.cyl(x, 2, i, 0.25, 0.19, 4, 0x574537, 6)
    solids.add(x, i, 0.5, 0.5, 4, true)
  }
  for (const mesh of [distantTrees.mesh('Riverside'), cladding.mesh('Offices', facadeMaterial(true)), homes.mesh('Shophouses', facadeMaterial(false)), caps.mesh('Parapets')]) {
    mesh.layers.enable(1)
    scene.add(mesh)
  }
}

function streetFurniture(scene, solids) {
  const rand = random(848)
  const groups = new Map()
  function place(id, x, z, r, h, yaw = 0, size = 1) {
    const list = groups.get(id) ?? []
    list.push({ x, z, yaw, size })
    groups.set(id, list)
    if (r) solids.add(x, z, r, r, h, true)
  }
  for (const s of [-1, 1]) {
    for (let z = -816; z < 816; z += 4) {
      if (bridges.some(b => Math.abs(b - z - 2) <= 12)) continue
      place('railing', s * (bank + 0.22), z + 2, 0, 1, -s * across)
      if (z % 32 === 0) {
        place('lamppost', s * (bank + 0.33), z, 0.29, 4.76, across)
        solids.add(s * (bank + 0.33), z, 0.76, 1.13, 1.28)
        if (Math.abs(z + 1 - 8) > 10 || s > 0) {
          place('planter', s * (bank + 14.7), z + 4.2, 0, 1, across)
          solids.add(s * (bank + 14.7), z + 4.2, 1.17, 3.15, 0.91)
        }
        place('bench', s * (bank + 14.7), z + 1, 0, 1, s * across)
        solids.add(s * (bank + 14.7), z + 1, 0.74, 2, 1.01)
      }
      if (z % 12 === 0 && !(s < 0 && z === 36)) {
        const centre = s > 0 && z === -24 ? -27.5 : z
        place('planeTree', s * (bank + 19.8), centre, 0.562, 5, rand() * 6, 0.91 + rand() * 0.31)
      }
    }
    for (const x of columns) for (const z of rows.slice(0, -1)) {
      if (x <= 470) {
        for (const side of [-1, 1]) {
          place('signal', s * x + side * 10.79, z + side * 14.31, 0.37, 5.89, side > 0 ? Math.PI : 0)
        }
      }
      if (x === 190 && z % 256 === 0) {
        place('kiosk', s * 175.61, z + 65, 0, 0, -s * across)
        solids.add(s * 175.61, z + 65, 2, 3, 2.98)
      }
      for (const side of [-1, 1]) {
        if (x === 190 && side === -1) continue
        for (let i = 0; i < 5; i++) {
          place('planeTree', s * (x + side * 14.38), z + 21 + i * 21, 0.56, 5, rand() * 6, 0.7 + rand() * 0.46)
        }
      }
    }
  }
  for (const z of [17.46, 20.76, -4.68]) {
    place('planter', -147.09, z, 0, 1, across, 1.04)
    solids.add(-147.09, z, 1.19, 3.12, 0.93)
  }
  for (const z of [64, 192, 320]) for (let i = 0; i < 38; i++) {
    const x = 211 + rand() * 98, dz = z - 43 + rand() * 86
    if (Math.abs(x - 260) > 5 && Math.abs(dz - z) > 5) {
      const yaw = rand() * 6, scale = 1 + rand() * 0.43
      if (landmarks.some(l => Math.abs(l.x - x) < l.w / 2 + 3 && Math.abs(l.z - dz) < l.d / 2 + 3)) continue
      place('planeTree', x, dz, 0.589, 5, yaw, scale)
    }
  }
  const dummy = new T.Object3D()
  const update = []
  function batch(src, total) {
    const mesh = new T.InstancedMesh(src.geometry, src.material, total)
    mesh.name = src.name
    mesh.castShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  }
  const tints = [0xfff9ec, 0xdbc4a9, 0xbad5b7, 0xcbd3bc, 0xb1b996].map(c => new T.Color(c))
  for (const [id, points] of groups) {
    const mesh = batch(assets[id](), points.length)
    const tree = id === 'planeTree', flowers = id === 'planter'
    const distant = tree ? batch(assets.planeTree(3, false), points.length) :
      flowers ? batch(assets.planter(false), points.length) : null
    update.push((x, z, distance) => {
      const radius = tree ? distance : flowers ? distance * 0.32 : distance * 0.63
      const detail = Math.min(26, distance * 0.16)
      mesh.count = 0
      if (distant) distant.count = 0
      for (let i = 0; i < points.length; i++) {
        const p = points[i], d2 = (x - p.x) ** 2 + (z - p.z) ** 2
        if (d2 > radius ** 2) continue
        const target = distant && d2 > detail ** 2 ? distant : mesh
        dummy.position.set(p.x, 0.048, p.z)
        dummy.rotation.y = p.yaw
        dummy.scale.setScalar(p.size)
        dummy.updateMatrix()
        if (tree) target.setColorAt(target.count, tints[i % tints.length])
        target.setMatrixAt(target.count++, dummy.matrix)
      }
      for (const target of [mesh, distant]) if (target?.count) {
        target.instanceMatrix.needsUpdate = true
        if (target.instanceColor) target.instanceColor.needsUpdate = true
      }
    })
  }
  return (...args) => update.forEach(fn => fn(...args))
}

export function buildCity(scene) {
  const solids = new Solids(), blocks = []
  roads(scene)
  bridgesAndBanks(scene, solids)
  buildings(scene, solids, blocks)
  shops(scene, blocks, solids)
  const nearby = streetFurniture(scene, solids)
  return { solids, blocks, nearby }
}
