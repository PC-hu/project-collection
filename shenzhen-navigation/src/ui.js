import {
  createElement, CarFront, Bike, Footprints, CircleHelp, ChevronRight, ChevronDown, Ban, LocateFixed,
  Navigation, Route, SquarePen, Layers, X, Plus, Minus, ArrowUpDown, Waypoints, Spline,
  Square, Timer, MoveHorizontal, Scan, Download, Upload, Undo2, MapPin, ArrowUpRight, ArrowUpLeft,
  CornerUpLeft, CornerUpRight, ArrowUp, CornerDownLeft, Flag,
} from 'lucide'

const icons = {
  CarFront, Bike, Footprints, CircleHelp, ChevronRight, ChevronDown, Ban, LocateFixed,
  Navigation, Route, SquarePen, Layers, X, Plus, Minus, ArrowUpDown, Waypoints, Spline,
  Square, Timer, MoveHorizontal, Scan, Download, Upload, Undo2, MapPin,
  road: Ban, node: Waypoints, virtual: Spline, start: Navigation, straight: ArrowUp, left: CornerUpLeft,
  right: CornerUpRight, 'slight-right': ArrowUpRight, 'slight-left': ArrowUpLeft, uturn: CornerDownLeft, arrive: Flag,
}
export const $ = selector => document.querySelector(selector)
export const icon = name => createElement(icons[name], { 'aria-hidden': 'true' })
for (const el of document.querySelectorAll('[data-icon]')) el.replaceWith(icon(el.dataset.icon))

export function element(tag, text, className) {
  const el = document.createElement(tag)
  el.textContent = text
  if (className) el.className = className
  return el
}

export function button(name, action, symbol, description) {
  const btn = element('button', name)
  if (symbol) btn.prepend(icon(symbol))
  if (description) btn.append(element('small', description))
  btn.onclick = action
  return btn
}

export function select(group, value) {
  for (const btn of document.querySelectorAll('[data-' + group + ']')) {
    btn.setAttribute('aria-pressed', btn.dataset[group] === value)
  }
}

export const meters = n => n < 1000 ? Math.round(n) + ' 米' : (n / 1000).toFixed(1) + ' 公里'
export const minutes = seconds => Math.ceil(seconds / 60) + ' 分钟'
export const coords = p => p.map(v => v.toFixed(5)).join(', ')

let timeout
export function toast(text) {
  clearTimeout(timeout)
  $('#toast').hidden = false
  $('#toast').textContent = text
  timeout = setTimeout(() => { $('#toast').hidden = true }, 3600)
}

export function dialog(title) {
  $('h2').textContent = title
  $('#content').replaceChildren()
  $('#dialog').showModal()
  return $('#content')
}
$('#dismiss').onclick = () => $('#dialog').close()
$('#info').onclick = () => {
  dialog('使用说明').innerHTML = `
    <b>规划路线</b><p>在输入框搜索地点或经纬度，也可以直接点地图。首次打开显示深圳人才公园二期停车场到世界之窗的路线。时间按道路等级和限速估算，未接入实时路况。</p>
    <b>自定义路网</b><p>选择工具后在地图点选。禁行对所有模式、两个方向生效。虚拟道路只在两端接入路网，紫色虚线包括接驳线。请核实实际通行条件。</p>
    <b>实时导航</b><p>需在 HTTPS 或本机打开并允许定位。开始后从实际位置重新规划。请保持页面在前台，遵守现场标志，驾车时请勿操作手机。</p>
    <b>数据与隐私</b><p>深圳及深汕特别合作区的静态路网不含跨市通道。定位只用于本地计算，修改保存在当前浏览器，可导出备份。</p>
    <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · ODbL 1.0 · Geofabrik 广东数据 · MapLibre GL JS</p>`
}
$('#layers').onclick = () => {
  $('#key').hidden = !$('#key').hidden
  $('#layers').setAttribute('aria-expanded', !$('#key').hidden)
}
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--panel-height', $('#panel').offsetHeight + 'px')
}).observe($('#panel'))
