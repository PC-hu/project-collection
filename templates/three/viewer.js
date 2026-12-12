import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createViewer, frameObject } from '@collection/three-kit'
import { createModel } from './model.js'

const el = id => document.getElementById(id)
const canvas = el('stage')
const views = [...document.querySelectorAll('[data-view]')]
const angles = [[32, 26], [0, 0], [0, 90]]
const mark = index => views.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)))

function failed(error) {
  console.warn(error)
  document.querySelector('footer').hidden = true
  el('status').hidden = false
  el('status').textContent = '三维模型未能加载。请检查浏览器是否支持 WebGL 2。'
}

function start() {
  const viewer = createViewer(canvas, {
    spinButton: el('spin'),
    orbit: { enableDamping: true, dampingFactor: 0.12, autoRotateSpeed: 1.3 },
    onInteract: () => mark(-1),
    onSpin: active => { if (active) mark(-1) },
    onReady() {
      el('status').hidden = true
      document.querySelector('footer').hidden = false
    },
    onError: failed,
  })
  const { scene, renderer, camera, controls } = viewer
  const room = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room).texture
  room.dispose()
  pmrem.dispose()
  const key = new T.DirectionalLight(0xfff6e7, 2.2)
  key.position.set(4, 6, 3)
  const model = createModel()
  scene.add(key, model.object)
  el('caption').textContent = model.caption
  model.mount?.(el('options'), viewer.redraw)

  let home
  function resize() {
    viewer.resize()
    const previous = home
    home = frameObject(camera, model.object, innerHeight < 520 ? 1.85 : 1.46)
    controls.minDistance = home.distance * 0.35
    controls.maxDistance = home.distance * 3
    camera.setViewOffset(innerWidth, innerHeight, 0, Math.min(26, innerHeight * 0.035), innerWidth, innerHeight)
    if (previous) {
      camera.position.sub(controls.target).multiplyScalar(home.distance / previous.distance).add(controls.target)
      controls.update()
    }
  }
  function select(index, duration = 450) {
    const [yaw, pitch] = angles[index]
    viewer.setView({ ...home, yaw, pitch }, duration)
    mark(index)
  }
  views.forEach((button, i) => button.onclick = () => select(i))
  el('reset').onclick = () => select(0)
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', event => {
    if (event.target.tagName === 'INPUT' || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.key === 'Home') select(0)
    if (/^[123]$/.test(event.key)) select(Number(event.key) - 1)
  })
  resize()
  select(0, 0)
}

try { start() } catch (error) { failed(error) }
