import * as T from 'three'
import {
  PI,
  sin,
  cos,
  hypot,
  atan2,
  clamp,
  V,
  mesh,
  group,
  ring,
  ball,
  gem,
  glow,
  shadow,
  rod,
  merge,
  texture,
  seedRand,
} from './geo.js'
import { places, people, feathers } from './story.js'
import { humanoid, specter } from './actors.js'
import { world, height } from './land.js'
export function createView(s) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(55, 1, 0.065, 490)
  document.querySelector('#stage').append(renderer.domElement)
  scene.background = new T.Color('#bef3ff')
  scene.fog = new T.FogExp2('#c4eaff', 0.0076)
  scene.add(new T.HemisphereLight('#fffaff', '#e1e6ff', 1.69))
  const sun = new T.DirectionalLight('#fff4db', 2.32)
  sun.position.set(-88, 153, 39)
  scene.add(sun)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  sun.castShadow = true
  Object.assign(sun.shadow.camera, {
    left: -107,
    right: 107,
    bottom: -107,
    top: 107,
    near: 50,
    far: 315,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00037
  sun.shadow.normalBias = 0.047
  const fill = new T.DirectionalLight('#d7f7ff', 0.596)
  fill.position.set(8, 16, 27)
  scene.add(fill)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, Math.sqrt(2340000 / innerWidth / innerHeight)),
    )
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  addEventListener('resize', resize)
  const land = world(scene, camera)
  const groupOfHeroes = people.map((h) => humanoid(scene, h.id)),
    shadows = people.map(() => shadow(scene, 1.76))
  const featherObjects = feathers.map(([x, z]) => {
    const g = group(scene, x, 0, z),
      p = group(g)
    p.rotation.z = -0.42
    for (let i = 0; i < 6; i++) {
      for (let j of [-1, 1])
        gem(
          p,
          i % 2 ? '#ffdb62' : '#fffcab',
          j * (0.069 - i * 0.008),
          i * 0.084 - 0.115,
          0,
          0.081 - i * 0.008,
          0.144,
          0.032,
        ).rotation.z = -j * 0.55
    }
    rod(p, '#fffdde', [0, -0.41, 0], [0, 0.38, 0], 0.018)
    merge(g)
    ring(g, glow('#fff6a7'), 0, 0, 0, 0.51, 0.017, 30).rotation.y = 0.42
    return g
  })
  const marker = group(scene),
    gold = glow('#ffe486')
  gem(marker, gold, 0, 0, 0, 0.174, 0.327)
  ring(marker, gold, 0, 0, 0, 0.38, 0.022)
  const starGeo = new T.OctahedronGeometry(1),
    starMat = glow('#ebfffa')
  const motes = new T.InstancedMesh(starGeo, starMat, 130),
    o = new T.Object3D(),
    rnd = seedRand(23),
    stars = []
  motes.frustumCulled = false
  scene.add(motes)
  for (let j = 0; j < 130; j++) stars.push([rnd() * 36 - 18, rnd() * 8, rnd() * 36 - 18])
  const fx = [],
    pool = [],
    active = []
  const arcGeo = new T.RingGeometry(0.76, 1, 50, 1, -1.86, 3.72),
    full = new T.RingGeometry(0.953, 1, 70)
  const fxMaterials = {}
  function effect(x, y, z, c, r, dir = null) {
    let mat = (fxMaterials[c] ??= new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      color: c,
      blending: T.AdditiveBlending,
    }))
    let ring = mesh(scene, dir === null ? full : arcGeo, mat.clone(), x, y, z)
    ring.rotation.order = 'YXZ'
    ring.rotation.x = -PI * 0.5 + (dir === null ? 0.024 : 0.234)
    ring.rotation.y = dir ?? 0
    ring.rotation.z = dir === null ? 0 : PI / 2
    fx.push({ ring, r, life: 0.01, dir })
  }
  function spawn(boss) {
    let mob = pool.find((m) => !m.root.visible && m.boss === boss)
    if (!mob) {
      mob = specter(scene, boss)
      mob.boss = boss
      mob.blob = shadow(scene, boss ? 4 : 1.85)
      pool.push(mob)
    }
    mob.root.visible = mob.blob.visible = true
    active.push(mob)
    return mob
  }
  function clear() {
    for (let m of active) m.root.visible = m.blob.visible = false
    active.length = 0
  }
  function position(x, y, z) {
    const v = V(x, y, z).project(camera)
    return {
      x: (0.5 + 0.5 * v.x) * innerWidth,
      y: (0.5 - 0.5 * v.y) * innerHeight,
      out: v.z > 1 || v.z < 0,
    }
  }
  let gait = 0
  function tick(t, dt, b) {
    const { x, y, z, yaw, tilt, zoom, dir, run, climbing, glide, swing } = b
    const fov = innerWidth < innerHeight ? 65 : 55
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const distance = zoom * cos(tilt),
      cx = x + sin(yaw) * distance,
      cz = z + cos(yaw) * distance
    let cy = Math.max(height(cx, cz) + 0.55, 1.2, y + 1.31 + zoom * sin(tilt))
    camera.position.set(cx, cy, cz)
    camera.lookAt(x, y + 1.26, z)
    camera.updateMatrixWorld()
    land.tick(t, zoom)
    gait += dt * (run ? (b.dash > 0 ? 17 : 11.43) : 1.22)
    for (let [i, model] of groupOfHeroes.entries()) {
      const isHero = i === s.hero,
        spot = places[i],
        u = isHero ? x : spot.x,
        v = isHero ? z : spot.z
      const d = hypot(u - x, v - z)
      model.p.visible = shadows[i].visible = isHero || (!s.party.includes(i) && d < 40 && i !== 0)
      if (!model.p.visible) continue
      model.p.position.set(u, isHero ? y : height(u, v), v)
      model.p.rotation.y = isHero ? dir : atan2(u - x, v - z)
      model.pose(
        isHero ? gait : t + i,
        isHero && run ? 1 : 0,
        isHero && climbing,
        isHero && glide,
        isHero ? swing : 0,
      )
      shadows[i].position.set(
        u,
        Math.max(0.025, height(u, v) + (hypot(u, v + 24) < 4.95 ? 0.29 : 0.107)),
        v,
      )
      shadows[i].rotation.x = -PI / 2 - Math.atan((height(u, v + 0.2) - height(u, v - 0.2)) / 0.4)
      shadows[i].rotation.y = Math.atan((height(u + 0.2, v) - height(u - 0.2, v)) / 0.4)
    }
    const a = places[s.target]
    marker.visible = !!a && !b.fighting
    if (a) {
      marker.position.set(a.x, height(a.x, a.z) + 2.92 + 0.15 * sin(3 * t), a.z)
      marker.rotation.y = t * 1.55
    }
    featherObjects.forEach((p, i) => {
      p.visible = !s.picked.includes(i) && hypot(x - p.position.x, z - p.position.z) < 52
      if (!p.visible) return
      p.position.y = height(p.position.x, p.position.z) + 1.15 + 0.17 * sin(t * 2.2 + i)
      p.rotation.y = t * 1.764 + i
    })
    for (let mob of active) {
      if (!mob.root.visible) continue
      const w = mob.root.position
      w.y =
        Math.max(0.1, height(w.x, w.z)) +
        (mob.boss ? 3.97 : 1.434) +
        0.134 * sin(4 * t + mob.seed)
      mob.root.rotation.y = atan2(w.x - x, w.z - z)
      mob.p.rotation.z = 0.119 * sin(4 * t + mob.seed)
      mob.p.rotation.x = mob.flash * 0.812
      mob.blob.position.set(w.x, Math.max(0.08, height(w.x, w.z) + 0.089), w.z)
    }
    for (let j = fx.length - 1; j >= 0; j--) {
      let f = fx[j],
        m = f.ring
      f.life += dt * (f.dir === null ? 1.7 : 3.55)
      if (f.life > 1) {
        scene.remove(m)
        m.material.dispose()
        fx.splice(j, 1)
        continue
      }
      m.scale.setScalar(f.r * (0.19 + 0.81 * Math.sqrt(f.life)))
      m.material.opacity = 1 - f.life * 0.96
      if (f.dir !== null) m.rotation.y = f.dir + (f.life - 0.6) * 2.624
      else m.position.y += 0.8 * dt
    }
    for (let i = 0; i < stars.length; i++) {
      let [u, h, v] = stars[i],
        k = 0.021 * (1 + sin(i * 13 + t * 1.84))
      o.position.set(
        x + ((u + t * 0.45 + 1800 - x) % 36) - 18,
        y + ((h + t * 0.311) % 8) - 1,
        z + ((v + 1800 - z) % 36) - 18,
      )
      o.scale.set(k, k * 1.72, k)
      o.updateMatrix()
      motes.setMatrixAt(i, o.matrix)
    }
    motes.instanceMatrix.needsUpdate = true
    renderer.render(scene, camera)
  }
  return {
    tick,
    spawn,
    clear,
    position,
    effect,
    active,
    barriers: land.barriers,
    canvas: renderer.domElement,
  }
}
