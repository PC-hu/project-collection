import { advanceFlight, beacons, emitPulse, newFlight, PULSE_RADIUS, terrainHeight } from './rules.js'
import { createFlightScene } from './scene.js'
import './flight.css'

const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown'])
const project = ({ x, z }) => [50 - z * 0.44, 80 + x * 0.43].map((v) => Math.min(96, Math.max(4, v)))

function position(marker, point) {
  const [left, top] = project(point)
  marker.style.left = left + '%'
  marker.style.top = top + '%'
}

function createMap(root) {
  const route = root.querySelector('#map-route')
  const canvas = document.createElement('canvas')
  route.append(canvas)
  const pen = canvas.getContext('2d')
  const origin = { x: 0, z: 0 }
  const home = root.querySelector('#map-home')
  const player = root.querySelector('#map-player')
  position(home, origin)
  const markers = beacons.map((point, i) => {
    const marker = document.createElement('span')
    marker.className = 'map-beacon'
    marker.textContent = i + 1
    position(marker, point)
    route.append(marker)
    return marker
  })
  return {
    resize() {
      canvas.width = canvas.clientWidth * 2
      canvas.height = canvas.clientHeight * 2
      pen.beginPath()
      for (const point of [origin, ...beacons]) {
        const [left, top] = project(point)
        pen.lineTo((left * canvas.width) / 100, (top * canvas.height) / 100)
      }
      pen.lineWidth = 2
      pen.setLineDash([5, 6])
      pen.strokeStyle = '#9ebebe80'
      pen.stroke()
    },
    update(flight) {
      position(player, flight)
      player.style.transform = `translate(-50%, -50%) rotate(${-flight.yaw}rad)`
      home.dataset.active = flight.visited === beacons.length
      markers.forEach((marker, i) => {
        marker.dataset.state = i === flight.visited ? 'active' : i < flight.visited ? 'done' : 'waiting'
      })
    },
  }
}

export function createFlight(root, canvas, shared) {
  const scene = createFlightScene(shared)
  const $ = (selector) => root.querySelector(selector)
  const map = createMap(root)
  const keys = new Set()
  const output = Object.fromEntries(
    ['count', 'status', 'distance', 'score', 'time', 'altitude', 'speed', 'pulse'].map(
      (key) => [key, $('#flight-' + key)],
    ),
  )
  const message = $('#flight-message')
  const messageAction = $('#flight-message-action')
  const pauseButton = $('#flight-pause')
  const help = document.querySelector('#flight-help')
  const cameraButton = $('#flight-camera')
  const quality = $('#flight-quality')
  const sensitivity = $('#flight-sensitivity')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const clear = () => keys.clear()
  const focus = () => canvas.focus({ preventScroll: true })
  let active = false, paused = false, dirty = true, snap = true, displayedMessage = ''
  let view = 'chase', flight = newFlight()

  function setView(next) {
    view = next
    const cockpit = next === 'cockpit'
    root.dataset.view = view
    cameraButton.setAttribute('aria-pressed', cockpit)
    cameraButton.querySelector('span').textContent = cockpit ? '第一人称' : '追尾视角'
    snap = dirty = true
  }
  function updatePauseButton() {
    const label = paused ? '继续飞行' : '暂停飞行'
    pauseButton.setAttribute('aria-label', label)
    pauseButton.title = label + '（Esc）'
    pauseButton.firstElementChild.toggleAttribute('hidden', paused)
    pauseButton.lastElementChild.toggleAttribute('hidden', !paused)
  }
  function togglePause() {
    if (flight.complete) return
    paused = !paused
    clear()
    dirty = true
    updatePauseButton()
  }
  function reset() {
    clear()
    paused = false
    flight = newFlight()
    snap = dirty = true
    updatePauseButton()
  }

  cameraButton.onclick = () => {
    setView(view === 'chase' ? 'cockpit' : 'chase')
    focus()
  }
  pauseButton.onclick = () => {
    togglePause()
    if (!paused) focus()
  }
  $('#flight-reset').onclick = () => {
    reset()
    focus()
  }
  messageAction.onclick = () => {
    if (flight.complete) reset()
    else togglePause()
    focus()
  }
  quality.onchange = resize

  document.addEventListener('keydown', (event) => {
    if (!active || help.open || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.target.closest('select, input, textarea, [contenteditable="true"]')) return
    if (movement.has(event.code)) {
      event.preventDefault()
      if (!event.repeat) focus()
      if (!paused && !flight.complete) keys.add(event.code)
      return
    }
    if (event.repeat) return
    switch (event.code) {
      case 'Space':
        if (event.target.closest('button')) return
        event.preventDefault()
        if (!paused) emitPulse(flight)
        break
      case 'KeyC':
        cameraButton.click()
        break
      case 'KeyR':
        $('#flight-reset').click()
        break
      case 'Escape':
        togglePause()
        if (!paused) focus()
        break
    }
  })
  document.addEventListener('keyup', (event) => keys.delete(event.code))
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)
  root.addEventListener('focusin', (event) => {
    if (event.target.closest('select, button')) clear()
  })

  function resize() {
    if (!active) return
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (!width || !height) return
    shared.renderer.setPixelRatio(Number(quality.value))
    shared.renderer.setSize(width, height, false)
    scene.resize(width, height)
    map.resize()
    dirty = true
  }

  function setActive(value) {
    active = value
    clear()
    snap = dirty = true
    if (active) {
      canvas.tabIndex = 0
      canvas.setAttribute('aria-label', 'KITE-04 暮光环谷飞行区')
      resize()
      focus()
    } else {
      canvas.removeAttribute('tabindex')
      canvas.setAttribute('aria-label', 'KITE-04 虚构民用直升机。拖动旋转，滚轮缩放，右键拖动平移。')
    }
  }

  function hud() {
    const beacon = beacons[flight.visited]
    const height = flight.y - terrainHeight(flight.x, flight.z)
    const distance = beacon
      ? Math.hypot(flight.x - beacon.x, flight.y + 1.5 - beacon.y, flight.z - beacon.z)
      : Math.hypot(flight.x, flight.z)
    const elapsed = Math.floor(flight.elapsed)
    const minutes = Math.floor(elapsed / 60)
    const seconds = String(elapsed % 60).padStart(2, '0')
    const status = flight.complete ? '已在平台降落'
      : flight.landed ? '按 ↑ 从地面起飞'
      : !beacon ? '飞回平台，按 ↓ 降落'
      : distance <= PULSE_RADIUS ? '进入脉冲范围，按空格点亮' : '飞向亮起的浮标'
    const name = beacon ? '浮标 0' + (flight.visited + 1) : '起降平台'
    const values = {
      count: flight.visited + ' / ' + beacons.length,
      status: !flight.started ? '按 ↑ 从平台起飞' : status,
      distance: name + ' · 距离 ' + Math.round(distance) + ' 格',
      score: String(flight.score).padStart(3, '0'),
      time: minutes + ':' + seconds,
      altitude: String(Math.round(height)),
      speed: String(Math.round(Math.hypot(flight.vx, flight.vz))),
      pulse: flight.landed ? '起飞后可用' : flight.cooldown > 0 ? '恢复中' : '可释放',
    }
    for (const [key, value] of Object.entries(values)) {
      if (output[key].textContent !== value) output[key].textContent = value
    }
    map.update(flight)
    const nextMessage = flight.complete ? 'complete' : paused ? 'paused' : ''
    if (displayedMessage !== nextMessage) {
      const show = Boolean(nextMessage)
      const previous = displayedMessage
      displayedMessage = nextMessage
      const hadFocus = message.contains(document.activeElement)
      message.hidden = !show
      if (show) {
        $('#flight-message-title').textContent = flight.complete ? '航线完成' : '飞行暂停'
        $('#flight-message-detail').textContent = flight.complete
          ? `4 枚浮标已点亮 · ${flight.score} 分 · ${values.time}`
          : '飞行计时已暂停。'
        messageAction.textContent = flight.complete ? '再飞一次' : '继续飞行'
        if (flight.complete || previous === '') messageAction.focus()
      } else if (hadFocus) focus()
    }
  }

  function draw(dt) {
    const running = !(paused || flight.complete || help.open)
    if (running) {
      const signed = (positive, negative) => Number(keys.has(positive)) - Number(keys.has(negative))
      const input = {
        forward: signed('KeyW', 'KeyS'),
        side: signed('KeyD', 'KeyA'),
        lift: signed('ArrowUp', 'ArrowDown'),
        turn: signed('KeyQ', 'KeyE'),
        sensitivity: Number(sensitivity.value),
      }
      const steps = Math.max(1, Math.ceil(dt / 0.025))
      for (let i = 0; i < steps; i++) advanceFlight(flight, input, dt / steps)
    }
    if (running || dirty) {
      scene.draw(flight, view, dt, snap || reduced.matches)
      hud()
      snap = dirty = false
    }
  }

  return { draw, clear, resize, setActive }
}
