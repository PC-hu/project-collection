import {
  createIcons,
  Box,
  Scan,
  Layers,
  CircleHelp,
  Maximize,
  Minimize,
  Plus,
  Minus,
  Focus,
  Mouse,
  Play,
  Pause,
  StepForward,
  ChevronDown,
  SlidersHorizontal,
  RotateCcw,
  X,
  Eye,
  EyeOff,
  Fan,
  Cog,
  Spline,
  Disc3,
  Cylinder,
  Cuboid,
  Orbit,
  AlignEndHorizontal,
} from 'lucide'
import { createStudio } from './studio.js'
import { createLabels, parts } from './labels.js'
import { tau } from './model/shapes.js'

const $ = (selector) => document.querySelector(selector)
const icons = {
  Box,
  Scan,
  Layers,
  CircleHelp,
  Maximize,
  Minimize,
  Plus,
  Minus,
  Focus,
  Mouse,
  Play,
  Pause,
  StepForward,
  ChevronDown,
  SlidersHorizontal,
  RotateCcw,
  X,
  Eye,
  EyeOff,
  Fan,
  Cog,
  Spline,
  Disc3,
  Cylinder,
  Cuboid,
  Orbit,
  AlignEndHorizontal,
}
const icon = (name) => `<i data-lucide="${name}"></i>`
const refreshIcons = () => createIcons({ icons })
const inputs = ['collective', 'cyclic', 'phase'].map((id) => $('#' + id))
function refreshSlider(input) {
  input.style.setProperty('--value', (input.valueAsNumber / input.max) * 100 + '%')
  $('output[for="' + input.id + '"]').value = input.value + (input.id === 'phase' ? '°' : '%')
}
function start(studio) {
  const { model, controls, camera } = studio
  const pose = { phase: 0, collective: 0.35, cyclic: 0, spread: 0 }
  const labels = createLabels($('#labels'), studio)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let mode = 'whole',
    playing = false,
    dirty = true,
    lastTime = 0,
    transition
  const invalidate = () => {
    dirty = true
  }
  controls.addEventListener('change', invalidate)
  controls.addEventListener('start', () => {
    if (transition) finishTransition()
  })

  function showLabels(show) {
    $('#tags').setAttribute('aria-checked', show)
    $('#labels').hidden = !show
    invalidate()
  }
  $('#tags').onclick = () => showLabels($('#labels').hidden)

  function restoreButton() {
    $('#restore').disabled = Object.values(model.layers).every((layer) => layer.visible)
  }
  for (const [key, [title, symbol, help]] of Object.entries(parts)) {
    const button = document.createElement('button')
    const layer = model.layers[key]
    button.title = help
    button.dataset.part = key
    function visible(on) {
      layer.visible = on
      button.setAttribute('aria-pressed', on)
      button.innerHTML = icon(symbol) + title + icon(on ? 'eye' : 'eye-off')
      restoreButton()
      invalidate()
    }
    button.onclick = () => {
      visible(!layer.visible)
      refreshIcons()
    }
    visible(true)
    $('#layers').append(button)
  }
  $('#restore').onclick = () =>
    document.querySelectorAll('#layers button[aria-pressed=false]').forEach((b) => b.click())

  function finishTransition() {
    transition = null
    pose.spread = mode === 'explode' ? 1 : 0
    studio.frame(mode)
    invalidate()
  }
  function setMode(next) {
    const old = mode
    mode = next
    document
      .querySelectorAll('nav button')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode))
    $('.title').hidden = mode !== 'whole'
    if (old !== mode && (mode === 'explode' || old === 'explode')) showLabels(mode === 'explode')
    if (reduced.matches || old === next) return finishTransition()
    const start = camera.position.clone(),
      target = controls.target.clone()
    studio.frame(mode)
    transition = {
      time: performance.now(),
      spread: pose.spread,
      start,
      target,
      end: camera.position.clone(),
      focus: controls.target.clone(),
    }
    camera.position.copy(start)
    controls.target.copy(target)
    invalidate()
  }
  document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)))
  $('#home').onclick = finishTransition
  function zoom(factor) {
    if (transition) finishTransition()
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
    controls.update()
  }
  $('#plus').onclick = () => zoom(0.8)
  $('#minus').onclick = () => zoom(1.25)

  function play(on) {
    if (playing === on) return
    playing = on
    invalidate()
    const label = on ? '暂停演示' : '播放演示'
    $('#play').setAttribute('aria-label', label)
    $('#play').title = label + '（空格）'
    $('#play').innerHTML = icon(on ? 'pause' : 'play')
    refreshIcons()
    lastTime = performance.now()
  }
  $('#play').onclick = () => play(!playing)
  function updatePhase(phase) {
    pose.phase = phase % tau
    $('#phase').value = Math.round((pose.phase / tau) * 360)
    refreshSlider($('#phase'))
    invalidate()
  }
  $('#step').onclick = () => {
    play(false)
    updatePhase(pose.phase + tau / 36)
  }
  for (const input of inputs) {
    input.oninput = () => {
      if (input.id === 'phase') {
        play(false)
        pose.phase = (input.valueAsNumber / 360) * tau
      } else pose[input.id] = input.valueAsNumber / 100
      refreshSlider(input)
      invalidate()
    }
    refreshSlider(input)
  }
  $('#reset').onclick = () => {
    for (const input of inputs.slice(0, 2)) {
      input.value = input.defaultValue
      input.oninput()
    }
  }
  $('#help').onclick = () => $('dialog').showModal()
  $('#full').hidden = !document.fullscreenEnabled
  $('#full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.onfullscreenchange = () => {
    const full = !!document.fullscreenElement
    $('#full').title = full ? '退出全屏' : '进入全屏'
    $('#full').setAttribute('aria-label', $('#full').title)
    $('#full').innerHTML = icon(full ? 'minimize' : 'maximize')
    refreshIcons()
  }
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat && !$('dialog').open && !e.target.closest('select,button')) {
      e.preventDefault()
      play(!playing)
    }
  })
  refreshIcons()
  function resize() {
    studio.resize()
    finishTransition()
  }
  window.addEventListener('resize', resize)
  resize()
  function render(now) {
    if (playing && !$('dialog').open)
      updatePhase(
        pose.phase + (Math.max(0, Math.min(0.2, (now - lastTime) / 1000)) * $('#speed').value * tau) / 3,
      )
    lastTime = now
    if (transition) {
      const { time, spread, start, target, end, focus } = transition
      const t = Math.min(1, Math.max(0, (now - time) / 660)),
        k = t * t * (3 - 2 * t)
      pose.spread = spread + ((mode === 'explode' ? 1 : 0) - spread) * k
      camera.position.lerpVectors(start, end, k)
      controls.target.lerpVectors(target, focus, k)
      invalidate()
      if (t === 1) transition = null
    }
    if (dirty) {
      dirty = false
      studio.draw(pose, playing || transition)
      labels(mode)
    }
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}
try {
  start(createStudio($('#scene')))
} catch (error) {
  $('#error').hidden = false
  $('#error').textContent = error.message
  console.error(error)
}
