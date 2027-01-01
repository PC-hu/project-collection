// Keep links and descriptions in the HTML so the directory works without scripts.
const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('hulab.' + key)) ?? fallback
  } catch {
    return fallback
  }
}

function save(key, value) {
  try {
    localStorage.setItem('hulab.' + key, JSON.stringify(value))
  } catch {
    // The controls still work for this visit when storage is disabled.
  }
}

function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark)
  $('.theme use').setAttribute('href', dark ? '#sun' : '#moon')
  $('.theme').setAttribute('aria-label', dark ? '切换至浅色模式' : '切换至深色模式')
}

setTheme(read('dark', false))
$('.theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark')
  setTheme(dark)
  save('dark', dark)
}

function setLayout(layout) {
  $('nav').classList.toggle('list', layout === 'list')
  for (const button of $$('[data-layout]')) {
    button.setAttribute('aria-pressed', button.dataset.layout === layout)
  }
}

setLayout(read('layout', 'grid'))
for (const button of $$('[data-layout]')) {
  button.onclick = () => {
    setLayout(button.dataset.layout)
    save('layout', button.dataset.layout)
  }
}

const search = $('input[type="search"]')
const hero = $('.hero')
const stored = read('saved', [])
const saved = new Set(Array.isArray(stored) ? stored : [])
let section = 'discover'
let category = 'all'

const entries = $$('nav li').map(item => {
  const link = item.querySelector('a')
  const id = link.getAttribute('href')
  const title = link.querySelector('strong').textContent
  const group = item.dataset.category
  const label = group ? $(`[data-filter="${group}"]`).textContent : '快捷链接'
  const keywords = [link.textContent, id, label, link.dataset.keywords, item.dataset.feature].join(' ').toLowerCase()
  const button = $('#save-control').content.firstElementChild.cloneNode(true)
  item.append(button)

  function updateButton() {
    button.setAttribute('aria-pressed', saved.has(id))
    button.setAttribute('aria-label', (saved.has(id) ? '取消收藏' : '收藏') + title)
  }

  updateButton()
  button.onclick = () => {
    if (saved.has(id)) saved.delete(id)
    else saved.add(id)
    save('saved', [...saved])
    updateButton()
    if (section === 'saved') render()
  }
  return { item, id, keywords, group }
})

function render() {
  const query = search.value.trim().toLowerCase()
  const discover = section === 'discover'
  let projects = 0
  let shortcuts = 0
  for (const { item, id, keywords, group } of entries) {
    item.hidden = (section === 'saved' && !saved.has(id)) ||
      (section === 'links' && !!group) ||
      (category !== 'all' && group !== category) ||
      !keywords.includes(query)
    if (!item.hidden) {
      if (group) projects++
      else shortcuts++
    }
  }

  for (const button of $$('[data-section]')) {
    button.setAttribute('aria-pressed', button.dataset.section === section)
  }
  for (const button of $$('[data-filter]')) {
    button.setAttribute('aria-pressed', button.dataset.filter === category)
  }
  hero.hidden = !discover || !!query
  $('.filters').hidden = !discover
  $('#section-title').hidden = discover
  $('#section-title').textContent = $('[data-section][aria-pressed="true"]').textContent
  $('.projects').hidden = !projects
  $('.shortcuts').hidden = !shortcuts
  $('.shortcuts h2').hidden = section === 'links'
  const total = projects + shortcuts
  const unit = query ? '结果' : { discover: '项目', saved: '收藏', links: '链接' }[section]
  const count = discover && !query ? projects : total
  $('.count').textContent = `${count} 个${unit}`
  $('.layout').hidden = !total

  $('.empty').hidden = total > 0
  if (!$('.empty').hidden) {
    $('.empty use').setAttribute('href', query ? '#search' : '#bookmark')
    $('.empty h2').textContent = query ? '没有匹配的结果' : '还没有收藏'
    $('.empty p').textContent = query ? '试试其他关键词，或查看全部项目。' : '点击书签图标，把常用项目和链接收藏在这里。'
  }
}

function openSection(name) {
  section = name
  category = 'all'
  search.value = ''
  search.placeholder = { discover: '搜索项目', saved: '搜索收藏', links: '搜索链接' }[name]
  render()
  window.scrollTo(0, 0)
}

for (const button of $$('[data-section]')) {
  button.onclick = () => openSection(button.dataset.section)
}
for (const button of $$('[data-filter]')) {
  button.onclick = () => {
    category = button.dataset.filter
    render()
  }
}
$('.empty button').onclick = () => openSection('discover')
search.oninput = () => {
  render()
  window.scrollTo(0, 0)
}
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.altKey && !event.metaKey && event.target !== search) {
    event.preventDefault()
    search.focus()
    search.select()
  }
})
render()

// The initial slide is also the no-script fallback.
const scene = $('.scene')
const intro = $('.intro')
const features = [{
  title: intro.querySelector('h2').textContent,
  text: intro.querySelector('p').textContent,
  href: intro.querySelector('a').getAttribute('href'),
  src: scene.getAttribute('src'),
  style: 'shanghai'
}]
for (const item of $$('[data-feature]')) {
  features.push({
    title: item.querySelector('strong').textContent,
    text: item.dataset.feature,
    href: item.querySelector('a').getAttribute('href'),
    src: item.querySelector('img').getAttribute('src'),
    style: item.querySelector('.cover').classList[1]
  })
}

let current = 0
const dots = features.map(({ title }, index) => {
  const dot = document.createElement('button')
  dot.setAttribute('aria-label', '展示' + title)
  dot.setAttribute('aria-current', index === current)
  dot.onclick = () => showSlide(index)
  $('.pager').append(dot)
  return dot
})

function showSlide(index) {
  current = (index + features.length) % features.length
  const feature = features[current]
  $('.slide').className = 'slide ' + feature.style
  scene.src = feature.src
  intro.querySelector('h2').textContent = feature.title
  intro.querySelector('p').textContent = feature.text
  intro.querySelector('a').setAttribute('href', feature.href)
  dots.forEach((dot, i) => dot.setAttribute('aria-current', i === current))
}

$('.prev').onclick = () => showSlide(current - 1)
$('.next').onclick = () => showSlide(current + 1)
hero.onkeydown = event => {
  if (event.key === 'ArrowLeft') showSlide(current - 1)
  if (event.key === 'ArrowRight') showSlide(current + 1)
}
let touch
hero.ontouchstart = event => { touch = event.touches.length === 1 ? event.touches[0] : null }
// Claim horizontal swipes so a fling doesn't suppress the next tap. Leave vertical scrolling native.
hero.addEventListener('touchmove', event => {
  if (!touch || !event.cancelable) return
  const point = event.touches[0]
  if (Math.abs(point.clientX - touch.clientX) > Math.abs(point.clientY - touch.clientY)) {
    event.preventDefault()
  }
}, { passive: false })
hero.ontouchend = event => {
  if (!touch) return
  const dx = event.changedTouches[0].clientX - touch.clientX
  const dy = event.changedTouches[0].clientY - touch.clientY
  if (Math.abs(dx) > Math.max(48, Math.abs(dy))) showSlide(current - Math.sign(dx))
  touch = null
}

document.documentElement.classList.add('js')
