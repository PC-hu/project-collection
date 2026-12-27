import { MathUtils, PerspectiveCamera, Vector3, Spherical } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// Target, azimuth, elevation, and required height and width in model space.
export const views = {
  whole: [[0, 6.16, 0.96], -35, 2.2, 15.8, 12.8],
  face: [[0.52, 11.18, 2.67], -28, -8, 4.4, 3.4],
  mask: [[0.66, 6.95, 5.97], -23, 4, 4.92, 3.9],
  wings: [[-1.74, 8.52, -0.89], -119, 5, 9.65, 7.8],
  plinth: [[-2.01, 3.17, 2.54], -23, 4.5, 8.35, 6.5],
}

export function framing(id, width, height) {
  const [target, yaw, elevation, h, w] = views[id]
  const narrow = width <= 890 && height > 540
  const portrait = height > width
  const overhead = portrait ? 65 : 0
  const footer = narrow ? 112 : height <= 540 ? 53 : 69
  const visible = Math.max(1, height - footer - overhead)
  const compact = id === 'whole' && width / height < 0.69
  const scale = Math.max((h * height) / visible, ((compact ? 10.86 : w) * height) / width)
  return {
    center: new Vector3(...target),
    offset: new Spherical(
      scale / (2 * Math.tan(MathUtils.degToRad(13))),
      MathUtils.degToRad(90 - elevation),
      MathUtils.degToRad(compact ? -21 : yaw),
    ),
    shift: (footer - overhead) / 2,
  }
}

export function orbit(canvas, { renderer, scene, detail }, onStop) {
  const camera = new PerspectiveCamera(26, 1, 0.045, 160)
  const controls = new OrbitControls(camera, canvas)
  controls.dampingFactor = 0.15
  controls.rotateSpeed = 0.61
  controls.zoomToCursor = true
  controls.minDistance = 2
  controls.cursor.set(0, 6, 1)
  controls.maxTargetRadius = 8.8
  controls.maxPolarAngle = Math.PI * 0.61
  controls.minPolarAngle = Math.PI * 0.08
  controls.autoRotateSpeed = 0.9
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let transition
  let frame
  let lastTime
  let current = 'whole'
  let viewport = ''
  let interacting = false
  let timer

  function invalidate() {
    if (!frame) frame = requestAnimationFrame(draw)
  }

  function draw(now) {
    const dt = Math.min(0.09, (now - (lastTime || now)) / 1000)
    lastTime = now
    if (transition) {
      const { from, to, origin, center, start, duration } = transition
      const t = MathUtils.smootherstep(now - start, 0, duration)
      const next = new Spherical(
        MathUtils.lerp(from.radius, to.radius, t),
        MathUtils.lerp(from.phi, to.phi, t),
        MathUtils.lerp(from.theta, to.theta, t),
      )
      controls.target.lerpVectors(origin, center, t)
      camera.position.setFromSpherical(next).add(controls.target)
      if (t === 1) transition = null
    }
    // Limit post-drag inertia on slow devices and honor reduced motion.
    controls.dampingFactor = 1 - 0.85 ** Math.max(1, dt * 60)
    const continued = controls.update(dt)
    const moving = transition || controls.autoRotate || continued
    detail(Boolean(moving || interacting))
    renderer.render(scene, camera)
    frame = null
    if (moving) invalidate()
  }

  function stop() {
    controls.autoRotate = false
    transition = null
    onStop()
  }

  function glide(to, center, duration = 800) {
    stop()
    // Consume any remaining momentum before starting a preset move.
    controls.enableDamping = false
    controls.update()
    controls.enableDamping = !reduceMotion.matches
    if (!duration || reduceMotion.matches) {
      controls.target.copy(center)
      camera.position.setFromSpherical(to).add(center)
      controls.update()
      invalidate()
      return
    }
    const from = new Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta))
    transition = {
      from,
      to,
      origin: controls.target.clone(),
      center,
      start: performance.now(),
      duration,
    }
    invalidate()
  }

  function focus(id, instant = false) {
    current = id
    const { center, offset } = framing(id, canvas.clientWidth, canvas.clientHeight)
    glide(offset, center, instant ? 0 : 800)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height || viewport === `${width}x${height}`) return
    viewport = `${width}x${height}`
    const { shift, offset } = framing('whole', width, height)
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio, Math.sqrt(3400000 / (width * height))))
    renderer.setSize(width, height, false)
    camera.setViewOffset(width, height, 0, shift, width, height)
    controls.maxDistance = Math.max(65, offset.radius * 1.52)
    if (!controls.autoRotate) focus(current, true)
    invalidate()
  }

  function move(scale, yaw = 0, tilt = 0) {
    const next = new Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    next.radius = MathUtils.clamp(scale * next.radius, controls.minDistance, controls.maxDistance)
    next.theta += yaw
    next.phi += tilt
    glide(next, controls.target.clone(), 235)
  }

  function spin(value) {
    transition = null
    controls.autoRotate = value
    invalidate()
  }

  controls.addEventListener('change', invalidate)
  controls.addEventListener('start', () => {
    clearTimeout(timer)
    interacting = true
    stop()
  })
  controls.addEventListener('end', () => {
    timer = setTimeout(() => {
      interacting = false
      invalidate()
    }, 135)
  })
  new ResizeObserver(resize).observe(canvas)
  resize()
  return { focus, move, spin, invalidate }
}
