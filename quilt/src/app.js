import { arrange, connected, dimensions, fits, normalize, onGrid, photo, turn } from './pieces.js'
import { definitions, fabrics, patch, serial, swatches } from './fabric.js'
import { presets } from './presets.js'
import { icon } from './icons.js'

const $ = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const boards = all('[data-board]')
const storeKey = 'quilt.v1'
let state = { pieces: arrange(presets[0]), preset: 0, numbered: false, next: 1 }
try {
  const saved = JSON.parse(localStorage.getItem(storeKey))
  if (Number.isSafeInteger(saved?.next) && saved.pieces.every(p =>
    /^(?:[A-Pa-q1-5]|X\d+)$/.test(p.id) && [-1,0,1].includes(p.board) &&
    (p.x === undefined || Number.isInteger(p.x)) && (p.y === undefined || Number.isInteger(p.y)) &&
    p.cells.length && p.cells.every(c => c.length === 2 && c.every(Number.isInteger))
  )) state = saved
} catch { /* Play without persistence when storage is disabled. */ }

let selected, activeBoard = 0, drag, timer
const past = [], future = []
const current = () => state.pieces.find(p => p.id === selected)
const isCustom = p => p.id.startsWith('X')
$('#defs').innerHTML = definitions()
all('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon))
$('#presets').innerHTML = presets.map((_,i) => `<button data-preset="${i}">拼法${'一二三四五'[i]}</button>`).join('')
$('#maps').innerHTML = photo.map((grid,i) => `<figure>
  <svg viewBox="-12 -12 ${grid[0].length*100+24} ${grid.length*100+24}">
    ${onGrid(grid,i).map(p => patch(p,true)).join('')}
    ${i?'':'<rect x="0" y="300" width="900" height="900" fill="none" stroke="#3e2920" stroke-width="11" stroke-dasharray="22 12"/>'}
  </svg><figcaption>照片${i?'下':'上'}盘 · ${i?81:90} 格</figcaption></figure>`).join('')

function toast(message) {
  clearTimeout(timer)
  $('#toast').hidden = false
  $('#toast').textContent = message
  timer = setTimeout(() => $('#toast').hidden = true, 2300)
}

function render() {
  const { pieces, preset, numbered } = state
  const chosen = current()
  $('#numbers').setAttribute('aria-checked', numbered)
  $('#undo').disabled = !past.length
  $('#redo').disabled = !future.length
  all('[data-preset]').forEach((b,i) => b.setAttribute('aria-pressed', i === preset))
  boards.forEach((svg,i) => {
    const placed = pieces.filter(p => p.board === i)
    const count = placed.reduce((sum,p) => sum+p.cells.length, 0)
    const tab = all('[data-tab]')[i]
    tab.setAttribute('aria-pressed', i === activeBoard)
    tab.querySelector('.score').innerHTML = `${count} / 81 ${count===81?icon('check'):''}`
    svg.parentElement.classList.toggle('active', activeBoard === i)
    svg.innerHTML = '<rect width="900" height="900" fill="url(#grid)"/>' +
      placed.map(p => patch(p, numbered, p === chosen)).join('')
  })
  const stock = pieces.filter(p => p.board === -1)
  const empty = 162 - pieces.filter(p => p.board !== -1).reduce((sum,p) => sum+p.cells.length,0)
  $('#count').textContent = stock.length
  $('#clear').disabled = empty === 162
  $('#tray').classList.toggle('expanded', stock.length > 4)
  $('#stock').innerHTML = stock.map(p => {
    const [w,h] = dimensions(p.cells)
    const scale = Math.min(24, 78/Math.max(w,h))
    return `<button data-id="${p.id}" aria-label="拼块 ${serial(p.id)}，${p.cells.length} 格" aria-pressed="${chosen===p}">
      <svg width="${w*scale}" height="${h*scale}" viewBox="0 0 ${w*100} ${h*100}">${patch({...p,x:0,y:0},numbered)}</svg></button>`
  }).join('') || '所有拼块已放入棋盘'
  $('#result').innerHTML = `<strong>${empty ? '还差 '+empty+' 格' : icon('check')+'双盘已拼满'}</strong>
    <span>已用 ${pieces.length-stock.length} / ${pieces.length} 块 · 剩余 ${stock.reduce((n,p)=>n+p.cells.length,0)} 格</span>`
  $('#tools').hidden = !chosen
  if (chosen) {
    const [w,h] = dimensions(chosen.cells)
    $('#mini').setAttribute('viewBox', `0 0 ${w*100} ${h*100}`)
    $('#mini').innerHTML = patch({...chosen,x:0,y:0})
    $('#selection').textContent = serial(chosen.id)+' 号 · '+chosen.cells.length+' 格'
    $('#take').hidden = chosen.board < 0
    $('#delete').hidden = !isCustom(chosen)
  }
  try { localStorage.setItem(storeKey, JSON.stringify(state)) } catch { /* Session only. */ }
}

function commit(pieces, preset = -1, id = null) {
  past.push(state)
  if (past.length > 100) past.shift()
  future.length = 0
  selected = id
  state = { ...state, pieces, preset }
  render()
}
function restore(from, to) {
  if (!from.length) return
  to.push(state)
  state = { ...from.pop(), numbered: state.numbered }
  selected = null
  render()
}
function change(piece, keepSelection = false) {
  commit(state.pieces.map(p => p.id===piece.id ? piece : p), -1, keepSelection ? piece.id : null)
}
function select(id) {
  selected = id === selected ? null : id
  render()
  if (current()?.board === -1) revealBoard()
}
function transform(flip) {
  if (!current()) return
  const piece = { ...current(), cells: turn(current().cells, flip) }
  if (piece.board >= 0 && !fits(state.pieces,piece)) {
    piece.board = -1
    toast('原位放不下，已移至待用区')
  }
  change(piece, true)
  revealBoard()
}
function revealBoard() {
  const top = $('.boardHeads').getBoundingClientRect().top
  if (top < 0) window.scrollBy(0, top-12)
}
function take() {
  if (current()?.board >= 0) {
    change({ ...current(), board:-1 }, true)
    revealBoard()
  }
}

$('#undo').onclick = () => restore(past, future)
$('#redo').onclick = () => restore(future, past)
$('#clear').onclick = () => commit(state.pieces.map(p => ({...p,board:-1})))
$('#rotate').onclick = () => transform(false)
$('#flip').onclick = () => transform(true)
$('#cancel').onclick = () => select(null)
$('#delete').onclick = () => commit(state.pieces.filter(p => p.id!==selected))
$('#take').onclick = take
$('#numbers').onclick = () => { state.numbered = !state.numbered; render() }
$('#showNumbers').onclick = () => { state.numbered = true; render(); $('#guide').close() }
all('[data-preset]').forEach((btn,i) => btn.onclick = () => {
  commit(arrange(presets[i],state.pieces.filter(isCustom)), i)
  if (i===1) toast('06 号需翻面，下盘保持原样')
})
all('[data-tab]').forEach((btn,i) => btn.onclick = () => { activeBoard = i; render() })
all('[data-modal]').forEach(btn => btn.onclick = () => {
  if (btn.dataset.modal==='editor') resetDrawing()
  $('#'+btn.dataset.modal).showModal()
})
all('[data-close]').forEach(btn => btn.onclick = () => btn.closest('dialog').close())

function boardAt(x,y) {
  return boards.find(svg => {
    const box = svg.getBoundingClientRect()
    return box.width && x>=box.left && x<=box.right && y>=box.top && y<=box.bottom
  })
}
function position(svg, x, y) {
  const box = svg.getBoundingClientRect()
  return [Math.floor((x-box.left)*9/box.width), Math.floor((y-box.top)*9/box.height)]
}
function place(candidate) {
  if (!fits(state.pieces,candidate)) return toast('这里放不下，请避开其他拼块和边界')
  activeBoard = candidate.board
  change(candidate)
}

$('main').addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || drag) return
  const { clientX:x, clientY:y, target } = event
  const id = target.closest('[data-id]')?.dataset.id
  const svg = boardAt(x,y)
  if (!id && svg && current()) {
    const [col,row] = position(svg,x,y)
    place({ ...current(), board:+svg.dataset.board, x:col-current().cells[0][0], y:row })
    return
  }
  if (!id) return
  const piece = state.pieces.find(p => p.id===id)
  const [w,h] = dimensions(piece.cells)
  const box = svg ? svg.getBoundingClientRect() : target.closest('button').querySelector('svg').getBoundingClientRect()
  const size = box.width / (svg ? 9 : w)
  const dx = (x-box.left)/size - (svg ? piece.x : 0)
  const dy = (y-box.top)/size - (svg ? piece.y : 0)
  const anchor = piece.cells.find(([a,b]) => a===Math.floor(dx) && b===Math.floor(dy)) || piece.cells[0]
  drag = { x,y,piece,w,h,anchor, pointer:event.pointerId }
  $('main').setPointerCapture(event.pointerId)
})

function updateDrag(event) {
  if (!drag || drag.pointer!==event.pointerId) return
  const { clientX:x, clientY:y } = event
  const { piece,w,h,anchor:[a,b] } = drag
  if (!drag.ghost) {
    if (Math.hypot(x-drag.x,y-drag.y)<5) return
    const ghost = document.createElement('div')
    ghost.id = 'ghost'
    ghost.innerHTML = `<svg viewBox="0 0 ${w*100} ${h*100}">${patch({...piece,x:0,y:0})}</svg>`
    document.body.append(ghost)
    drag.ghost = ghost
    document.querySelector(`main [data-id="${piece.id}"]`).classList.add('moving')
  }
  const svg = boardAt(x,y)
  const box = (svg || $('.active [data-board]')).getBoundingClientRect()
  const size = box.width/9
  const [col,row] = svg ? position(svg,x,y) : [0,0]
  drag.drop = svg && { ...piece, board:+svg.dataset.board, x:col-a, y:row-b }
  const tray = $('#tray').getBoundingClientRect()
  drag.returning = x>=tray.left && x<tray.right && y>=tray.top && y<tray.bottom
  $('#tray').classList.toggle('drop',drag.returning)
  const ghost = drag.ghost
  ghost.classList.toggle('invalid', !!svg && !fits(state.pieces,drag.drop))
  ghost.style.width = w*size+'px'
  ghost.style.left = (svg ? box.left+(col-a)*size : x-(a+.5)*size)+'px'
  ghost.style.top = (svg ? box.top+(row-b)*size : y-(b+.5)*size)+'px'
}
function stopDrag(event) {
  if (!drag || drag.pointer!==event.pointerId) return
  const { ghost,drop,piece,returning } = drag
  drag = null
  ghost?.remove()
  $('.moving')?.classList.remove('moving')
  $('#tray').classList.remove('drop')
  if (event.type!=='pointerup') return
  if (!ghost) select(piece.id)
  else if (drop) place(drop)
  else if (returning && piece.board>=0) change({...piece,board:-1})
  else if (!returning) toast('请放在棋盘或待用区内')
}
$('main').onpointermove = updateDrag
$('main').onpointerup = $('main').onlostpointercapture = $('main').onpointercancel = stopDrag
$('#stock').onclick = event => {
  if (!event.detail && event.target.closest('button')) select(event.target.closest('button').dataset.id)
}
document.addEventListener('keydown', e => {
  if ($('dialog[open]') || drag) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='z') {
    e.preventDefault()
    $(e.shiftKey?'#redo':'#undo').click()
  } else if (current()) {
    if (e.key==='Escape') select(null)
    if (e.key==='Delete' || e.key==='Backspace') take()
    if (e.key.toLowerCase()==='r') transform(false)
    if (e.key.toLowerCase()==='f') transform(true)
  }
})

let fabric, drawing, paint
const pad = $('#drawing')
for (const selector of ['#cols','#rows']) {
  for (let i=1;i<=9;i++) $(selector).add(new Option(i,i))
  $(selector).onchange = () => {
    drawing = drawing.filter(([x,y])=>x<+$('#cols').value && y<+$('#rows').value)
    draw()
  }
}
function resetDrawing() {
  drawing = []
  fabric = swatches[0]
  $('#cols').value = $('#rows').value = 5
  draw()
}
function draw() {
  const w = +$('#cols').value, h = +$('#rows').value
  pad.style.gridTemplateColumns = 'repeat('+w+',1fr)'
  pad.style.width = w/Math.max(w,h,5)*100+'%'
  pad.innerHTML = Array.from({length:w*h},(_,i) =>
    `<button data-cell="${i}" aria-label="第 ${Math.floor(i/w)+1} 行，第 ${i%w+1} 列"></button>`).join('')
  $('#palette').innerHTML = swatches.map((id,i) =>
    `<button data-color="${id}" aria-label="花色 ${i+1}" style="background:${fabrics[id][0]}" aria-pressed="${fabric===id}"></button>`).join('')
  updateDrawing()
}
function updateDrawing() {
  const w = +$('#cols').value
  for (const btn of pad.children) {
    const filled = drawing.some(([x,y]) => x+y*w === +btn.dataset.cell)
    btn.setAttribute('aria-pressed',filled)
    btn.innerHTML = filled ? `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="${fabrics[fabric][0]}"/><rect width="100" height="100" fill="url(#${fabrics[fabric][1]})"/></svg>` : ''
  }
  $('#create').disabled = !connected(drawing)
  $('#feedback').textContent = !drawing.length ? '点按或拖动绘制' : !connected(drawing) ? '请让所有格子边相连' : '已选 '+drawing.length+' 格'
}
function paintCell(btn,start) {
  if (!btn) return
  const w = +$('#cols').value, i = +btn.dataset.cell
  const index = drawing.findIndex(([x,y])=>y*w+x===i)
  if (start) paint = index===-1
  if (paint && index===-1) drawing.push([i%w,Math.floor(i/w)])
  else if (!paint && index>=0) drawing.splice(index,1)
  else return
  updateDrawing()
}
pad.onpointerdown = e => {
  if (!e.isPrimary) return
  pad.setPointerCapture(e.pointerId)
  paintCell(e.target.closest('[data-cell]'),true)
}
pad.onpointermove = e => {
  if (!pad.hasPointerCapture(e.pointerId)) return
  const cell = document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]')
  if (cell) paintCell(cell,false)
}
pad.onclick = e => { if (!e.detail) paintCell(e.target.closest('[data-cell]'),true) }
$('#palette').onclick = e => { if (e.target.dataset.color) { fabric = e.target.dataset.color; draw() } }
$('#fill').onclick = () => {
  const w = +$('#cols').value
  drawing = Array.from(pad.children,(_,i)=>[i%w,Math.floor(i/w)])
  updateDrawing()
}
$('#erase').onclick = () => { drawing = []; updateDrawing() }
$('#create').onclick = () => {
  const id = 'X'+state.next++
  commit([...state.pieces,{ id, cells:normalize(drawing), board:-1, fabric }],-1,id)
  $('#editor').close()
  revealBoard()
  toast('已添加，点棋盘空格即可摆放')
}
render()
