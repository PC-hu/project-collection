import {
  createIcons,
  Box,
  Download,
  Feather,
  Info,
  Landmark,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Rotate3d,
  RotateCcw,
  ScanFace,
  VenetianMask,
  X,
} from 'lucide'
import { gallery } from './gallery.js'
import { orbit } from './camera.js'

const find = (selector) => document.querySelector(selector)
const iconSet = {
  Box,
  Download,
  Feather,
  Info,
  Landmark,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Rotate3d,
  RotateCcw,
  ScanFace,
  VenetianMask,
  X,
}
createIcons({ icons: iconSet })

const about = find('dialog')
find('#help').onclick = () => about.showModal()
find('#close').onclick = () => about.close()
about.onclick = (e) => {
  if (e.target !== about) return
  const rect = about.getBoundingClientRect()
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
    about.close()
}

const expand = find('#fullscreen')
if (!document.fullscreenEnabled) expand.hidden = true
expand.onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement)
  expand.title = active ? '退出全屏' : '全屏'
  expand.setAttribute('aria-label', expand.title)
  expand.innerHTML = active ? '<i data-lucide="minimize"></i>' : '<i data-lucide="maximize"></i>'
  createIcons({ icons: iconSet })
})

async function start() {
  const canvas = find('canvas')
  const stage = await gallery(canvas, (n) => {
    find('progress').value = n
  })
  const rotate = find('#spin')
  const camera = orbit(canvas, stage, () => rotate.setAttribute('aria-pressed', 'false'))
  function view(name) {
    camera.focus(name)
    for (const button of document.querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === name))
    }
  }
  for (const button of document.querySelectorAll('[data-view]')) {
    button.onclick = () => view(button.dataset.view)
    button.setAttribute('aria-pressed', String(button.dataset.view === 'whole'))
  }
  for (const button of document.querySelectorAll('[data-finish]')) {
    button.onclick = () => {
      find('.finish [aria-pressed=true]').setAttribute('aria-pressed', 'false')
      button.setAttribute('aria-pressed', 'true')
      find('#finish-name').textContent = button.title
      stage.finish(button.dataset.finish)
      camera.invalidate()
    }
  }
  rotate.onclick = () => {
    const active = rotate.getAttribute('aria-pressed') !== 'true'
    rotate.setAttribute('aria-pressed', String(active))
    camera.spin(active)
  }
  find('#plus').onclick = () => camera.move(0.78)
  find('#minus').onclick = () => camera.move(1 / 0.78)
  find('#reset').onclick = () => view('whole')

  window.addEventListener('keydown', (event) => {
    if (about.open || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.target.closest('a,button') && event.key === ' ') return
    const shortcuts = {
      ArrowLeft: () => camera.move(1, -0.2),
      ArrowRight: () => camera.move(1, 0.2),
      ArrowUp: () => camera.move(1, 0, -0.12),
      ArrowDown: () => camera.move(1, 0, 0.12),
      '+': () => camera.move(0.8),
      '-': () => camera.move(1.25),
      ' ': () => rotate.click(),
      r: () => view('whole'),
    }
    if (Object.hasOwn(shortcuts, event.key)) {
      event.preventDefault()
      shortcuts[event.key]()
    }
  })
  requestAnimationFrame(() => document.body.classList.add('ready'))
  try {
    await stage.refine()
    camera.invalidate()
    document.body.classList.add('detailed')
  } catch (error) {
    console.warn('精细网格加载失败', error)
    find('#notice').hidden = false
  }
}

start().catch((error) => {
  console.error(error)
  find('#loading span').textContent = '无法显示模型，请刷新页面或使用支持 WebGL 2 的浏览器。'
  find('progress').hidden = true
})
