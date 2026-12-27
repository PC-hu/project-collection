import { createMap } from './map.js'
import { ask } from './client.js'
import { local, readEdits } from './store.js'
import { createGuidance, gpsHeading } from './guidance.js'
import { distance, inDataBounds, project } from './engine/geo.js'
import { current, locationPoint, watch } from './position.js'
import { $, button, coords, dialog, element, icon, meters, minutes, select, toast } from './ui.js'
import './style.css'

const state = {
  from: { name: '深圳人才公园二期停车场', point: [113.941303, 22.508744] },
  to: { name: '世界之窗', point: [113.96926, 22.539768] },
  mode: 'drive', strategy: 'time', edits: [], changes: [],
  route: null, original: null, compare: true, selected: null, first: null,
}
const history = []
let ready = false, tab = 'plan', tool = 'road', search, session, guidance
let routeId = 0, searchId = 0, pickId = 0, nodesId = 0
let view
try {
  view = createMap()
} catch {
  $('#status').textContent = '地图不可用'
  $('#message').textContent = '无法启动地图，请开启浏览器 WebGL 2 和硬件加速后刷新。'
  throw new Error('MapLibre 初始化失败')
}

const draw = () => view.draw(state)
function overview() {
  const places = [state.from, state.to].filter(Boolean).map(p => p.point)
  view.overview(state.route?.coordinates ?? places)
}

function fold(value) {
  $('#panel').classList.toggle('folded', value)
  $('#fold').setAttribute('aria-label', value ? '展开面板' : '收起面板')
}
$('#fold').onclick = () => fold(!$('#panel').classList.contains('folded'))

function panels() {
  const editing = tab === 'edit'
  select('tab', tab)
  $('#planText').textContent = session ? '实时导航' : '路线规划'
  $('#editor').hidden = !editing
  $('#plan').hidden = editing || !!session
  $('#navigation').hidden = !session
  $('#summary').hidden = !!session || !!search || !!state.selected
  $('#start').hidden = editing || !state.route
  $('#options').hidden = !!search || !!state.selected
  $('#search').hidden = !search
  $('#selection').hidden = !state.selected && !state.first
  $('#endpoints').hidden = editing
  $('#apply').hidden = !editing || !state.selected
  $('#warning').hidden = !state.edits.some(e => e.type === 'virtual') && !(editing && tool === 'virtual')
}

function fields() {
  for (const key of ['from', 'to']) {
    if (search !== key) $('#' + key).value = state[key]?.name ?? ''
    view.marker(key, key === 'from' && session ? null : state[key])
  }
}

function displayRoute(message) {
  const { route, original } = state
  $('#message').hidden = !message
  $('#message').textContent = message
  $('#start').disabled = !route
  $('#numbers').hidden = !route
  if (route) {
    $('#duration').replaceChildren(element('b', Math.ceil(route.duration / 60)), '分钟')
    $('#distance').textContent = meters(route.distance)
  }
  $('#original').hidden = !state.edits.length || !!session || (!route && !original)
  $('#compare').disabled = !original
  $('#originalText').textContent = original
    ? '原始路线 · ' + minutes(original.duration) + ' · ' + meters(original.distance)
    : '原始路网无可行路线'
  panels()
  draw()
}

async function plan(fit = false) {
  const id = ++routeId
  const { from, to, mode, strategy, edits } = state
  state.route = state.original = guidance = null
  fields()
  const start = session ? session.point : from?.point
  if (!ready || !start || !to) {
    displayRoute(!ready ? '正在加载深圳路网…' : '请选择起点和终点')
    return
  }
  displayRoute('正在规划路线…')
  if (session) {
    session.plannedFrom = start
    navigateText('正在规划路线…')
  }
  try {
    const result = await ask('route', { from: start, to: to.point, mode, strategy, edits })
    if (id !== routeId) return
    Object.assign(state, result)
    const message = state.route ? '' : '无可行路线，请更换选点、出行方式或检查路网修改'
    if (state.route) guidance = createGuidance(state.route, mode)
    displayRoute(message)
    if (session) {
      if (guidance) progress(session.fix)
      else navigateText(message)
    } else if (fit) overview()
  } catch (error) {
    if (id !== routeId) return
    displayRoute(error.message)
    if (session) navigateText(error.message)
  }
}

$('#compare').onchange = event => {
  state.compare = event.target.checked
  draw()
}
$('#steps').onclick = () => {
  const list = dialog('路线详情')
  for (const step of guidance.steps) {
    list.append(button(step.text, () => {
      $('#dialog').close()
      view.focus(step.point, 17.3)
    }, step.type, step.distance ? meters(step.distance) : ''))
  }
}

function endSearch() {
  searchId++
  search = null
  $('#from').blur()
  $('#to').blur()
  fields()
  panels()
}

function setPlace(key, place) {
  state[key] = place
  endSearch()
  cancelPick()
  plan(true)
}

async function showSearch(value) {
  const id = ++searchId, key = search
  const list = $('#results')
  list.replaceChildren()
  const query = value.trim()
  if (!query) {
    list.append(button('我的位置', () => locate(key), 'LocateFixed'),
      button('在地图上选点', () => {
        $('#' + key).blur()
        toast('在地图上点选' + (key === 'from' ? '起点' : '终点'))
      }, 'MapPin'))
    return
  }
  const point = query.split(/[,，\s]+/).map(Number)
  const matches = point.length === 2 && point[0] > 113 && point[0] < 116 && point[1] > 22 && point[1] < 24
    ? [{ point, name: coords(point) }]
    : await ask('search', query)
  if (id !== searchId) return
  for (const match of matches) {
    list.append(button(match.name, () => setPlace(key, match), 'MapPin', coords(match.point)))
  }
  if (!matches.length) list.append(element('p', '未找到地点，请换个关键词或直接在地图点选'))
}

for (const key of ['from', 'to']) {
  const input = $('#' + key)
  input.onfocus = () => {
    if (!ready) return input.blur()
    cancelPick()
    search = key
    fields()
    input.select()
    $('#searchTitle').textContent = key === 'from' ? '选择起点' : '选择终点'
    panels()
    showSearch('')
  }
  input.oninput = () => showSearch(input.value)
  input.onkeydown = e => {
    if (e.key === 'Escape') endSearch()
    if (e.key === 'Enter' && !e.isComposing && input.value.trim()) $('#results button')?.click()
  }
}
$('#cancelSearch').onclick = endSearch
$('#myPlace').onclick = () => locate('from')
$('#clear').onclick = () => setPlace('to', null)
$('#swap').onclick = () => {
  const from = state.from
  state.from = state.to
  setPlace('to', from)
}

for (const key of ['mode', 'strategy']) {
  for (const button of document.querySelectorAll('[data-' + key + ']')) {
    button.onclick = async () => {
      if (!ready || state[key] === button.dataset[key]) return
      select(key, state[key] = button.dataset[key])
      if (key === 'mode' && state.edits.length) await refreshChanges()
      plan(true)
    }
  }
}

function cancelPick() {
  pickId++
  state.first = state.selected = null
  panels()
  draw()
}
$('#cancelPick').onclick = cancelPick
for (const btn of document.querySelectorAll('[data-end]')) {
  btn.onclick = () => setPlace(btn.dataset.end, state.selected)
}

const hints = {
  road: '在地图上点选一段道路，确认后双向禁行。',
  node: '点击地图上的路口禁行。放大后可查看路网节点。',
  virtual: '在地图上依次点选两端，直线连接，双向通行。',
}
function switchTab(next, method = tool) {
  tab = next
  tool = method
  endSearch()
  cancelPick()
  fold(false)
  if (tab === 'edit' && session) follow(false)
  $('#hint').textContent = hints[tool]
  select('tool', tool)
  $('#sheet').scrollTop = 0
  refreshNodes()
}

for (const btn of document.querySelectorAll('[data-tab]')) btn.onclick = () => switchTab(btn.dataset.tab)
for (const btn of document.querySelectorAll('[data-tool]')) btn.onclick = () => switchTab('edit', btn.dataset.tool)

async function refreshNodes() {
  const id = ++nodesId
  if (tab !== 'edit' || tool !== 'node' || view.map.getZoom() < 15.5 || !ready) {
    view.showNodes([])
    return
  }
  const bounds = view.map.getBounds().toArray().flat()
  const nodes = await ask('nodes', bounds)
  if (id === nodesId) view.showNodes(nodes)
}
view.map.on('moveend', refreshNodes)

// A tap on the highlighted itinerary means the visible road, even when a
// parallel footpath or a flyover is a little closer to the pointer.
function routeHit(point) {
  if (!state.route) return null
  const pixel = view.map.project(point)
  let best = null
  for (const edge of state.route.edges) {
    if (edge.type !== 'road') continue
    const hit = project(point, edge.coordinates)
    if (!hit || hit.distance > 50 || (best && best.distance <= hit.distance)) continue
    if (pixel.dist(view.map.project(hit.point)) <= 6) best = { ...hit, id: edge.id }
  }
  return best
}

async function pick(point) {
  if (!ready || (session && tab === 'plan')) return
  const id = ++pickId
  const editing = tab === 'edit'
  fold(false)
  try {
    if (editing && tool === 'virtual') {
      if (!inDataBounds(point)) return toast('请在深圳路网范围内选择虚拟道路端点')
      state.selected = null
      panels()
      draw()
      if (!state.first) {
        state.first = point
        $('#selectionText').textContent = '已选第一点，请在地图上选第二点'
      } else {
        const edit = { type: 'virtual', from: state.first, to: point }
        const [item] = await ask('overlays', [edit], state.mode)
        if (id !== pickId) return
        state.selected = item
        $('#selectionText').textContent = '虚拟道路 · 含接驳 ' + meters(item.distance)
        $('#apply').textContent = '添加虚拟道路'
      }
    } else {
      const route = editing && tool === 'road' && routeHit(point)
      const hit = route
        ? { ...await ask('segment', route.id), point: route.point, distance: route.distance }
        : await ask('pick', point, editing ? tool : 'road')
      if (id !== pickId) return
      if (!editing) {
        const place = { point, name: hit && hit.distance < 100 ? hit.name + '附近' : coords(point) }
        if (search) return setPlace(search, place)
        state.selected = place
        $('#selectionText').textContent = place.name
      } else {
        if (!hit || hit.distance > 120) throw new Error('附近没有可选的道路或节点，请放大后重试')
        state.selected = hit
        $('#selectionText').textContent = hit.name
        const exists = state.edits.some(e => e.type === tool && e.id === hit.id)
        $('#apply').textContent = exists ? '解除禁行' : tool === 'road' ? '确认拉黑道路' : '确认拉黑节点'
      }
    }
    panels()
    draw()
    $('#selection').scrollIntoView({ block: 'nearest' })
  } catch (error) { toast(error.message) }
}
view.map.on('click', e => pick(e.lngLat.toArray()))

function backup(edits) {
  return { format: 1, graph: __GRAPH__, edits }
}

function storageError(message = '浏览器存储不可用，修改仅在本次页面有效，请导出备份。') {
  $('#storage').textContent = message
  $('#storage').hidden = false
}

function showChanges() {
  const list = $('#changes')
  list.replaceChildren()
  const n = state.edits.length
  $('#count').textContent = n
  $('#count').hidden = !n
  $('#undo').disabled = !history.length
  $('#reset').disabled = !n
  if (!n) list.append(element('p', '暂无修改'))
  for (const [i, item] of state.changes.entries()) {
    const row = element('div', '', 'row ' + item.type)
    const virtual = item.type === 'virtual'
    const remove = button(virtual ? '删除' : '解除', () => change(state.edits.filter((_, j) => i !== j)))
    remove.className = 'link'
    row.append(button(virtual ? '虚拟路 · ' + meters(item.distance) : item.name, () => {
      cancelPick()
      view.overview(item.coordinates)
    }, item.type), remove)
    list.append(row)
  }
  panels()
}

async function refreshChanges() {
  const { edits, mode } = state
  const changes = await ask('overlays', edits, mode)
  if (edits !== state.edits || mode !== state.mode) return
  state.changes = changes
  showChanges()
}

async function change(next, undo = false) {
  if (!ready) return
  try {
    const edits = readEdits(backup(next), __GRAPH__)
    const changes = await ask('overlays', edits, state.mode)
    if (undo) history.pop()
    else history.push(state.edits)
    if (history.length > 50) history.shift()
    Object.assign(state, { edits, changes })
    cancelPick()
    showChanges()
    local('edits', backup(edits)).then(() => { $('#storage').hidden = true }, () => storageError())
    plan()
    toast(session ? '路网已修改，正在从当前位置重算' : '已更新路网')
  } catch (error) { toast(error.message) }
}
$('#apply').onclick = () => {
  const item = state.selected
  if (!item) return
  const exists = tool !== 'virtual' && state.edits.find(e => e.type === tool && e.id === item.id)
  change(exists ? state.edits.filter(e => e !== exists) : [...state.edits, item])
}
$('#undo').onclick = () => change(history.at(-1), true)
$('#reset').onclick = () => {
  if (confirm('恢复原始路网并移除全部修改？')) change([])
}
$('#export').onclick = () => {
  const a = element('a', '')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(backup(state.edits))], { type: 'application/json' }))
  a.download = '深圳路网.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
$('#import').onclick = () => $('#file').click()
$('#file').onchange = async event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    if (file.size > 1e6) throw new Error('备份文件过大')
    const edits = readEdits(JSON.parse(await file.text()), __GRAPH__)
    if (!state.edits.length || confirm('用导入的路网替换当前修改？')) change(edits)
  } catch (error) { toast(error instanceof SyntaxError ? '请选择有效的 JSON 备份' : error.message) }
}

function mapBearing() {
  return session.orientation === 'heading' ? session.heading ?? 0 : 0
}

function centerOnPosition() {
  if (session?.follow && session.position) view.focus(session.position, 17, mapBearing())
}

// Keep the raw fix for rerouting, but resume following at the marker's snapped position.
function showPosition(info) {
  session.position = info?.point ?? session.point
  session.heading = session.gpsHeading ?? info?.heading ?? session.heading
  view.locate(session.position, session.heading)
  centerOnPosition()
}

function follow(active) {
  if (!session) return
  session.follow = active
  $('#follow').textContent = active ? '正在跟随' : '回到当前位置'
  $('#follow').prepend(icon('LocateFixed'))
  centerOnPosition()
}

for (const btn of document.querySelectorAll('[data-orientation]')) {
  btn.onclick = () => {
    select('orientation', session.orientation = btn.dataset.orientation)
    if (session.follow) centerOnPosition()
    else view.map.rotateTo(mapBearing())
  }
}

new ResizeObserver(() => {
  document.documentElement.style.setProperty('--panel-height', $('#panel').offsetHeight + 'px')
  centerOnPosition()
}).observe($('#panel'))
view.map.on('resize', centerOnPosition)

function navigateText(message, title = '实时导航', direction = 'start') {
  $('#direction').replaceChildren(icon(direction))
  $('#turnIn').textContent = title
  $('#instruction').textContent = message
  $('#remaining').textContent = ''
  $('#eta').textContent = ''
}

function progress(fix) {
  const info = guidance.update(fix, true)
  if (info.reroute) {
    toast('已偏离路线，正在重新规划')
    plan()
  } else if (info.arrived) {
    session.stop()
    navigateText(state.to.name, '已到达目的地', 'arrive')
    toast('已到达目的地')
  } else {
    navigateText(info.offRoute ? '正在确认当前位置' : info.next.text,
      info.offRoute ? '可能偏离路线' : meters(info.metersToTurn) + '后', info.next.type)
    $('#remaining').textContent = meters(info.remainingDistance) + ' · ' + minutes(info.remainingSeconds)
    const eta = new Date(Date.now() + info.remainingSeconds * 1000)
    $('#eta').textContent = '预计 ' + eta.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + ' 到达'
  }
  showPosition(info)
}

function onFix(fix) {
  session.fix = fix
  session.point = locationPoint(fix)
  session.gpsHeading = gpsHeading(fix.coords, session.gpsHeading)
  if (guidance) return progress(fix)
  showPosition()
  // After an unreachable result, retry when the walker/vehicle moves to a different road.
  if (!session.plannedFrom || distance(session.plannedFrom, session.point) > 35) plan()
}

function stop() {
  session.stop()
  if (session.position) view.locate(session.position)
  session = null
  view.map.resetNorth()
  switchTab('plan')
  plan(true)
}
$('#stop').onclick = stop
$('#start').onclick = () => {
  if (!ready || !state.route) return
  try {
    const release = watch(state.mode, onFix, (message, denied) => {
      if (denied) stop()
      else navigateText(message, '等待定位')
      toast(message)
    })
    session = { stop: release, orientation: 'heading' }
    select('orientation', session.orientation)
    guidance = null
    follow(true)
    panels()
    fields()
    navigateText('请允许浏览器获取当前位置', '正在定位')
  } catch (error) { toast(error.message) }
}
$('#follow').onclick = () => follow(true)
view.map.on('dragstart', () => follow(false))
view.map.on('zoomstart', event => { if (event.originalEvent) follow(false) })

async function locate(key) {
  if (session) return follow(true)
  try {
    toast('正在定位…')
    const fix = await current()
    const point = locationPoint(fix)
    if (!inDataBounds(point)) {
      toast('当前位置在深圳路网范围之外')
      return
    }
    view.locate(point)
    if (key) setPlace(key, { name: '我的位置', point })
    else view.focus(point)
    toast('定位精度约 ' + meters(fix.coords.accuracy))
  } catch (error) { toast(error.message) }
}
$('#locate').onclick = () => locate()
$('#overview').onclick = () => {
  follow(false)
  overview()
}
$('#zoomIn').onclick = originalEvent => view.map.zoomIn({}, { originalEvent })
$('#zoomOut').onclick = originalEvent => view.map.zoomOut({}, { originalEvent })

async function boot() {
  const url = new URL(import.meta.env.BASE_URL + 'data/graph.bin.gz?v=' + __GRAPH__, location.href)
  const loaded = view.map.isStyleLoaded() || view.map.once('style.load')
  await Promise.all([ask('init', url.href), loaded])
  const data = await local('edits').catch(() => storageError())
  if (data) {
    try {
      state.edits = readEdits(data, __GRAPH__)
      await refreshChanges()
    } catch {
      state.edits = []
      storageError('原有修改与当前路网不兼容，未加载。')
    }
  }
  ready = true
  $('#status').textContent = '路网就绪'
  $('#status').className = 'ready'
  showChanges()
  refreshNodes()
  await plan(true)
}
fields()
view.overview([state.from.point, state.to.point], 0)
$('#hint').textContent = hints.road
view.map.on('error', e => {
  console.error(e.error)
  toast('部分地图未加载，请检查网络后重试')
})
boot().catch(error => {
  $('#status').textContent = '加载失败'
  $('#message').textContent = error.message + '，请刷新后重试'
})
