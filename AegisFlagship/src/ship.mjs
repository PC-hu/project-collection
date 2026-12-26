import * as THREE from 'three'

const hullSections = [
  [-13.45, .08, .04, -.08], [-12.35, .85, .25, -.29], [-10.1, 3.65, .65, -.73],
  [-7.2, 6.05, 1.04, -1.05], [-4.1, 7.05, 1.24, -1.28], [-.2, 6.65, 1.14, -1.17],
  [3.9, 5.05, .86, -.87], [7.4, 3.35, .57, -.58], [10.3, 1.75, .3, -.32],
  [12.35, .45, .09, -.11], [12.82, .08, -.02, -.04],
]

const paint = (color, metalness = .7, roughness = .42, emissive = null, intensity = .35) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive: emissive || 0x000000, emissiveIntensity: intensity, side: THREE.DoubleSide })

const mat = {
  hull: paint('#24384b', .76, .44),
  hullTop: paint('#34485b', .72, .4),
  hullSide: paint('#172737', .8, .39),
  armor: paint('#566473', .8, .36),
  pale: paint('#89949b', .75, .35),
  steel: paint('#a8b2b5', .78, .31),
  dark: paint('#111d29', .67, .52),
  black: paint('#09131e', .45, .56),
  gold: paint('#b58150', .76, .33),
  warm: paint('#ffd19a', .18, .26, '#ed9b48', 2.7),
  cyan: paint('#7dcce0', .2, .23, '#35bde2', 2.6),
  blue: paint('#34647e', .55, .29, '#11608b', .8),
  glass: paint('#102533', .82, .14, '#225475', .4),
}

const v = (x, y, z) => new THREE.Vector3(x, y, z)

function box(parent, material, position, size, rotation = [0, 0, 0], name = '') {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
  mesh.position.set(...position)
  mesh.rotation.set(...rotation)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.name = name
  mesh.userData.solidMaterial = material
  parent.add(mesh)
  return mesh
}

function beam(parent, material, a, b, radius = .04, sides = 7) {
  const start = v(...a), end = v(...b), delta = end.clone().sub(start)
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), sides), material)
  mesh.position.copy(start).add(end).multiplyScalar(.5)
  mesh.quaternion.setFromUnitVectors(v(0, 1, 0), delta.normalize())
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData.solidMaterial = material
  parent.add(mesh)
  return mesh
}

function cylinder(parent, material, position, radiusTop, radiusBottom, height, radial = 24, rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial), material)
  mesh.position.set(...position)
  mesh.rotation.set(...rotation)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData.solidMaterial = material
  parent.add(mesh)
  return mesh
}

function ring(parent, material, position, radius, tube, axis = 'y', segments = 96) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 7, segments), material)
  mesh.position.set(...position)
  if (axis === 'y') mesh.rotation.x = Math.PI / 2
  if (axis === 'x') mesh.rotation.y = Math.PI / 2
  mesh.userData.solidMaterial = material
  parent.add(mesh)
  return mesh
}

function widthAt(x) {
  for (let i = 1; i < hullSections.length; i++) {
    const a = hullSections[i - 1], b = hullSections[i]
    if (x <= b[0]) {
      const t = THREE.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1)
      return THREE.MathUtils.lerp(a[1], b[1], t)
    }
  }
  return hullSections[hullSections.length - 1][1]
}

function deckAt(x, z) {
  for (let i = 1; i < hullSections.length; i++) {
    const a = hullSections[i - 1], b = hullSections[i]
    if (x <= b[0]) {
      const t = THREE.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1)
      const width = Math.max(.001, THREE.MathUtils.lerp(a[1], b[1], t))
      const top = THREE.MathUtils.lerp(a[2], b[2], t)
      return top - .27 * Math.pow(Math.abs(z) / width, 1.7)
    }
  }
  return 0
}

function makeHull(parent) {
  const section = (width, top, bottom) => [
    [0, top], [.58 * width, top - .035], [.94 * width, top - .19], [width, top - .4],
    [.9 * width, bottom + .3], [.42 * width, bottom], [0, bottom], [-.42 * width, bottom],
    [-.9 * width, bottom + .3], [-width, top - .4], [-.94 * width, top - .19], [-.58 * width, top - .035],
  ]
  const points = hullSections.map(s => section(s[1], s[2], s[3]).map(p => [s[0], p[1], p[0]]))
  const positions = [], indices = []
  for (const row of points) for (const p of row) positions.push(...p)
  const n = points[0].length
  for (let i = 0; i < points.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = (i + 1) * n + (j + 1) % n, d = (i + 1) * n + j
      indices.push(a, d, b, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const hull = new THREE.Mesh(geometry, mat.hull)
  hull.name = 'Main tapered armor hull'
  hull.castShadow = true
  hull.receiveShadow = true
  hull.userData.solidMaterial = mat.hull
  parent.add(hull)

  // A low keel, armor chine and the long side girders make the ship read as a massive flat wedge.
  for (const side of [-1, 1]) {
    const railPoints = [
      [-10.8, .06, side * 3.1], [-7.2, .4, side * 5.35], [-3.5, .65, side * 6.1],
      [.8, .48, side * 5.65], [5.1, .2, side * 4.2], [9.2, -.02, side * 2.45], [12.1, -.12, side * .95],
    ]
    for (let i = 1; i < railPoints.length; i++) {
      beam(parent, i % 2 ? mat.pale : mat.armor, railPoints[i - 1], railPoints[i], .1, 6)
      beam(parent, mat.dark, railPoints[i - 1].map((q, k) => k === 1 ? q - .23 : q), railPoints[i].map((q, k) => k === 1 ? q - .23 : q), .115, 6)
    }
    for (let i = 0; i < 32; i++) {
      const x = -9.5 + i * .68
      const w = widthAt(x)
      const z = side * w * (.78 + .04 * Math.sin(i * 1.7))
      const y = deckAt(x, z) - .3
      const lightMat = i % 7 === 0 ? mat.warm : (i % 3 === 0 ? mat.cyan : mat.warm)
      box(parent, lightMat, [x, y, z], [.13 + (i % 4) * .035, .08, .075], [0, side * .08, side * -.08])
    }
  }

  // Fine panel courses across the exposed foredeck.
  const seeded = (n) => {
    const a = Math.sin(n * 127.1 + 5.3) * 43758.5453
    return a - Math.floor(a)
  }
  let id = 0
  for (let x = -10.2; x < 11.4; x += .64) {
    const width = widthAt(x)
    if (width < 1.3) continue
    const length = .48 + seeded(id + 90) * .19
    for (const band of [-.68, -.35, 0, .35, .68]) {
      const z = band * width
      if (Math.abs(z) > width * .78) continue
      const y = deckAt(x, z) + .055
      const material = seeded(id++) > .72 ? mat.armor : (seeded(id + 13) > .54 ? mat.hullTop : mat.hullSide)
      const panelWidth = Math.max(.24, width * .103)
      box(parent, material, [x + (seeded(id) - .5) * .08, y, z], [length, .11, panelWidth], [0, (seeded(id + 2) - .5) * .028, 0], 'Deck armor panel')
      if (seeded(id + 4) > .54) {
        box(parent, mat.dark, [x + length * .27, y + .063, z + panelWidth * .31], [.055, .018, .04], [0, 0, 0])
      }
    }
  }

  // Longitudinal illuminated channels and raised central command spine.
  for (const side of [-1, 1]) {
    const points = []
    for (let x = -9.5; x <= 11.2; x += 1.4) {
      const width = widthAt(x), z = side * width * .46
      points.push([x, deckAt(x, z) + .15, z])
    }
    for (let i = 1; i < points.length; i++) {
      beam(parent, mat.blue, points[i - 1], points[i], .035, 5)
      if (i % 2 === 0) beam(parent, mat.cyan, [points[i][0] - .25, points[i][1] + .025, points[i][2]], [points[i][0] + .08, points[i][1] + .025, points[i][2]], .018, 5)
    }
  }
  box(parent, mat.dark, [5.1, .58, 0], [13.2, .26, 1.35], [0, 0, 0], 'Forward command spine')
  box(parent, mat.armor, [5.15, .75, 0], [10.7, .16, .73], [0, 0, 0])
  box(parent, mat.pale, [6.3, .845, 0], [6.4, .045, .12], [0, 0, 0])
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const x = -.2 + i * .7
      box(parent, i % 4 === 0 ? mat.warm : mat.glass, [x, .74, side * .43], [.26, .08, .06], [0, 0, 0])
    }
  }
}

function makeRingDeck(parent, cx = -5.25, cz = 0) {
  const disk = (radiusTop, radiusBottom, height, y, material) => cylinder(parent, material, [cx, y, cz], radiusTop, radiusBottom, height, 72)
  disk(5.2, 5.65, .46, 1.32, mat.black)
  disk(5.58, 5.42, .2, 1.62, mat.hullSide)
  disk(5.35, 4.97, .22, 1.82, mat.armor)
  disk(4.87, 4.63, .19, 1.99, mat.dark)
  disk(4.62, 4.12, .24, 2.13, mat.hullTop)
  disk(3.88, 3.55, .2, 2.31, mat.dark)
  disk(3.46, 3.12, .18, 2.45, mat.armor)
  disk(2.95, 2.72, .18, 2.59, mat.hullTop)

  for (const [r, tube, material] of [
    [5.48, .09, mat.pale], [5.14, .045, mat.gold], [4.82, .055, mat.dark], [4.53, .035, mat.blue],
    [4.08, .07, mat.armor], [3.67, .035, mat.cyan], [3.36, .07, mat.dark], [2.82, .055, mat.pale],
  ]) ring(parent, material, [cx, 1.9 + (5.48 - r) * .16, cz], r, tube)

  // Radial bays and inset grilles break the broad circular deck into visible armor sectors.
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI * 2 / 36
    const next = a + Math.PI * 2 / 36
    for (let row = 0; row < 2; row++) {
      const inner = row === 0 ? 4.05 : 4.73
      const outer = row === 0 ? 4.48 : 5.06
      const geometry = new THREE.RingGeometry(inner, outer, 1, 1, a + .018, next - a - .036)
      geometry.rotateX(-Math.PI / 2)
      const material = i % 6 === 0 ? mat.pale : (i % 2 === 0 ? mat.hullTop : mat.armor)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(cx, row === 0 ? 2.245 : 1.96, cz)
      mesh.userData.solidMaterial = material
      parent.add(mesh)
      const r = row === 0 ? 4.28 : 4.88
      const p0 = [cx + Math.cos(a) * (r - .08), row === 0 ? 2.31 : 2.02, cz + Math.sin(a) * (r - .08)]
      const p1 = [cx + Math.cos(a) * (r + .08), row === 0 ? 2.31 : 2.02, cz + Math.sin(a) * (r + .08)]
      beam(parent, i % 5 === 0 ? mat.gold : mat.dark, p0, p1, .025, 5)
    }
  }

  for (let i = 0; i < 72; i++) {
    const a = i * Math.PI * 2 / 72
    const r = 5.28
    const material = i % 8 === 0 ? mat.cyan : (i % 3 === 0 ? mat.warm : mat.glass)
    box(parent, material, [cx + Math.cos(a) * r, 1.96, cz + Math.sin(a) * r], [.13, .075, .09], [0, -a, 0])
  }

  // Radial outriggers, spoke braces and the external service walkways.
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI * 2 / 24
    const inner = [cx + Math.cos(a) * 2.35, 2.38, cz + Math.sin(a) * 2.35]
    const outer = [cx + Math.cos(a) * 5.2, 1.87, cz + Math.sin(a) * 5.2]
    beam(parent, i % 3 === 0 ? mat.pale : mat.dark, inner, outer, i % 3 === 0 ? .048 : .028, 6)
    if (i % 2 === 0) {
      const a2 = a + .1
      beam(parent, mat.armor, [cx + Math.cos(a2) * 2.8, 2.32, cz + Math.sin(a2) * 2.8], [cx + Math.cos(a) * 4.85, 1.95, cz + Math.sin(a) * 4.85], .025, 5)
    }
  }

  for (const [radius, y] of [[5.64, 1.55], [5.03, 1.79], [4.56, 1.94]]) {
    for (let i = 0; i < 64; i++) {
      const a = i * Math.PI * 2 / 64
      const x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius
      box(parent, i % 5 === 0 ? mat.warm : mat.dark, [x, y, z], [.14, .14, .11], [0, -a, 0])
    }
  }
}

function makeCitadel(parent) {
  const x = -5.35, z = 0
  cylinder(parent, mat.dark, [x, 2.72, z], 2.32, 2.72, .34, 40)
  cylinder(parent, mat.pale, [x, 2.92, z], 2.02, 2.29, .12, 40)
  cylinder(parent, mat.black, [x, 3.02, z], 1.86, 1.95, .12, 40)
  box(parent, mat.hullTop, [x, 3.25, z], [2.95, .42, 2.5])
  box(parent, mat.dark, [x, 3.51, z], [2.38, .18, 1.93])
  box(parent, mat.pale, [x + .12, 3.65, z], [1.85, .12, 1.43])
  box(parent, mat.glass, [x + .17, 3.73, z], [1.65, .12, 1.22])
  box(parent, mat.dark, [x - .15, 3.91, z], [1.4, .42, 1.1])
  box(parent, mat.pale, [x - .15, 4.16, z], [.95, .13, .79])
  box(parent, mat.glass, [x - .15, 4.25, z], [.82, .11, .7])
  box(parent, mat.dark, [x - .22, 4.47, z], [.53, .39, .5])
  cylinder(parent, mat.pale, [x - .22, 4.72, z], .32, .45, .12, 16)

  // Tall comms spires and angular command towers on the upper island.
  const towers = [
    [-7.2, 2.9, -1.6, 2.2], [-6.5, 3.05, 1.25, 3.05], [-4.25, 3.05, -1.5, 3.7],
    [-3.8, 3.05, 1.2, 2.55], [-5.4, 3.05, -.1, 2.9], [-6.8, 2.82, .25, 1.55],
  ]
  for (let i = 0; i < towers.length; i++) {
    const [tx, bottom, tz, height] = towers[i]
    cylinder(parent, i % 2 ? mat.dark : mat.armor, [tx, bottom + height * .35, tz], .19 + (i % 2) * .05, .38, height * .7, 8)
    cylinder(parent, i % 2 ? mat.pale : mat.dark, [tx, bottom + height * .75, tz], .11, .2, height * .12, 8)
    beam(parent, mat.pale, [tx, bottom + height * .8, tz], [tx + .07, bottom + height, tz - .04], .025, 5)
    if (i % 2 === 0) {
      box(parent, mat.warm, [tx, bottom + height * .32, tz], [.32, .09, .08], [0, .2, 0])
      beam(parent, mat.dark, [tx, bottom + height * .53, tz], [tx + .36, bottom + height * .63, tz], .025, 5)
    }
  }
  beam(parent, mat.gold, [x - .2, 4.8, z], [x - .2, 5.72, z], .035, 6)
  ring(parent, mat.cyan, [x - .2, 5.12, z], .16, .025)
  beam(parent, mat.pale, [x - .2, 5.66, z], [x - .2, 6.02, z], .018, 5)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const px = x - .95 + i * .22
      box(parent, i % 3 === 0 ? mat.warm : mat.glass, [px, 3.49, side * 1.03], [.105, .11, .05])
    }
  }
}

function makeProw(parent) {
  // The prow has a broad armored collar and a recessed amber navigational core.
  const x = 12.1
  cylinder(parent, mat.black, [x, -.02, 0], .78, .95, .62, 40, [0, 0, Math.PI / 2])
  cylinder(parent, mat.armor, [x + .18, -.02, 0], .69, .78, .18, 40, [0, 0, Math.PI / 2])
  cylinder(parent, mat.dark, [x + .3, -.02, 0], .55, .68, .15, 40, [0, 0, Math.PI / 2])
  cylinder(parent, mat.warm, [x + .43, -.02, 0], .27, .4, .11, 32, [0, 0, Math.PI / 2])
  cylinder(parent, mat.dark, [x + .5, -.02, 0], .13, .25, .08, 32, [0, 0, Math.PI / 2])
  ring(parent, mat.pale, [x + .08, -.02, 0], .76, .075, 'x', 48)
  ring(parent, mat.gold, [x + .29, -.02, 0], .55, .035, 'x', 48)
  ring(parent, mat.cyan, [x + .53, -.02, 0], .18, .035, 'x', 32)
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI * 2 / 16
    const p0 = [x - .14, -.02 + Math.cos(a) * .62, Math.sin(a) * .62]
    const p1 = [x + .1, -.02 + Math.cos(a) * .72, Math.sin(a) * .72]
    beam(parent, i % 4 === 0 ? mat.gold : mat.pale, p0, p1, .032, 5)
  }
  // Narrow dorsal rails guide the eye from the citadel toward the nose.
  for (const side of [-1, 1]) {
    beam(parent, mat.pale, [7.6, .48, side * 2.6], [11.9, .12, side * .55], .07, 6)
    beam(parent, mat.dark, [6.4, .12, side * 2.85], [11.5, -.2, side * .45], .11, 6)
  }
}

function makeAftEngines(parent) {
  for (let i = -2; i <= 2; i++) {
    const z = i * .9, y = -.1 - Math.abs(i) * .03
    cylinder(parent, mat.black, [-12.65, y, z], .23, .32, .58, 20, [0, 0, Math.PI / 2])
    cylinder(parent, mat.blue, [-12.97, y, z], .15, .22, .12, 20, [0, 0, Math.PI / 2])
    cylinder(parent, mat.cyan, [-13.05, y, z], .11, .15, .035, 20, [0, 0, Math.PI / 2])
    ring(parent, mat.pale, [-12.52, y, z], .27, .045, 'x', 28)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const x = -10.7 + i * .39
      const z = side * (2.6 + (i % 4) * .36)
      box(parent, mat.dark, [x, -.74, z], [.25, .24, .2], [0, side * .11, 0])
      if (i % 3 === 0) box(parent, mat.warm, [x, -.6, z], [.09, .06, .08])
    }
  }
}

function makeShip() {
  const group = new THREE.Group()
  group.name = 'Aegis class heavy flagship'
  makeHull(group)
  makeRingDeck(group)
  makeCitadel(group)
  makeProw(group)
  makeAftEngines(group)
  return group
}

export { makeShip }
