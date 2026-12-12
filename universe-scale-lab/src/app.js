import { refs } from './data.js'
import {
  min,
  max,
  home,
  fraction,
  fromFraction,
  project,
  clamp,
  metric,
  nearest,
  pinch,
  smooth,
  superscript,
} from './scale.js'
import { globe, sky, illustration } from './art.js'

const $ = (selector) => document.querySelector(selector)
const art = $('#art'),
  axis = $('#axis'),
  dialog = $('dialog')
const c = art.getContext('2d')
const quiet = matchMedia('(prefers-reduced-motion: reduce)')
let x = home,
  target = x,
  lastTime = 0,
  frame,
  active
let width, height, cx, cy, span, dpr
const largestFirst = [...refs].reverse()
const anchors = {
  planck: '普朗克长度',
  quark: '夸克',
  cell: '细胞',
  metre: '1 米',
  earth: '地球',
  light: '光年',
  universe: '可观测宇宙',
}
for (const [id, label] of Object.entries(anchors)) {
  const ref = refs.find((r) => r.id === id)
  const button = document.createElement('button')
  button.dataset.id = id
  button.textContent = label
  button.style.left = fraction(ref.x) * 100 + '%'
  if (['cell', 'metre', 'light'].includes(id)) button.className = 'optional'
  button.onclick = () => move(ref.x)
  $('nav').append(button)
}

function resize(canvas) {
  canvas.width = Math.round(canvas.clientWidth * dpr)
  canvas.height = Math.round(canvas.clientHeight * dpr)
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)
  return ctx
}
function layout() {
  dpr = Math.min(devicePixelRatio, 2)
  const bg = $('#sky')
  bg.width = bg.clientWidth
  bg.height = bg.clientHeight
  sky(bg)
  resize(art)
  width = art.clientWidth
  height = art.clientHeight
  const mobile = getComputedStyle($('main')).flexDirection === 'column'
  cx = width * (mobile ? 0.48 : 0.607)
  cy = height * 0.445
  span = Math.min(width * (mobile ? 0.6 : 0.35), height * 0.686)
  $('#ruler').classList.toggle('small', span < 190)
  $('#ruler').style.cssText = `left:${cx}px;top:${cy + span * 0.591 + 8}px;width:${span}px`
  const ticks = $('#ticks'),
    g = resize(ticks)
  const w = ticks.clientWidth,
    h = ticks.clientHeight
  g.fillStyle = '#7092b466'
  g.fillRect(0, h / 2, w, 1)
  const step = w < 650 ? 2 : 5
  for (let i = Math.ceil(min * step); i < max * step; i++) {
    const major = i % step === 0,
      big = i % (step * 5) === 0
    const len = h * (big ? 0.78 : major ? 0.49 : 0.19)
    g.fillStyle = big ? '#9eb9ce' : major ? '#8098b2aa' : '#7390aa66'
    g.fillRect(Math.round(w * fraction(i / step)), (h - len) / 2, 1, len)
  }
  for (const id of Object.keys(anchors)) {
    g.fillStyle = '#b9e9ff'
    const px = w * fraction(refs.find((r) => r.id === id).x)
    g.fillRect(Math.max(0, Math.min(w - 2, px - 1)), h * 0.16, 2, h * 0.68)
  }
  render()
}

function circle(r, color, dash = []) {
  c.beginPath()
  c.strokeStyle = color
  c.setLineDash(dash)
  c.arc(0, 0, r, 0, 2 * Math.PI)
  c.stroke()
  c.setLineDash([])
}

function draw() {
  c.clearRect(0, 0, width, height)
  c.save()
  c.translate(cx, cy)
  // The fixed instrument rim marks the field. Moving decades are always
  // present even when the next empirical reference is many orders away.
  const rim = span * 0.553
  circle(rim, '#a9d8ff40')
  for (let n = 0; n < 144; n++) {
    const major = n % 36 === 0
    c.beginPath()
    c.strokeStyle = major ? '#b6f7ff' : '#b1daff66'
    c.moveTo(rim - (major ? 6 : 0), 0)
    c.lineTo(rim + (major ? 8 : n % 6 === 0 ? 5 : 2), 0)
    c.stroke()
    c.rotate(Math.PI / 72)
  }
  const distance = Math.abs(active.x - x)
  const empty = Math.min(1, Math.max(0, (distance - 0.04) * 6))
  for (let n = Math.floor(x) - 2; n <= Math.ceil(x) + 1; n++) {
    const r = project(10 ** n, x, span) / 2
    if (r < 2 || r > span * 2) continue
    c.globalAlpha = Math.min(1, r / 25, 2 - r / span) * (0.25 + 0.75 * empty)
    circle(r, '#91e7ff88', [2, 5])
    if (empty > 0.45 && r > 26 && r < span * 0.49) {
      c.fillStyle = '#addef9'
      c.font = '12px monospace'
      c.fillText('10' + superscript(n) + ' m', 6, -r - 6)
    }
  }
  if (empty > 0) {
    c.globalAlpha = empty
    // Intermediate logarithmic subdivisions, one expanding radial grid.
    for (let k = Math.floor(x * 6) - 10; k <= Math.ceil(x * 6) + 1; k++) {
      const f = 10 ** (k / 6 - x)
      if (f > 1.1) continue
      c.globalAlpha = empty * Math.min(1, f * 8, (1.1 - f) * 3)
      circle((span * f) / 2, '#649adb55')
      for (let j = 0; j < 24; j++) {
        c.fillStyle = '#93dcffbb'
        c.fillRect((span * f) / 2 - 1, -1, 2, 2)
        c.rotate(Math.PI / 12)
      }
    }
  }
  c.globalAlpha = 1
  // Oversized references continue to grow inside the viewport. Fade out
  // gradually before handing over to the next, smaller point of comparison.
  for (const ref of largestFirst) {
    const d = project(ref.m, x, span)
    const delta = ref.x - x
    const alpha = Math.min(
      1,
      (1.72 + delta) * 1.75,
      (1.2 - delta) * 1.15,
      1 - 3 * (Math.abs(delta) - distance),
    )
    if (alpha <= 0) continue
    const img = illustration(ref.id)
    if (!img) continue
    c.save()
    c.beginPath()
    c.arc(0, 0, rim, 0, 2 * Math.PI)
    c.clip()
    c.globalAlpha = alpha
    c.drawImage(img, -d * 0.75, -d * 0.75, d * 1.5, d * 1.5)
    c.restore()
  }
  c.restore()
}

function comparison(ref) {
  const ratio = 10 ** Math.abs(ref.x - x)
  const factor =
    ratio < 1e4
      ? Number(ratio.toPrecision(3)).toLocaleString('zh-CN')
      : Number((ratio / 10 ** Math.floor(Math.log10(ratio))).toPrecision(3)) +
        ' × 10' +
        superscript(Math.floor(Math.log10(ratio)))
  const label = ref.id === 'quark' ? '该实验上限' : '参照长度'
  const scale =
    x > ref.x
      ? '当前跨度约为' + label + '的 ' + factor + ' 倍。'
      : label + '约为当前跨度的 ' + factor + ' 倍。'
  return scale + (x < refs[1].x ? '此区间只展示长度刻度，弦的长度尚未测得。' : '点数据来源可对齐。')
}

function render() {
  const ref = nearest(x)
  if (ref !== active) {
    active = ref
    for (const key of ['kind', 'name', 'value', 'measure', 'note']) $('#' + key).textContent = active[key]
    $('#name').classList.toggle('long', active.name.length > 4)
    for (const button of $('nav').children) button.classList.toggle('active', button.dataset.id === active.id)
  }
  const away = Math.abs(x - active.x) > 0.04
  $('#category').textContent = away
    ? '邻近参照'
    : x < -8
      ? '微观尺度'
      : x < -3
        ? '显微尺度'
        : x < 5
          ? '日常尺度'
          : x < 10
            ? '天体尺度'
            : x < 17
              ? '星际尺度'
              : '宇宙尺度'
  $('#note').textContent = away ? comparison(active) : active.note
  $('#cursor').style.left = fraction(x) * 100 + '%'
  const label = metric(10 ** x)
  $('#ruler span').textContent = label
  $('sup').textContent = x.toFixed(3).replace('-', '−')
  axis.setAttribute('aria-valuenow', x)
  axis.setAttribute('aria-valuetext', label + '，邻近参照为' + ref.name)
  $('#plus').disabled = x === min
  $('#minus').disabled = x === max
  draw()
}

function animate(now) {
  x = smooth(x, target, Math.max(0, Math.min(64, now - lastTime)))
  lastTime = now
  render()
  frame = x !== target ? requestAnimationFrame(animate) : 0
}
function move(to, immediate = false) {
  target = clamp(to)
  if (quiet.matches || immediate) {
    cancelAnimationFrame(frame)
    frame = 0
    x = target
    render()
  } else if (!frame) {
    lastTime = performance.now()
    frame = requestAnimationFrame(animate)
  }
}

axis.setAttribute('aria-valuemin', min)
axis.setAttribute('aria-valuemax', max)
$('#plus').onclick = () => move(target - Math.log10(2))
$('#minus').onclick = () => move(target + Math.log10(2))
$('#reset').onclick = () => move(home)
$('#snap').onclick = () => move(active.x)
window.addEventListener('keydown', (e) => {
  if (dialog.open || e.metaKey || e.ctrlKey || e.altKey) return
  const step = e.shiftKey ? 1 : 0.1
  const keys = {
    Home: min,
    End: max,
    ArrowUp: target - step,
    ArrowLeft: target - step,
    ArrowDown: target + step,
    ArrowRight: target + step,
    PageUp: target - 1,
    PageDown: target + 1,
    '+': target - Math.log10(2),
    '=': target - Math.log10(2),
    '-': target + Math.log10(2),
    0: home,
  }
  if (!Object.hasOwn(keys, e.key)) return
  e.preventDefault()
  move(keys[e.key])
})
window.addEventListener(
  'wheel',
  (e) => {
    if (dialog.open || e.metaKey) return
    e.preventDefault()
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1)
    move(target + Math.max(-1, Math.min(1, delta * (e.ctrlKey ? 0.012 : 0.0025))))
  },
  { passive: false },
)

function scrub(e) {
  const bounds = $('#track').getBoundingClientRect()
  move(fromFraction((e.clientX - bounds.left) / bounds.width), true)
}
axis.onpointerdown = (e) => {
  axis.setPointerCapture(e.pointerId)
  scrub(e)
}
axis.onpointermove = (e) => {
  if (axis.hasPointerCapture(e.pointerId)) scrub(e)
}

const points = new Map(),
  main = $('main')
function gap() {
  const [a, b] = points.values()
  return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
}
main.onpointerdown = (e) => {
  if (e.target.closest('button') || e.button !== 0 || points.size >= 2) return
  main.setPointerCapture(e.pointerId)
  points.set(e.pointerId, e)
  move(x, true)
}
main.onpointermove = (e) => {
  const last = points.get(e.pointerId)
  if (!last) return
  const before = points.size === 2 && gap()
  points.set(e.pointerId, e)
  move(before ? pinch(x, before, gap()) : x + (e.clientY - last.clientY) / 180, true)
}
main.onlostpointercapture = (e) => points.delete(e.pointerId)

const content = $('#content')
function open(title) {
  $('#dialog-title').textContent = title
  dialog.showModal()
  content.parentElement.scrollTop = 0
}
$('#close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  const box = dialog.getBoundingClientRect()
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    dialog.close()
}
$('#catalog').onclick = () => {
  content.replaceChildren()
  for (const ref of refs) {
    const item = document.createElement('button')
    item.className = 'item'
    item.innerHTML = `<span>${ref.name}<small>${ref.measure} · ${ref.kind}</small></span><span>${ref.value}</span>`
    item.onclick = () => {
      dialog.close()
      move(ref.x)
    }
    content.append(item)
  }
  open('尺度图鉴 · ' + refs.length + ' 个参照')
}
$('#source').onclick = () => {
  const ref = active
  content.innerHTML = `<p>${ref.kind} · ${ref.measure} ${ref.value}</p><p>${ref.note}</p>`
  for (const [title, url] of ref.sources) {
    const a = document.createElement('a')
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.textContent = title + ' ↗'
    content.append(a)
  }
  if (ref.id === 'earth')
    content.insertAdjacentHTML(
      'beforeend',
      '<p>地球纹理来自 NASA / Reto Stöckli 与 Robert Simmon。光照为示意。</p>',
    )
  const align = document.createElement('button')
  align.className = 'pill'
  align.textContent = '对齐此参照'
  align.onclick = () => {
    dialog.close()
    move(ref.x)
  }
  content.append(align)
  open(ref.name + ' · 数据来源')
}
$('#help').onclick = () => {
  content.innerHTML = `
    <strong>连续缩放</strong><p>向上滚动或向上拖动，放大到微观。向下则望向更大的宇宙。双指张开放大，合拢缩小。拖动底部刻度尺可快速穿越全程。</p>
    <strong>键盘操作</strong><p>方向键每次移动 0.1 个数量级，按住 Shift 移动一个数量级。+ 和 − 放大或缩小两倍。Home 和 End 到达两端，0 回到地球。</p>
    <strong>读懂刻度</strong><p>中央横尺标出当前跨度。深度为 10 的幂，以米计，指数每增加 1，跨度扩大 10 倍。参照说明保留物体自身尺寸，可从数据来源中对齐。</p>
    <strong>图示与边界</strong><p>只比较标出的长度。距离用线段表示，质子用图形宽度表示电荷半径。光晕、星空和纹理不参与计量。没有近处参照时，虚线圆的直径标出整次幂长度。</p>
    <p>普朗克长度是理论参考，弦也没有已测得的长度。另一端是当前可观测宇宙的估计直径，整个宇宙的大小未知。</p>`
  open('操作指南')
}
globe.onload = draw
window.addEventListener('resize', layout)
layout()
