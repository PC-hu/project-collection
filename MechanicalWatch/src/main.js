import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  createIcons,
  Cog,
  Clock,
  Layers,
  Plus,
  Minus,
  Scan,
  Eye,
  EyeOff,
  Pause,
  Play,
  Info,
  Maximize,
  RotateCw,
  StepForward,
  X,
  Pencil,
  Focus,
} from 'lucide'
import { Calibre, TAU } from './calibre.js'
import { studio } from './finish.js'
import { setCompact } from './metal.js'
import { movement, names } from './model.js'

const $ = (s) => document.querySelector(s)
const icons = {
  Cog,
  Clock,
  Layers,
  Plus,
  Minus,
  Scan,
  Eye,
  EyeOff,
  Pause,
  Play,
  Info,
  Maximize,
  RotateCw,
  StepForward,
  X,
  Pencil,
  Focus,
}
createIcons({ icons })
const canvas = $('#stage')
const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
if (!gl) {
  $('#spec').textContent = '三维机芯需要 WebGL 2，请开启浏览器硬件加速后重试。'
  throw Error('WebGL 2 unavailable')
}
const extension = gl.getExtension('WEBGL_debug_renderer_info')
const software =
  extension && /swiftshader|llvmpipe|software/i.test(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL))
setCompact(software)
const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.98
const scene = new T.Scene()
studio(scene, renderer)
if (software) {
  const key = scene.children[0]
  key.shadow.mapSize.set(768, 768)
  renderer.shadowMap.type = T.BasicShadowMap
}
const camera = new T.PerspectiveCamera(30, 1, 0.3, 500)
const controls = new OrbitControls(camera, canvas)
controls.minDistance = 12
controls.maxDistance = 210
controls.enableDamping = !software
const model = movement(scene)
const watch = new Calibre()
let mode = 'open',
  spread = 0,
  speed = 1,
  playing = true,
  last = performance.now()
let dirty = true,
  setting = false,
  settingLag = 0,
  windingLag = 0,
  crownTurns = 0
const invalidate = () => {
  dirty = true
}
controls.addEventListener('change', () => {
  $('#label').hidden = true
  invalidate()
})
function reset() {
  $('#loupe').classList.remove('active')
  controls.target.set(0, 0, 0)
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const pad = h === innerHeight ? Math.max(165, h * 0.19) : 15
  const distance = Math.max((66 * h) / Math.max(180, h - pad), (77 * h) / w)
  const direction = mode === 'explode' ? [0.28, -0.91, 0.53] : mode === 'dial' ? [0, 0, 1] : [0.19, -0.29, 1]
  camera.position.set(...direction).setLength(distance * (mode === 'explode' ? 1.55 : 1))
  controls.update()
  $('#label').hidden = true
  invalidate()
}
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  renderer.setPixelRatio(Math.min(software ? 1 : 2, devicePixelRatio))
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  reset()
}
window.addEventListener('resize', resize)
resize()
function play(value) {
  playing = value
  $('#play').innerHTML = '<i data-lucide="' + (value ? 'pause' : 'play') + '"></i>'
  $('#play').ariaLabel = value ? '暂停' : '继续'
  createIcons({ icons })
  invalidate()
}
$('#play').onclick = () => play(!playing)
$('#step').onclick = () => {
  play(false)
  watch.step()
}
$('#wind').onclick = () => {
  windingLag += watch.wind()
  if (setting) adjust(false)
  invalidate()
}
function adjust(open) {
  setting = open
  $('#adjust').hidden = !open
  $('#set').setAttribute('aria-expanded', String(open))
  invalidate()
}
$('#set').onclick = () => adjust(!setting)
$('#done').onclick = () => adjust(false)
for (const button of document.querySelectorAll('[data-min]'))
  button.onclick = () => {
    const minutes = Number(button.dataset.min)
    watch.setMinutes(minutes)
    settingLag += minutes * 60
    crownTurns += minutes / 15
    invalidate()
  }
$('#info').onclick = () => $('dialog').showModal()
if (document.fullscreenEnabled) {
  $('#screen').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
} else $('#screen').remove()
$('#reset').onclick = reset
function bridges(show) {
  model.bridge.visible = show
  $('#hide').classList.toggle('active', !show)
  $('#hide').title = $('#hide').ariaLabel = show ? '隐藏夹板' : '显示夹板'
  $('#hide').innerHTML = '<i data-lucide="' + (show ? 'eye' : 'eye-off') + '"></i>'
  createIcons({ icons })
  invalidate()
}
$('#hide').onclick = () => bridges(!model.bridge.visible)
$('#loupe').onclick = () => {
  if ($('#loupe').classList.contains('active')) {
    reset()
    return
  }
  $('[data-mode=open]').click()
  $('#loupe').classList.add('active')
  controls.target.set(-7.6, -4.45, 0.4)
  camera.position.set(-7.6, -5, Math.max(29.5, 26 / camera.aspect))
  controls.update()
  invalidate()
}
for (const [id, factor] of [
  ['in', 0.76],
  ['out', 1.31],
]) {
  $('#' + id).onclick = () => {
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
    controls.update()
  }
}
function choose(attribute, fn) {
  const buttons = document.querySelectorAll('[data-' + attribute + ']')
  for (const b of buttons)
    b.onclick = () => {
      for (const item of buttons) item.classList.toggle('active', item === b)
      fn(b.dataset[attribute])
      invalidate()
    }
}
choose('speed', (value) => (speed = Number(value)))
choose('mode', (value) => {
  mode = value
  model.face.visible = mode === 'dial'
  $('#hide').disabled = mode === 'dial'
  reset()
})
model.face.visible = false
const pick = new T.Raycaster()
const specs = {
  drum: '84 齿 · 满链 6 圈',
  center: '80 齿 / 14 叶 · 1 圈/时',
  third: '75 齿 / 10 叶 · 8 圈/时',
  fourth: '80 齿 / 10 叶 · 1 圈/分',
  escape: '15 齿 / 8 叶 · 每拍 12°',
  balance: '2.5 Hz · 每小时 18,000 拍',
  lever: '交替锁止与释放擒纵轮',
  minute: '36 齿 / 10 叶 · 3 小时一圈',
  ratchet: '64 齿 · 驱动发条芯轴',
  winding: '52 齿 · 传递表冠转矩',
  crown: '旋转为发条储能',
  hour: '40 齿 · 12 小时一圈',
  cannon: '12 叶 · 1 小时一圈',
  seconds: '与四轮同轴 · 每拍 1.2°',
  setter: '28 齿 · 经跨轮带动分轮',
}
let origin
canvas.addEventListener('pointerdown', (e) => {
  origin = [e.clientX, e.clientY]
  $('#label').hidden = true
  adjust(false)
})
canvas.addEventListener('pointerup', (e) => {
  if (!origin || Math.hypot(e.clientX - origin[0], e.clientY - origin[1]) > 5) return
  const rect = canvas.getBoundingClientRect()
  pick.setFromCamera(
    { x: ((e.clientX - rect.x) * 2) / rect.width - 1, y: 1 - ((e.clientY - rect.y) * 2) / rect.height },
    camera,
  )
  const objects = []
  model.root.traverseVisible((o) => {
    if (o.isMesh) objects.push(o)
  })
  let obj = pick.intersectObjects(objects, false)[0]?.object
  while (obj && !obj.userData.part) obj = obj.parent
  if (!obj) return
  const label = $('#label'),
    part = obj.userData.part
  label.textContent = names[part]
  if (specs[part]) {
    const span = document.createElement('span')
    span.textContent = specs[part]
    label.append(span)
  }
  label.hidden = false
  label.style.left = Math.min(innerWidth - 110, Math.max(110, e.clientX)) + 'px'
  label.style.top = Math.max(90, e.clientY - 16) + 'px'
})
const pad = (n) => String(n).padStart(2, '0')
function display(selector, value) {
  const node = $(selector)
  if (node.textContent !== value) node.textContent = value
}
function reduceLag(value, delta) {
  return Math.abs(value) < 0.01 ? 0 : value * Math.exp(-Math.min(0.05, delta) * 9)
}
let fence
function frame(now) {
  requestAnimationFrame(frame)
  const delta = Math.max(0, (now - last) / 1000)
  last = now
  if (playing && watch.stock) {
    watch.advance(delta * speed)
    invalidate()
  }
  const target = mode === 'explode' ? 4.8 : 0
  if (spread !== target) {
    spread = target + reduceLag(spread - target, delta)
    invalidate()
  }
  if (windingLag || settingLag) {
    windingLag = reduceLag(windingLag, delta)
    settingLag = reduceLag(settingLag, delta)
    invalidate()
  }
  controls.update()
  const close = controls.getDistance() < 74 || controls.target.length() > 2
  document.body.classList.toggle('close', close)
  if (!dirty) return
  const state = watch.sample(windingLag, settingLag)
  const t = Math.floor(((state.time % 43200) + 43200) % 43200)
  display('time', [Math.floor(t / 3600) || 12, Math.floor(t / 60) % 60, t % 60].map(pad).join(':'))
  display('#status', !watch.stock ? '待上链' : playing ? '运行中' : '已暂停')
  display('#hours', (36 * state.reserve).toFixed(1) + ' h')
  $('#charge').style.width = (state.reserve * 100).toFixed(2) + '%'
  $('#wind').disabled = state.reserve === 1
  // Do not queue stale 3D frames on software renderers. The clock still advances.
  if (fence) {
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) return
    gl.deleteSync(fence)
  }
  model.update(state, spread, setting, (crownTurns - settingLag / 900) * TAU)
  renderer.render(scene, camera)
  if (software) fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  dirty = false
}
requestAnimationFrame(frame)
