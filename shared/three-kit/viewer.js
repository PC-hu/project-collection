import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// Fit a bounding sphere, including room for rotation on narrow screens.
export function frameObject(camera, object, padding = 1.15) {
  const bounds = new T.Box3().setFromObject(object)
  if (bounds.isEmpty()) throw new Error('模型没有可取景的几何体')
  const { center, radius } = bounds.getBoundingSphere(new T.Sphere())
  const halfHeight = Math.tan(T.MathUtils.degToRad(camera.getEffectiveFOV()) / 2)
  const halfAngle = Math.atan(halfHeight * Math.min(1, camera.aspect))
  return { target: center, distance: radius * padding / Math.sin(halfAngle) }
}

export function createViewer(canvas, {
  fov = 32, near = 0.01, far = 1000, exposure = 1, orbit = {},
  spinButton, onSpin, onInteract, beforeRender, onReady, onError,
} = {}) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = exposure
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const software = !!info && /llvmpipe|swiftshader|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(fov, 1, near, far)
  camera.position.z = 5
  const controls = new OrbitControls(camera, canvas)
  Object.assign(controls, orbit)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0, last = 0, pauseTimer, restTimer, move
  let dirty = false, drawing = false, dragging = false, started = false, disposed = false

  function schedule() {
    if (started && !disposed && !drawing && !frame) frame = requestAnimationFrame(draw)
  }

  function redraw() {
    dirty = true
    schedule()
  }

  function draw(time) {
    frame = 0
    drawing = true
    let changed
    const dt = Math.min(Math.max(time - last, 0) / 1000, 0.1)
    last = time
    try {
      move?.(time)
      changed = controls.update(dt)
      if (dirty || changed) {
        dirty = false
        camera.updateMatrixWorld()
        beforeRender?.({ moving: dragging || controls.autoRotate || !!move || !!restTimer })
        renderer.render(scene, camera)
        if (canvas.dataset.viewer !== 'ready') {
          canvas.dataset.viewer = 'ready'
          onReady?.()
        }
      }
    } catch (error) {
      dispose()
      canvas.dataset.viewer = 'failed'
      if (!onError) throw error
      onError(error)
      return
    } finally {
      drawing = false
    }
    if (software && controls.autoRotate) {
      clearTimeout(pauseTimer)
      pauseTimer = setTimeout(schedule, 55)
    } else if (move || controls.autoRotate || dirty || (controls.enableDamping && changed)) {
      schedule()
    }
  }

  // The first resize starts drawing, so asynchronous models can finish loading first.
  function resize({ width = canvas.clientWidth, height = canvas.clientHeight, pixelRatio } = {}) {
    if (!width || !height) return
    const ratio = pixelRatio ?? Math.min(devicePixelRatio || 1, 2, Math.sqrt(3500000 / (width * height)))
    renderer.setDrawingBufferSize(width, height, ratio)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    started = true
    redraw()
  }

  function spin(active) {
    clearTimeout(pauseTimer)
    if (active) {
      move = null
      last = performance.now()
    }
    controls.autoRotate = active
    if (spinButton) {
      spinButton.title = active ? '暂停旋转' : '自动旋转'
      spinButton.setAttribute('aria-label', spinButton.title)
      spinButton.setAttribute('aria-pressed', String(active))
    }
    onSpin?.(active)
    redraw()
  }

  // Angles are degrees, measured from +Z (yaw) and the horizontal plane (pitch).
  function setView({ target = new T.Vector3(), distance, yaw = 0, pitch = 0, direction }, duration = 0) {
    spin(false)
    const damping = controls.enableDamping
    controls.enableDamping = false
    controls.update(0) // Discard momentum from the previous gesture.
    controls.enableDamping = damping
    const end = direction
      ? new T.Spherical().setFromVector3(direction)
      : new T.Spherical(1, T.MathUtils.degToRad(90 - pitch), T.MathUtils.degToRad(yaw))
    const origin = controls.target.clone()
    const theta = controls.getAzimuthalAngle(), phi = controls.getPolarAngle()
    const radius = controls.getDistance()
    const delta = end.theta - theta
    const shortest = Math.atan2(Math.sin(delta), Math.cos(delta))
    const start = performance.now()
    const length = reduced.matches ? 0 : duration
    move = time => {
      const t = length ? T.MathUtils.clamp((time - start) / length, 0, 1) : 1
      const s = t * t * (3 - 2 * t)
      controls.target.lerpVectors(origin, target, s)
      camera.position.setFromSphericalCoords(
        T.MathUtils.lerp(radius, distance, s), T.MathUtils.lerp(phi, end.phi, s), theta + shortest * s,
      ).add(controls.target)
      if (t === 1) move = null
      dirty = true
    }
    if (!length) {
      move(start)
      controls.update(0)
    }
    redraw()
  }

  function settle() {
    clearTimeout(restTimer)
    restTimer = setTimeout(() => { restTimer = undefined; redraw() }, software ? 310 : 140)
    redraw()
  }

  function startGesture() {
    dragging = true
    move = null
    spin(false)
    onInteract?.()
  }
  function endGesture() {
    dragging = false
    if (beforeRender) settle()
  }
  function restore() {
    renderer.shadowMap.needsUpdate = true
    redraw()
  }
  function toggle() { spin(!controls.autoRotate) }

  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(frame)
    clearTimeout(restTimer)
    clearTimeout(pauseTimer)
    controls.removeEventListener('change', redraw)
    controls.removeEventListener('start', startGesture)
    controls.removeEventListener('end', endGesture)
    canvas.removeEventListener('webglcontextrestored', restore)
    spinButton?.removeEventListener('click', toggle)
    controls.dispose()
    renderer.dispose()
    delete canvas.dataset.viewer
  }

  controls.addEventListener('change', redraw)
  controls.addEventListener('start', startGesture)
  controls.addEventListener('end', endGesture)
  canvas.addEventListener('webglcontextrestored', restore)
  spinButton?.addEventListener('click', toggle)
  return { scene, camera, renderer, controls, software, resize, redraw, setView, spin, settle, dispose }
}
