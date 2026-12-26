import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createHelicopter } from './model/helicopter.js'

function drawTexture(w, h, draw) {
  const source = document.createElement('canvas')
  source.width = w
  source.height = h
  draw(source.getContext('2d'), w, h)
  const texture = new T.CanvasTexture(source)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function decal(text, color) {
  const map = drawTexture(512, 128, (ctx) => {
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.font = 'italic 1000 114px Arial,sans-serif'
    ctx.fillText(text, 256, 70, 492)
  })
  return new T.MeshStandardMaterial({ map, alphaTest: 0.32, side: T.DoubleSide, roughness: 0.4 })
}

// Broad studio softboxes and a dark horizon shape the glazing and brushed metal.
function environment(renderer, software) {
  const studio = new T.Scene()
  studio.background = new T.Color(0.19, 0.238, 0.31)
  function panel(x, y, z, w, h, power) {
    const mat = new T.MeshBasicMaterial({ color: new T.Color(power, power, power) })
    const plane = new T.Mesh(new T.PlaneGeometry(w, h), mat)
    plane.position.set(x, y, z)
    plane.lookAt(0, 0, 0)
    studio.add(plane)
  }
  panel(0, -6, 0, 28, 28, 0.079)
  panel(0, 7, 0, 16, 14, 1.6)
  panel(-4, 3, -5, 9, 3.2, 5.8)
  panel(1, 4, 6, 9, 0.85, 5.3)
  panel(-6, 1, 2, 3.2, 5, 2.5)
  panel(5, 2, 3, 1.5, 6, 3.9)
  panel(-2, 0.2, -5, 14, 0.24, 2.4)
  panel(5, 0.1, -3, 1.2, 9, 1.4)
  const generator = new T.PMREMGenerator(renderer)
  const env = generator.fromScene(studio, 0.028, 0.1, 100, { size: software ? 96 : 256 })
  studio.children.forEach((o) => {
    o.material.dispose()
    o.geometry.dispose()
  })
  generator.dispose()
  return env.texture
}

function floor(scene) {
  const base = new T.Group()
  scene.add(base)
  function plane(w, h, x, z, y, mat) {
    const tile = new T.Mesh(new T.PlaneGeometry(w, h), mat)
    tile.rotation.x = -Math.PI / 2
    tile.position.set(x, y, z)
    base.add(tile)
    return tile
  }
  const grid = drawTexture(2048, 2048, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2)
    ctx.strokeStyle = '#6e859e'
    ctx.lineWidth = 1.4
    for (let i = -16; i <= 16; i++) {
      ctx.beginPath()
      ctx.moveTo(i * 64, -1024)
      ctx.lineTo(i * 64, 1024)
      ctx.moveTo(-1024, i * 64)
      ctx.lineTo(1024, i * 64)
      ctx.stroke()
    }
    for (const [radius, width, dash] of [
      [348, 2, []],
      [359, 8, [2, 16]],
      [382, 3, [106, 18]],
    ]) {
      ctx.beginPath()
      ctx.lineWidth = width
      ctx.setLineDash(dash)
      ctx.arc(0, 0, radius, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.setLineDash([])
    ctx.lineWidth = 7
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2)
      ctx.beginPath()
      ctx.moveTo(324, 0)
      ctx.lineTo(395, 0)
      ctx.stroke()
    }
    const fade = ctx.createRadialGradient(0, 0, 256, 0, 0, 718)
    fade.addColorStop(0, 'black')
    fade.addColorStop(1, 'transparent')
    ctx.fillStyle = fade
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillRect(-1024, -1024, 2048, 2048)
  })
  plane(
    21,
    21,
    0,
    0,
    0,
    new T.MeshBasicMaterial({ map: grid, transparent: true, opacity: 0.192, depthWrite: false }),
  )
  plane(
    34,
    34,
    0,
    0,
    0.001,
    new T.ShadowMaterial({ opacity: 0.073, color: 0x1b2f46, depthWrite: false }),
  ).receiveShadow = true
  const shade = drawTexture(256, 256, (ctx) => {
    const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
    grad.addColorStop(0, '#112239')
    grad.addColorStop(0.45, 'rgba(26,45,65,.59)')
    grad.addColorStop(1, 'rgba(26,45,65,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 256)
  })
  function shadow(w, h, x, z, opacity) {
    return plane(
      w,
      h,
      x,
      z,
      0.007,
      new T.MeshBasicMaterial({ map: shade, transparent: true, opacity, depthWrite: false }),
    )
  }
  const belly = shadow(6.6, 3.6, -0.14, 0, 0.34)
  const tail = shadow(5.7, 1.72, 3.71, 0, 0.12)
  const skids = [-1.01, 1.01].map((z) => shadow(4.8, 0.347, 0, z, 0.48))
  return function update(spread, layers) {
    base.position.y = -1.51 - spread * 1.03
    skids.forEach((s) => (s.visible = layers.skids.visible))
    belly.visible = layers.cabin.visible
    tail.visible = layers.tail.visible
    tail.position.x = 3.71 + spread * 0.73
  }
}

export function createStudio(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true })
  if (!gl) throw new Error('请开启 WebGL 2 和浏览器硬件加速后刷新。')
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  renderer.setPixelRatio(Math.min(software ? 1 : 2, devicePixelRatio))
  renderer.toneMapping = T.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  scene.environment = environment(renderer, software)
  scene.environmentIntensity = 0.76
  const key = new T.DirectionalLight(0xfff8e8, 2.04)
  key.position.set(-4, 11, 6)
  key.castShadow = true
  key.shadow.mapSize.setScalar(software ? 768 : 2048)
  Object.assign(key.shadow.camera, { left: -6, right: 7, bottom: -6, top: 6, near: 0.5, far: 30 })
  key.shadow.bias = -0.00021
  key.shadow.normalBias = 0.012
  const rim = new T.DirectionalLight(0xd7edff, 1.41)
  rim.position.set(2, 4, -6)
  scene.add(key, rim, new T.HemisphereLight(0xe8f2ff, 0xa7b5ca, 0.62))
  const updateFloor = floor(scene)
  const model = createHelicopter({ serial: decal('K–04', '#162631'), wordmark: decal('KITE  / /', '#142131') })
  scene.add(model.root)
  const camera = new T.PerspectiveCamera(21, 1, 0.035, 120)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 0.85
  controls.maxDistance = 44
  controls.zoomToCursor = true
  controls.enableDamping = !software
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  function frame(mode) {
    const close = mode === 'rotor',
      explode = mode === 'explode'
    const target = close ? new T.Vector3(0, 1.93, 0) : new T.Vector3(0.013, explode ? 0.68 : 0.55, 0)
    const direction = close ? new T.Vector3(-0.53, 0.36, 1) : new T.Vector3(-0.607, explode ? 0.254 : 0.317, 1)
    const height = close
      ? Math.max(2.05, 3 / camera.aspect)
      : Math.max(explode ? 10.63 : 6.32, 11.28 / camera.aspect)
    controls.target.copy(target)
    camera.position
      .copy(direction)
      .setLength(height / (2 * Math.tan((camera.fov * Math.PI) / 360)))
      .add(target)
    controls.update()
  }
  function draw(pose, moving) {
    // Software rasterization can be slow during playback. Restore full resolution at rest.
    if (software) {
      const ratio = moving ? 0.65 : 1
      if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    }
    model.update(pose)
    updateFloor(pose.spread, model.layers)
    controls.update()
    renderer.render(scene, camera)
  }
  return { camera, controls, model, resize, frame, draw, software }
}
