import * as T from 'three'
import { stadium } from './stadium.mjs'
import { Lights } from './show.mjs'
import { stage } from './stage.mjs'
import { audience } from './people.mjs'
import { views, jump, place, advance, clamp, TAU } from './navigation.mjs'

const $ = (id) => document.getElementById(id)
const canvas = $('world'),
  loading = $('loading'),
  instructions = $('instructions')
const player = {},
  keys = new Set()
const stick = { x: 0, y: 0 }
const camera = new T.PerspectiveCamera(58, 1, 0.16, 720)
let render,
  zoom = 1,
  messageTimer,
  doCapture = false
const time = { value: 0 },
  resolution = { value: 0 }
let ratio = Math.min(1.65, devicePixelRatio)
const scene = new T.Scene()
const music = new Audio()
music.loop = true
music.preload = 'none'
music.src = AUDIO_URL
music.volume = 0.68

function say(text) {
  clearTimeout(messageTimer)
  $('toast').textContent = text
  $('toast').style.opacity = 1
  messageTimer = setTimeout(() => ($('toast').style.opacity = 0), 1500)
}

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas
  render.setPixelRatio(ratio)
  render.setSize(w, h, false)
  resolution.value = canvas.height
  camera.aspect = w / h
  const base = player.aerial ? 1.46 : 0.998
  const width = player.aerial ? 1.84 : 1.88
  const span = clamp(width / camera.aspect, base, player.aerial ? 2.35 : 2.57)
  camera.fov = (2 * Math.atan((0.5 * span) / zoom) * 180) / Math.PI
  camera.updateProjectionMatrix()
}

function minimap() {
  const ctx = $('map').firstElementChild.getContext('2d')
  ctx.setTransform(1.28, 0, 0, 1.28, 160, 160)
  ctx.clearRect(-125, -125, 250, 250)
  const oval = (w, h, stroke, color) => {
    ctx.beginPath()
    ctx.ellipse(0, 0, w, h, 0, 0, TAU)
    ctx.strokeStyle = color
    ctx.lineWidth = stroke
    ctx.stroke()
  }
  oval(109, 109, 1.7, '#f4dafa72')
  for (let i = 0; i < 30; i++) {
    const a = (TAU * i) / 30,
      b = (TAU * (i + 0.84)) / 30
    ctx.beginPath()
    ctx.arc(0, 0, 102, a, b)
    ctx.ellipse(0, 0, 66, 90, 0, b, a, true)
    ctx.closePath()
    ctx.fillStyle = '#ded4ee4c'
    ctx.fill()
  }
  oval(59, 85, 2, '#eee1ff75')
  ctx.fillStyle = '#d5c3f622'
  ctx.fillRect(-35, -36, 70, 92)
  ctx.strokeStyle = '#f6ddff4d'
  ctx.lineWidth = 1.45
  ctx.strokeRect(-35, -36, 70, 92)
  ctx.clearRect(-35, 4, 70, 3)
  ctx.clearRect(-2, -36, 4, 92)
  ctx.fillStyle = '#ff468e'
  ctx.shadowColor = '#ff147a'
  ctx.shadowBlur = 16
  ctx.fillRect(-38, -60, 76, 13)
  ctx.fillRect(-12, -52, 24, 10)
  ctx.save()
  ctx.translate(clamp(player.x, -104, 104), clamp(player.z, -102, 102))
  ctx.rotate(-player.yaw)
  ctx.shadowBlur = 0
  const fill = ctx.createLinearGradient(0, 0, 0, -48)
  fill.addColorStop(0, '#ff3784e6')
  fill.addColorStop(1, '#ff62ae00')
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(-33, -48)
  ctx.lineTo(33, -48)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, -16)
  ctx.lineTo(12, 12)
  ctx.lineTo(0, 7)
  ctx.lineTo(-12, 12)
  ctx.closePath()
  ctx.shadowColor = '#ff147a'
  ctx.shadowBlur = 14
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.restore()
  ctx.shadowBlur = 0
}

function menu(open) {
  $('places').hidden = !open
  $('views').setAttribute('aria-expanded', String(open))
}

function teleport(i, announce = true) {
  place(player, views[i])
  zoom = 1
  resize()
  document.body.classList.toggle('aerial', player.aerial)
  ;[...$('places').children].forEach((button, id) => button.classList.toggle('active', id === i))
  menu(false)
  if (announce) say(player.name)
}

function controls() {
  const reset = () => {
    keys.clear()
    stick.x = stick.y = 0
    $('joystick').firstElementChild.style.transform = ''
  }
  window.addEventListener('blur', reset)
  document.addEventListener('visibilitychange', () => {
    reset()
    if (document.hidden) music.pause()
  })
  document.addEventListener('keydown', (e) => {
    if (instructions.open || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'Escape') menu(false)
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) jump(player)
    }
    if (e.code === 'KeyH' && !e.repeat) $('hud').hidden = !$('hud').hidden
    if (/^Digit[1-4]$/.test(e.code) && !e.repeat) teleport(Number(e.code.slice(-1)) - 1)
    keys.add(e.code)
  })
  document.addEventListener('keyup', (e) => keys.delete(e.code))
  const drag = (target, start, move, end) => {
    let active = null
    target.addEventListener('pointerdown', (e) => {
      if (active !== null || e.button !== 0) return
      active = e.pointerId
      target.setPointerCapture(active)
      start(e)
    })
    target.addEventListener('pointermove', (e) => {
      if (e.pointerId === active) move(e)
    })
    target.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId !== active) return
      active = null
      end()
    })
  }
  let x, y
  drag(
    canvas,
    (e) => {
      menu(false)
      x = e.clientX
      y = e.clientY
    },
    (e) => {
      const scale = 1.95 / (Math.max(430, Math.min(innerWidth, innerHeight * 1.65)) * zoom)
      player.yaw -= (e.clientX - x) * scale
      player.pitch = clamp(player.pitch - (e.clientY - y) * scale, -1.52, player.aerial ? 0.08 : 1.425)
      x = e.clientX
      y = e.clientY
    },
    () => {},
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.78, 2.75)
      resize()
    },
    { passive: false },
  )
  const joystick = $('joystick')
  const steer = (e) => {
    const r = joystick.getBoundingClientRect()
    const a = e.clientX - r.left - r.width / 2,
      b = e.clientY - r.top - r.height / 2
    const dist = Math.max(36, Math.hypot(a, b))
    stick.x = a / dist
    stick.y = -b / dist
    joystick.firstElementChild.style.transform = 'translate(' + stick.x * 33 + 'px,' + -stick.y * 33 + 'px)'
  }
  drag(joystick, steer, steer, reset)
  $('hop').addEventListener('pointerdown', () => jump(player))
  for (const [i, v] of views.entries()) {
    const btn = document.createElement('button')
    btn.innerHTML = '<svg><use href="#' + v.icon + '"/></svg>' + v.name + '<span>' + (i + 1) + '</span>'
    btn.onclick = () => teleport(i)
    $('places').append(btn)
  }
  $('map').onclick = $('views').onclick = () => menu($('places').hidden)
  $('help').onclick = () => {
    reset()
    menu(false)
    instructions.showModal()
  }
  $('close').onclick = () => instructions.close()
  instructions.addEventListener('click', (e) => {
    const rect = instructions.getBoundingClientRect()
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      instructions.close()
  })
  function button(id, label, icon) {
    $(id)
      .querySelector('use')
      .setAttribute('href', '#' + icon)
    $(id).setAttribute('aria-label', label)
  }
  for (const event of ['play', 'pause'])
    music.addEventListener(event, () => {
      button('audio', music.paused ? '开启音乐' : '暂停音乐', music.paused ? 'muted' : 'speaker')
      $('audio').setAttribute('aria-pressed', String(!music.paused))
    })
  $('audio').onclick = () => {
    if (music.paused) music.play().catch(() => say('音乐加载失败，请重试'))
    else music.pause()
  }
  $('capture').onclick = () => {
    doCapture = true
  }
  if (!document.fullscreenEnabled) $('full').hidden = true
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      say('当前浏览器不支持全屏')
    }
  }
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) button('full', '退出全屏', 'shrink')
    else button('full', '全屏观看', 'expand')
  })
  window.addEventListener('resize', resize)
}

function photograph() {
  doCapture = false
  canvas.toBlob((blob) => {
    if (!blob) return say('照片保存失败')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = '宝安体育场-' + Date.now() + '.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    say('已拍照')
  })
}

async function start() {
  render = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  controls()
  teleport(0, false)
  const lights = new Lights()
  const texture = await new T.TextureLoader().loadAsync(SCREEN_URL)
  texture.anisotropy = 4
  stadium(scene, lights, time)
  stage(scene, lights, time, texture)
  const updatePeople = audience(scene, lights, time, texture)
  lights.finish(scene, time, resolution)
  let last = 0,
    frames = 0,
    accumulated = 0,
    previousMap
  const down = (...codes) => Number(codes.some((code) => keys.has(code)))
  const animate = (now) => {
    const dt = last ? Math.min((now - last) * 0.001, 0.2) : 0
    last = now
    time.value = music.paused ? time.value + dt : music.currentTime
    const forward = stick.y + down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')
    const right = stick.x + down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')
    const run = down('ShiftLeft', 'ShiftRight') || Math.hypot(stick.x, stick.y) > 0.93
    advance(player, right, forward, run, dt)
    camera.position.set(player.x, player.y + (player.aerial ? 0 : 2.02 + player.bob), player.z)
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    updatePeople(camera)
    render.render(scene, camera)
    const coords = [player.x, player.z, player.yaw].map((v) => v.toFixed(3)).join()
    if (coords !== previousMap) {
      minimap()
      previousMap = coords
    }
    if (doCapture) photograph()
    if (!frames) {
      loading.style.opacity = 0
      setTimeout(() => loading.remove(), 350)
    }
    if (++frames > 6) accumulated += dt
    if (frames === 36) {
      if (accumulated > 1.16 && ratio > 0.8) {
        ratio = Math.max(0.8, ratio * 0.78)
        resize()
      }
      frames = 6
      accumulated = 0
    }
    requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}

start().catch((error) => {
  loading.textContent = '无法启动三维场景，请启用 WebGL 2 和硬件加速后刷新。'
  console.error(error)
})
