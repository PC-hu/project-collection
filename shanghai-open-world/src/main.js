import { createIcons, Map, Maximize, Settings2, Footprints, Bird, CarFront, Zap, ChevronsDown,
  ChevronsUp, Eye, EyeOff, Camera, ExternalLink, MapPin, X, RotateCcw, Download, Smartphone } from 'lucide'
import { createGame } from './game.js'
import { clamp, stops } from './layout.js'
import { setupMap } from './map.js'

const $ = selector => document.querySelector(selector)
createIcons({ icons: { Map, Maximize, Settings2, Footprints, Bird, CarFront, Zap, ChevronsDown,
  ChevronsUp, Eye, EyeOff, Camera, ExternalLink, MapPin, X, RotateCcw, Download, Smartphone } })
function boot() {
  const canvas = $('#scene')
  const game = createGame(canvas, notice)
  const p = game.player
  const settings = $('#settings'), atlas = $('#atlas')
  const keys = new Set(), holds = new Set()
  let look = null, pinch = null, stickId = null, horizontal = 0, vertical = 0
  let noticeTimer, hintTimer, jump = false
  function notice(text) {
    $('#notice').textContent = text
    $('#notice').classList.add('show')
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => $('#notice').classList.remove('show'), 2300)
  }
  const map = setupMap(game.blocks, p, notice, travel)
  function release() {
    keys.clear()
    holds.clear()
    look = pinch = stickId = null
    jump = false
    horizontal = vertical = 0
    $('#stick div').style.transform = ''
    document.querySelectorAll('.pressed').forEach(b => b.classList.remove('pressed'))
  }
  function hint() {
    const walk = p.mode === 'walk', drive = p.mode === 'drive'
    const text = walk ? '移动' : drive ? '驾驶' : '飞行'
    $('#upText').textContent = walk ? '跳跃' : drive ? '刹车' : '上升'
    $('#hint').innerHTML = '<kbd>WASD</kbd>' + text + '<i></i><kbd>Shift</kbd>' + (walk ? '奔跑' : '加速')
      + '<i></i><kbd>空格</kbd>' + $('#upText').textContent + (p.mode === 'fly' ? '<kbd>Q</kbd>下降' : '<i></i>拖动环顾')
    clearTimeout(hintTimer)
    $('#hint').classList.remove('dim')
    hintTimer = setTimeout(() => $('#hint').classList.add('dim'), 13000)
  }
  const modes = [...document.querySelectorAll('#modes button')]
  function select(mode) {
    p.change(mode)
    document.body.dataset.mode = mode
    for (const b of modes) b.setAttribute('aria-pressed', b.dataset.mode === mode)
    hint()
  }
  modes.forEach(button => {
    button.onclick = () => {
      select(button.dataset.mode)
      button.blur()
    }
  })
  function travel(stop) {
    settings.close()
    atlas.close()
    game.trial.cancel()
    p.travel(stop)
    select('walk')
    notice('已抵达　' + stop.name)
  }
  function toggle(panel) {
    if (panel.open) return panel.close()
    release()
    if (panel === atlas) map.drawMap()
    panel.showModal()
  }
  function hud(show) {
    settings.close()
    $('#hud').hidden = !show
    $('#showHud').hidden = show
  }
  const photoTools = $('#photoTools')
  let framed = false
  function setPhoto(active) {
    release()
    framed = active
    game.setPhoto(active)
    document.body.classList.toggle('framed', active)
    photoTools.hidden = !active
    hud(!active)
    $('#showHud').hidden = true
    const url = new URL(location.href)
    if (active) url.searchParams.set('view', 'bund')
    else url.searchParams.delete('view')
    history.replaceState(history.state, '', url)
  }
  $('#photoBtn').onclick = () => setPhoto(true)
  $('#photoExit').onclick = () => setPhoto(false)
  $('#photoHide').onclick = () => { photoTools.hidden = true }
  $('#settingsBtn').onclick = () => toggle(settings)
  $('#mapBtn').onclick = $('#radar').onclick = () => toggle(atlas)
  $('#beginTrial').onclick = () => {
    atlas.close()
    game.trial.begin(p)
    select('fly')
    notice('跟随箭头调整高度，依次飞穿光环')
  }
  $('#reset').onclick = () => travel(stops[0])
  $('#hideHud').onclick = () => hud(false)
  $('#showHud').onclick = () => hud(true)
  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close() })
  $('#expand').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { notice('此浏览器不支持全屏') }
    $('#expand').blur()
  }
  const qualityButtons = [...document.querySelectorAll('#quality button')]
  function quality(level) {
    game.resize(level)
    qualityButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === level))
    try { localStorage.setItem('sh-roam:quality', level) } catch {}
  }
  qualityButtons.forEach((b, i) => { b.onclick = () => quality(i) })
  let level = matchMedia('(pointer:coarse)').matches ? 0 : 1
  try {
    const saved = localStorage.getItem('sh-roam:quality')
    if (['0', '1', '2'].includes(saved)) level = Number(saved)
  } catch {}
  quality(level)
  select('walk')
  if (new URLSearchParams(location.search).get('view') === 'bund') setPhoto(true)
  addEventListener('resize', () => game.resize())
  addEventListener('blur', release)
  addEventListener('keydown', e => {
    if (e.metaKey || e.altKey || e.ctrlKey && !['ControlLeft', 'ControlRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return
    if (framed) {
      if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) setPhoto(false)
      if (!e.repeat && e.code === 'KeyH') photoTools.hidden = !photoTools.hidden
      return
    }
    if (e.code === 'KeyP' && !e.repeat && !settings.open && !atlas.open) return setPhoto(true)
    if (e.code === 'KeyM' && !e.repeat && !settings.open) return toggle(atlas)
    if (settings.open || atlas.open) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight'].includes(e.code)) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Space' && p.mode === 'walk') jump = true
    if (e.code === 'Escape') {
      e.preventDefault()
      toggle(settings)
    }
    if (e.code === 'KeyH') hud($('#hud').hidden)
    if (e.code === 'KeyR') travel(stops[0])
    const idx = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
    if (idx >= 0) select(modes[idx].dataset.mode)
    keys.add(e.code)
  })
  addEventListener('keyup', e => keys.delete(e.code))
  const separation = (a, b) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  canvas.onpointerdown = e => {
    if (framed) {
      photoTools.hidden = !photoTools.hidden
      return
    }
    if (look) {
      if (!pinch && e.pointerType === 'touch') {
        canvas.setPointerCapture(e.pointerId)
        pinch = { x: e.clientX, y: e.clientY, id: e.pointerId }
      }
      return
    }
    canvas.setPointerCapture(e.pointerId)
    look = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  canvas.onpointermove = e => {
    if (pinch && (look.id === e.pointerId || pinch.id === e.pointerId)) {
      const previous = separation(look, pinch)
      const point = look.id === e.pointerId ? look : pinch
      point.x = e.clientX
      point.y = e.clientY
      p.zoom = clamp(p.zoom * previous / separation(look, pinch), 0.58, 1.89)
      return
    }
    if (look?.id !== e.pointerId) return
    const speed = e.pointerType === 'touch' ? 0.0067 : 0.0047
    p.look((e.clientX - look.x) * speed, (e.clientY - look.y) * speed * 0.74)
    look.x = e.clientX
    look.y = e.clientY
  }
  canvas.onlostpointercapture = e => {
    if (look?.id === e.pointerId) look = pinch
    if (pinch?.id === e.pointerId || look === pinch) pinch = null
  }
  canvas.oncontextmenu = e => e.preventDefault()
  canvas.onwheel = e => {
    e.preventDefault()
    if (framed) return
    p.zoom = clamp(p.zoom * Math.exp(e.deltaY * 0.0007), 0.58, 1.89)
  }
  const stick = $('#stick')
  stick.onpointerdown = e => {
    if (stickId !== null) return
    stickId = e.pointerId
    stick.setPointerCapture(stickId)
    stick.onpointermove(e)
  }
  stick.onpointermove = e => {
    if (e.pointerId !== stickId) return
    const b = stick.getBoundingClientRect()
    const x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2
    const radius = b.width * 0.348
    const len = Math.max(radius, Math.hypot(x, y))
    horizontal = x / len
    vertical = -y / len
    $('#stick div').style.transform = 'translate(' + horizontal * radius + 'px,' + -vertical * radius + 'px)'
  }
  stick.onlostpointercapture = e => {
    if (e.pointerId !== stickId) return
    horizontal = vertical = 0
    stickId = null
    $('#stick div').style.transform = ''
  }
  document.querySelectorAll('[data-hold]').forEach(b => {
    b.onpointerdown = e => {
      b.setPointerCapture(e.pointerId)
      b.classList.add('pressed')
      holds.add(b.dataset.hold)
      if (b.dataset.hold === 'up' && p.mode === 'walk') jump = true
    }
    b.onlostpointercapture = () => {
      holds.delete(b.dataset.hold)
      b.classList.remove('pressed')
    }
  })
  const held = (a, b) => Number(keys.has(a) || keys.has(b))
  let last = performance.now(), mapFrame = 0
  const portrait = matchMedia('(orientation:portrait) and (max-width:980px)')
  document.addEventListener('visibilitychange', () => {
    last = performance.now()
    release()
  })
  portrait.addEventListener('change', release)
  function frame(now) {
    const elapsed = Math.max(0, (now - last) / 1000)
    const dt = Math.min(elapsed, 0.1)
    last = now
    if (!settings.open && !atlas.open && !document.hidden && !portrait.matches) {
      game.render(dt, {
        forward: clamp(vertical + held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'), -1, 1),
        right: clamp(horizontal + held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), -1, 1),
        up: jump || keys.has('Space') || holds.has('up'),
        down: keys.has('KeyQ') || !!held('ControlLeft', 'ControlRight') || holds.has('down'),
        boost: !!held('ShiftLeft', 'ShiftRight') || holds.has('boost'),
      }, elapsed)
      jump = false
      if (!framed && now >= mapFrame) {
        map.update()
        mapFrame = now + 48
      }
    }
    requestAnimationFrame(frame)
  }
  frame(last)
  $('#loading').remove()
}
try {
  boot()
} catch (error) {
  console.error(error)
  $('#loading p').textContent = '三维场景加载失败，请使用支持 WebGL 2 的浏览器并启用硬件加速。'
}
