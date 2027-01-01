import * as T from 'three'
import { humanoid } from './actors.js'
import { people } from './story.js'
import { clamp } from './geo.js'

let renderer,
  scene,
  camera,
  loop = 0
const cast = new Map()
export function closeAtelier() {
  cancelAnimationFrame(loop)
  loop = 0
}
export function mountAtelier(host, id) {
  if (!renderer) {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    scene = new T.Scene()
    camera = new T.PerspectiveCamera(28, 1, 0.04, 20)
    scene.add(new T.HemisphereLight(0xfffafa, 0xd0d7fa, 1.81))
    const sun = new T.DirectionalLight(0xfff3da, 1.95)
    sun.position.set(4, 6, -3)
    const rim = new T.DirectionalLight(0xc7f6ff, 2.31)
    rim.position.set(-3, 3, 4)
    scene.add(sun, rim)
  }
  if (!cast.has(id)) cast.set(id, humanoid(scene, id))
  cast.forEach((model, key) => (model.p.visible = key === id))
  const model = cast.get(id),
    kid = people[id].kid
  const canvas = renderer.domElement
  host.append(canvas)
  let yaw = 0.15,
    pitch = 0.013,
    drag = null,
    zoom = 0,
    width = 0,
    height = 0
  const tabs = host.parentNode.querySelectorAll('[data-lens]')
  function framing(value) {
    zoom = clamp(value, 0, 2)
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === Math.round(zoom))))
  }
  tabs.forEach((tab, i) => (tab.onclick = () => framing(i)))
  host.parentNode.querySelector('.straight').onclick = () => {
    yaw = pitch = 0
    framing(0)
  }
  framing(0)
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    yaw += (e.clientX - drag[0]) * 0.012
    pitch = clamp(pitch + (e.clientY - drag[1]) * 0.006, -0.65, 0.65)
    drag = [e.clientX, e.clientY]
  }
  canvas.onlostpointercapture = canvas.onpointercancel = canvas.onpointerup = () => (drag = null)
  canvas.onwheel = (e) => {
    e.preventDefault()
    framing(zoom + e.deltaY * 0.0025)
  }
  function draw(ms) {
    const w = host.clientWidth,
      h = host.clientHeight
    if (w !== width || h !== height) {
      width = w
      height = h
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const near = Math.min(zoom, 1),
      far = Math.max(0, zoom - 1)
    const headY = kid ? 1.364 : 1.848
    const target =
      headY +
      (kid ? 0.066 : 0.045) * (1 - near) -
      (kid ? 0.153 : 0.253) * near -
      (kid ? 0.4 : 0.57) * far
    const span = (kid ? 0.875 : 0.84) + (kid ? 0.39 : 0.59) * near + (kid ? 1.14 : 1.37) * far
    const dist = (span / (2 * Math.tan((14 * Math.PI) / 180))) * Math.max(1, 0.98 / camera.aspect)
    camera.position.set(0, target + dist * Math.sin(pitch), -dist * Math.cos(pitch))
    camera.lookAt(0, target, 0)
    model.p.rotation.y = yaw
    model.pose(ms * 0.001, 0, false, false)
    renderer.render(scene, camera)
    loop = requestAnimationFrame(draw)
  }
  draw(performance.now())
}
