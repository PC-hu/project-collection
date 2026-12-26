import * as T from 'three'
import { createHelicopter } from '../model/helicopter.js'
import { beacons, PAD_RADIUS, PULSE_RADIUS, PULSE_TIME, terrainHeight } from './rules.js'

const tau = Math.PI * 2
const glow = (color) => new T.MeshBasicMaterial({ color, fog: false, toneMapped: false })
const mint = 0x92ffdf
const amber = 0xffce93

function addSky(scene) {
  const sky = new T.Mesh(new T.SphereGeometry(540, 32, 16), new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { sun: { value: new T.Vector3(-0.91, 0.126, 0.39).normalize() } },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 sun;
      void main() {
        vec3 dir = normalize(ray);
        float up = max(0.0, dir.y);
        float facing = max(0.0, dot(dir, sun));
        vec3 col = mix(vec3(.25, .31, .40), vec3(.018, .028, .079), smoothstep(0.0, .67, up));
        col += vec3(.41, .13, .065) * pow(facing, 7.0) * exp(-4.0 * abs(dir.y - sun.y));
        col += vec3(.37, .14, .065) * pow(facing, 110.0);
        col = mix(col, vec3(1.0, .78, .52), smoothstep(.99915, .99924, facing));
        float haze = pow(.5 + .5 * sin(dir.y * 98.0 + sin(dir.z * 8.0) * 1.2), 7.0);
        col += vec3(.13, .075, .11) * haze * exp(-8.0 * abs(dir.y - .14)) * pow(facing, 2.0);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }))
  sky.renderOrder = -2
  scene.add(sky)
  return sky
}

function addTerrain(scene) {
  const grid = new T.PlaneGeometry(800, 800, 160, 160)
  grid.rotateX(-Math.PI / 2)
  grid.translate(-66, 0, 0)
  const points = grid.attributes.position
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), z = points.getZ(i)
    const outer = Math.min(1, Math.max(0, (Math.hypot(x + 64, z) - 123) / 130))
    const crags = Math.abs(Math.sin(x * 0.026 + z * 0.033) * Math.cos(z * 0.043)) * 45
    points.setY(i, terrainHeight(x, z) + outer * crags)
  }
  const terrain = grid.toNonIndexed()
  grid.dispose()
  const vertices = terrain.attributes.position
  const colors = new Float32Array(vertices.count * 3)
  const low = new T.Color(0x385759), salt = new T.Color(0x547170), rock = new T.Color(0x574a62)
  const color = new T.Color()
  for (let i = 0; i < vertices.count; i += 3) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
    const bands = 0.5 + 0.5 * Math.sin((z + 4 * Math.sin(x / 17)) * 0.11)
    color.copy(low).lerp(salt, bands * 0.8).lerp(rock, Math.min(1, y / 24))
    color.multiplyScalar(0.92 + (0.5 + 0.5 * Math.sin(i * 57.3)) * 0.17)
    for (let j = i; j < i + 3; j++) color.toArray(colors, j * 3)
  }
  terrain.setAttribute('color', new T.BufferAttribute(colors, 3))
  terrain.computeVertexNormals()
  scene.add(new T.Mesh(terrain, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })))

  const trail = new T.BufferGeometry()
  const dots = []
  const course = [{ x: 0, z: 0 }, ...beacons]
  for (let i = 1; i < course.length; i++) {
    const a = course[i - 1], b = course[i]
    const count = Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 3)
    for (let j = 1; j < count; j++) {
      const x = T.MathUtils.lerp(a.x, b.x, j / count)
      const z = T.MathUtils.lerp(a.z, b.z, j / count)
      dots.push(x, terrainHeight(x, z) + 0.32, z)
    }
  }
  trail.setAttribute('position', new T.Float32BufferAttribute(dots, 3))
  scene.add(new T.Points(trail, new T.PointsMaterial({ color: 0x9ddbd0, size: 0.35 })))
}

function addPad(scene) {
  const pad = new T.Group()
  const plate = new T.Mesh(new T.CircleGeometry(PAD_RADIUS, 8, Math.PI / 8), glow(0x23323e))
  plate.rotation.x = -Math.PI / 2
  plate.position.y = 0.075
  pad.add(plate)
  for (const [inner, outer, color, segments] of [
    [7.65, 7.83, 0xa4bcbd, 8],
    [5.96, 6.04, 0x517780, 64],
    [3.14, 3.21, 0x7da49f, 48],
  ]) {
    const ring = new T.Mesh(new T.RingGeometry(inner, outer, segments, 1, Math.PI / 8), glow(color))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.09
    pad.add(ring)
  }
  const tile = new T.BoxGeometry(1.25, 0.07, 0.22)
  const material = glow(amber)
  for (let i = 0; i < 8; i++) {
    const angle = i * tau / 8 + Math.PI / 8
    const light = new T.Mesh(tile, material)
    light.position.set(7.7 * Math.cos(angle), 0.14, 7.7 * Math.sin(angle))
    light.rotation.y = Math.PI / 2 - angle
    pad.add(light)
  }
  const wayHome = new T.Mesh(
    new T.CylinderGeometry(8, 8, 13, 8, 1, true, Math.PI / 8),
    new T.MeshBasicMaterial({ color: amber, side: T.DoubleSide, transparent: true, opacity: 0.12, depthWrite: false }),
  )
  wayHome.position.y = 6.5
  pad.add(wayHome)
  scene.add(pad)
  return { wayHome, material }
}

function addBeacons(scene) {
  const ring = new T.TorusGeometry(2.15, 0.09, 8, 56)
  const inner = new T.TorusGeometry(1.58, 0.04, 6, 40)
  const seed = new T.OctahedronGeometry(0.65)
  const rail = new T.CylinderGeometry(0.05, 0.19, 1, 8, 1, true)
  return beacons.map(({ x, y, z }) => {
    const root = new T.Group()
    const material = glow(mint)
    const frame = new T.Group()
    const outer = new T.Mesh(ring, material)
    const tilted = new T.Mesh(inner, material)
    const shard = new T.Mesh(seed, material)
    tilted.rotation.x = Math.PI / 3
    shard.scale.y = 1.45
    frame.add(outer, tilted, shard)
    frame.rotation.y = Math.PI / 2
    root.position.set(x, y, z)
    const height = y - terrainHeight(x, z)
    const stem = new T.Mesh(rail, new T.MeshBasicMaterial({
      color: mint, transparent: true, opacity: 0.29, depthWrite: false,
    }))
    stem.position.y = -height / 2
    stem.scale.y = height
    root.add(stem, frame)
    scene.add(root)
    return { root, material, stem, frame, shard, tilted }
  })
}

function addPulse(scene) {
  const root = new T.Group()
  const material = new T.MeshBasicMaterial({
    color: 0xff8af0, transparent: true, side: T.DoubleSide, opacity: 0.9,
    blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
  })
  const ring = new T.RingGeometry(0.989, 1, 72)
  for (const [x, y] of [[Math.PI / 2, 0], [0.67, 0.22], [-0.67, -0.22]]) {
    const arc = new T.Mesh(ring, material)
    arc.rotation.set(x, y, 0.2)
    root.add(arc)
  }
  const points = []
  for (let i = 0; i < 130; i++) {
    const y = 1 - (2 * i + 1) / 130
    const a = i * 2.399963
    const r = Math.sqrt(1 - y * y)
    points.push(Math.cos(a) * r, y, Math.sin(a) * r)
  }
  const cloud = new T.BufferGeometry()
  cloud.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const sparkle = new T.PointsMaterial({
    color: 0xffcee9, size: 0.26, transparent: true, depthWrite: false,
    fog: false, toneMapped: false, blending: T.AdditiveBlending,
  })
  root.add(new T.Points(cloud, sparkle))
  scene.add(root)
  return { root, material, sparkle }
}

export function createFlightScene({ renderer, environment, markings }) {
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0x818696, 0.0055)
  scene.environment = environment
  scene.environmentIntensity = 0.7
  const sky = addSky(scene)
  addTerrain(scene)
  const pad = addPad(scene)
  const signals = addBeacons(scene)
  const wave = addPulse(scene)

  const light = new T.DirectionalLight(0xffd9b1, 2.5)
  light.position.set(-42, 42, 17)
  scene.add(light, new T.HemisphereLight(0xc6dcff, 0x49747f, 1.6))
  const model = createHelicopter(markings)
  scene.add(model.root)
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 36),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { alpha: { value: 0.24 } },
      vertexShader: `
        varying vec2 p;
        void main() {
          p = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 p;
        uniform float alpha;
        void main() { gl_FragColor = vec4(.025, .039, .065, (1.0 - smoothstep(0.0, 1.0, length(p))) * alpha); }`,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)

  const camera = new T.PerspectiveCamera(57, 1, 0.12, 630)
  const desired = new T.Vector3(), focus = new T.Vector3(), offset = new T.Vector3()
  const axis = new T.Vector3(0, 1, 0)
  function draw(flight, view, dt, snap) {
    const { x, y, z, yaw, landed, pulse, visited, elapsed } = flight
    const cockpit = view === 'cockpit'
    const floor = terrainHeight(x, z)
    model.root.visible = !cockpit
    model.root.position.set(x, y + 1.52, z)
    model.root.rotation.set(flight.bank, yaw, flight.tilt, 'YXZ')
    if (!cockpit) model.update({ phase: flight.phase, collective: landed ? 0.26 : 0.66, cyclic: landed ? 0 : 0.25 })
    shadow.position.set(x, floor + 0.13, z)
    shadow.scale.set(3.9 + (y - floor) * 0.08, 2.5 + (y - floor) * 0.05, 1)
    shadow.material.uniforms.alpha.value = 0.48 / (1 + (y - floor) * 0.12)

    const home = visited === beacons.length
    pad.wayHome.visible = home && !flight.complete
    pad.material.color.setHex(home ? mint : amber)
    signals.forEach(({ root, material, frame, stem, shard, tilted }, i) => {
      const active = i === visited
      root.visible = i >= visited
      material.color.setHex(active ? mint : 0x87a4bd)
      stem.visible = active
      frame.scale.setScalar(active ? 1 + 0.08 * Math.sin(elapsed * 3) : 0.64)
      frame.rotation.y = Math.PI / 2 + Math.sin(elapsed * 0.8 + i) * 0.36
      tilted.rotation.z = elapsed * 0.8
      shard.rotation.y = elapsed * 1.4
    })
    wave.root.visible = !!pulse
    if (pulse) {
      const t = pulse.age / PULSE_TIME
      wave.root.position.set(pulse.x, pulse.y, pulse.z)
      wave.root.scale.setScalar(Math.max(0.05, t) * PULSE_RADIUS)
      wave.root.rotation.y = t * 1.1
      wave.material.opacity = 0.95 * (1 - t * 0.8)
      wave.sparkle.opacity = 1 - t * 0.75
    }

    offset.set(cockpit ? -2.39 : 13.1, cockpit ? 2.48 : 6.2, cockpit ? 0 : -4.2).applyAxisAngle(axis, yaw)
    desired.set(x, y, z).add(offset)
    desired.y = Math.max(desired.y, terrainHeight(desired.x, desired.z) + 2.25)
    camera.position.lerp(desired, cockpit || snap ? 1 : 1 - Math.exp(-6.5 * dt))
    const cameraFloor = terrainHeight(camera.position.x, camera.position.z)
    camera.position.y = Math.max(camera.position.y, cameraFloor + 2.25)
    offset.set(cockpit ? -30 : -5.5, cockpit ? 1.9 : 1.6, 0).applyAxisAngle(axis, yaw)
    focus.set(x, y, z).add(offset)
    camera.lookAt(focus)
    sky.position.copy(camera.position)
    renderer.render(scene, camera)
  }

  function resize(width, height) {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  return { draw, resize }
}
