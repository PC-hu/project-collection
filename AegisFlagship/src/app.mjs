import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { makeShip } from './ship.mjs'

const byId = id => document.getElementById(id)
const stage = byId('stage'), canvas = byId('viewport')
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(34, 1, .1, 260)
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7))
renderer.setClearColor(0x000000, 0)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.2
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

const room = new RoomEnvironment()
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(room, .035, .1, 100, { size: 64 }).texture
room.dispose()
pmrem.dispose()
scene.environmentIntensity = .54

scene.add(new THREE.HemisphereLight(0xd4e7f8, 0x172a3c, 1.4))
const keyLight = new THREE.DirectionalLight(0xffe4c1, 3.5)
keyLight.position.set(8, 18, 11)
keyLight.castShadow = true
keyLight.shadow.mapSize.set(2048, 2048)
keyLight.shadow.camera.left = -17
keyLight.shadow.camera.right = 17
keyLight.shadow.camera.top = 15
keyLight.shadow.camera.bottom = -15
keyLight.shadow.normalBias = .025
keyLight.shadow.bias = -.00012
scene.add(keyLight)
const fill = new THREE.DirectionalLight(0x93c5ed, 2.4)
fill.position.set(-12, 8, -15)
scene.add(fill)
const lowLight = new THREE.DirectionalLight(0x375b7e, 1.05)
lowLight.position.set(-5, -8, 10)
scene.add(lowLight)
const horizonLight = new THREE.PointLight(0xf3c99b, 150, 40, 2)
horizonLight.position.set(10, 9, -8)
scene.add(horizonLight)

const ship = makeShip()
scene.add(ship)
ship.traverse(object => {
  if (object.isMesh) {
    object.castShadow = true
    object.receiveShadow = true
    if (!object.userData.solidMaterial) object.userData.solidMaterial = object.material
  }
})

const controls = new OrbitControls(camera, canvas)
controls.enableDamping = true
controls.dampingFactor = .075
controls.rotateSpeed = .75
controls.zoomSpeed = .82
controls.panSpeed = .72
controls.minDistance = 12
controls.maxDistance = 92
controls.target.set(-1.2, 1.15, 0)
camera.position.set(22, 15, 24)
camera.lookAt(controls.target)

let wire = false
let auto = false
let tween = null
let loopActive = false
let width = 1, height = 1
const wireMaterial = new THREE.MeshBasicMaterial({ color: 0x77c6dc, wireframe: true, transparent: true, opacity: .78 })
const presets = {
  overview: { target: [-1.2, 1.15, 0], offset: [23.2, 13.8, 24.5] },
  top: { target: [-2.3, 1.1, 0], offset: [4.5, 34, 10] },
  prow: { target: [8.9, .25, 0], offset: [12.8, 6.8, 14.3] },
}

function render() { renderer.render(scene, camera) }

function setAuto(value) {
  auto = value
  controls.autoRotate = value
  controls.autoRotateSpeed = .55
  byId('spin').setAttribute('aria-pressed', String(value))
  if (value) startLoop()
  render()
}

function startLoop() {
  if (loopActive) return
  loopActive = true
  requestAnimationFrame(tick)
}

function tick(now) {
  if (tween) {
    const progress = Math.min(1, (now - tween.start) / tween.duration)
    const eased = progress * progress * (3 - 2 * progress)
    camera.position.lerpVectors(tween.fromPosition, tween.toPosition, eased)
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased)
    controls.update()
    if (progress === 1) tween = null
  }
  if (auto) controls.update()
  if (tween || auto) requestAnimationFrame(tick)
  else loopActive = false
}

function moveTo(name, animate = true) {
  const view = presets[name]
  if (!view) return
  const target = new THREE.Vector3(...view.target)
  const offset = new THREE.Vector3(...view.offset)
  const tall = width / height < .82
  if (tall && name === 'overview') offset.set(28, 20, 24)
  const end = target.clone().add(offset)
  if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    tween = null
    controls.target.copy(target)
    camera.position.copy(end)
    camera.lookAt(target)
    controls.update()
    render()
  } else {
    tween = {
      fromPosition: camera.position.clone(), toPosition: end,
      fromTarget: controls.target.clone(), toTarget: target,
      start: performance.now(), duration: 720,
    }
    startLoop()
  }
  document.querySelectorAll('.view').forEach(button => {
    const active = button.dataset.view === name
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  })
}

function resize() {
  const rect = stage.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  width = rect.width
  height = rect.height
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height, false)
  render()
}

function toggleWire(value) {
  wire = value
  ship.traverse(object => {
    if (object.isMesh) object.material = wire ? wireMaterial : object.userData.solidMaterial
  })
  byId('solidMode').setAttribute('aria-pressed', String(!wire))
  byId('wireMode').setAttribute('aria-pressed', String(wire))
  render()
}

function zoom(factor) {
  const offset = camera.position.clone().sub(controls.target)
  offset.multiplyScalar(factor)
  const distance = THREE.MathUtils.clamp(offset.length(), controls.minDistance, controls.maxDistance)
  camera.position.copy(controls.target).add(offset.setLength(distance))
  controls.update()
  render()
}

controls.addEventListener('change', render)
controls.addEventListener('start', () => {
  tween = null
  if (auto) setAuto(false)
})

document.querySelectorAll('.view').forEach(button => button.addEventListener('click', () => moveTo(button.dataset.view)))
byId('solidMode').addEventListener('click', () => toggleWire(false))
byId('wireMode').addEventListener('click', () => toggleWire(true))
byId('zoomIn').addEventListener('click', () => zoom(.82))
byId('zoomOut').addEventListener('click', () => zoom(1.22))
byId('fit').addEventListener('click', () => { setAuto(false); moveTo('overview') })
byId('spin').addEventListener('click', () => setAuto(!auto))
byId('full').hidden = !document.fullscreenEnabled
byId('full').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { byId('full').title = '当前浏览器未允许全屏' }
})
document.addEventListener('fullscreenchange', () => {
  byId('full').setAttribute('aria-label', document.fullscreenElement ? '退出全屏' : '全屏')
})

const dialog = byId('details')
byId('detailsOpen').addEventListener('click', () => dialog.showModal())
byId('detailsClose').addEventListener('click', () => dialog.close())
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const bounds = dialog.getBoundingClientRect()
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close()
})

canvas.addEventListener('keydown', event => {
  if (event.key === '+' || event.key === '=') zoom(.86)
  else if (event.key === '-') zoom(1.16)
  else if (event.key === 'Home') moveTo('overview')
  else return
  event.preventDefault()
})

async function downloadModel() {
  const button = byId('detailsOpen')
  button.disabled = true
  button.textContent = '正在导出模型…'
  try {
    const data = await new GLTFExporter().parseAsync(ship, { binary: true, onlyVisible: true })
    const url = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' }))
    const link = document.createElement('a')
    link.href = url
    link.download = '天穹级-深空旗舰.glb'
    link.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error('模型导出失败', error)
    button.textContent = '导出失败，请重试'
    window.setTimeout(() => { button.innerHTML = '舰船资料 <span aria-hidden="true">↗</span>'; button.disabled = false }, 1800)
    return
  }
  button.innerHTML = '舰船资料 <span aria-hidden="true">↗</span>'
  button.disabled = false
}

// Expose a direct export in the dossier without adding another control to the viewing canvas.
const exportButton = document.createElement('button')
exportButton.className = 'export-button'
exportButton.type = 'button'
exportButton.textContent = '下载三维模型 GLB ↓'
exportButton.addEventListener('click', downloadModel)
dialog.append(exportButton)

new ResizeObserver(resize).observe(stage)
document.addEventListener('visibilitychange', () => { if (!document.hidden) render() })
resize()
moveTo('overview', false)
byId('loading').hidden = true
stage.dataset.state = 'ready'
render()
