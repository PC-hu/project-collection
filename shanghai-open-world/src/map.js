import { bank, bridges, columns, district, rows, stops } from './layout.js'

const tau = Math.PI * 2
function disk(c, x, y, size, color) {
  c.beginPath()
  c.arc(x, y, size, 0, tau)
  c.fillStyle = color
  c.fill()
}
function triangle(c, y, size, color) {
  c.beginPath()
  c.moveTo(0, y - size)
  c.lineTo(size * 0.77, y + size * 0.84)
  c.lineTo(0, y + size * 0.49)
  c.lineTo(-size * 0.77, y + size * 0.84)
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function cartography(blocks) {
  const base = document.createElement('canvas')
  base.width = 2200
  base.height = 2000
  const c = base.getContext('2d')
  c.translate(1100, 1000)
  function rect(x, z, w, d, paint) {
    c.fillStyle = paint
    c.fillRect(x - w / 2, z - d / 2, w, d)
  }
  rect(0, 0, 2200, 2000, '#c8d1c5')
  for (const { x, z, w, d } of blocks) rect(x, z, w, d, '#92a19f')
  rect(0, 0, bank * 2, 2000, '#479eb4')
  for (const x of [-1, 1]) {
    rect((bank + 12) * x, 0, 24, 2000, '#9fc686')
    rect((bank + 6) * x, 0, 5, 2000, '#fff7d6')
    for (const col of columns) rect(col * x, 0, 19, 1940, '#fff7e5')
    for (const z of rows) rect(578 * x, z, 790, 19, '#fff7e5')
  }
  for (const z of bridges) rect(0, z, 380, 22, '#fff2c7')
  for (const z of [64, 192, 320]) rect(260, z, 108, 97, '#8dbc7c')
  return base
}

export function setupMap(blocks, player, report, travel) {
  const base = cartography(blocks)
  const mini = document.querySelector('#mini').getContext('2d')
  const compass = document.querySelector('#bearing').getContext('2d')
  const overview = document.querySelector('#overview')
  const c = overview.getContext('2d')
  const place = document.querySelector('#place')
  const reading = document.querySelector('#reading')
  const list = document.querySelector('#destinations')
  const visited = new Set()
  try {
    for (const id of JSON.parse(localStorage.getItem('sh-roam:stops') || '[]')) if (stops[id]) visited.add(id)
  } catch { /* Storage can be unavailable in private browsing. */ }
  function drawMap() {
    c.drawImage(base, 0, 0, 1000, 890)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 37px sans-serif'
    c.fillStyle = '#284553a1'
    c.fillText('浦 西', 205, 645)
    c.fillText('浦 东', 785, 265)
    c.fillStyle = '#ffffffcf'
    c.font = 'bold 24px sans-serif'
    for (const [i, letter] of [...'黄浦江'].entries()) c.fillText(letter, 500, 430 + i * 36)
    for (const [id, stop] of stops.entries()) {
      const x = 500 + stop.x / 2.2, y = 445 + stop.z * 0.445
      disk(c, x, y, 19, '#fff9e7')
      disk(c, x, y, 16, visited.has(id) ? '#f25b27' : '#163445')
      c.fillStyle = 'white'
      c.fillText(id + 1, x, y + 1)
    }
    c.save()
    c.translate(500 + player.x / 2.2, 445 + player.z * 0.445)
    c.rotate(player.view)
    triangle(c, 0, 23, 'white')
    triangle(c, 0, 16, '#144ede')
    c.restore()
    document.querySelector('#score').textContent = visited.size + ' / ' + stops.length
    list.replaceChildren()
    stops.forEach((stop, id) => {
      const b = document.createElement('button')
      b.innerHTML = '<b>' + (id + 1) + '　' + stop.name + '</b><span>' + (visited.has(id) ? '✓' : '前往') + '</span>'
      if (visited.has(id)) b.className = 'visited'
      b.onclick = () => travel(stop)
      list.append(b)
    })
  }
  overview.onclick = event => {
    const rect = overview.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2200
    const z = ((event.clientY - rect.top) / rect.height - 0.5) * 2000
    const target = stops.reduce((best, pt) => Math.hypot(pt.x - x, pt.z - z) < Math.hypot(best.x - x, best.z - z) ? pt : best)
    if (Math.hypot(target.x - x, target.z - z) < 77) travel(target)
  }
  function update() {
    const { x, z, y, speed, view, mode } = player
    stops.forEach((stop, id) => {
      if (visited.has(id) || Math.hypot(x - stop.x, z - stop.z) > 24) return
      visited.add(id)
      try { localStorage.setItem('sh-roam:stops', JSON.stringify([...visited])) } catch {}
      if (id || visited.size > 1) report('足迹  ' + visited.size + ' / ' + stops.length + '　' + stop.name)
    })
    const range = mode === 'drive' ? 0.71 : mode === 'fly' ? 0.65 : 1.32
    mini.save()
    mini.translate(192, 192)
    mini.rotate(-view)
    mini.scale(range, range)
    mini.drawImage(base, -1100 - x, -1000 - z)
    mini.restore()
    for (const [i, pt] of stops.entries()) {
      if (Math.hypot(pt.x - x, pt.z - z) * range > 166 || visited.has(i)) continue
      const dx = ((pt.x - x) * Math.cos(view) + (pt.z - z) * Math.sin(view)) * range
      const dz = (-(pt.x - x) * Math.sin(view) + (pt.z - z) * Math.cos(view)) * range
      disk(mini, 192 + dx, 192 + dz, 12, '#fff')
      disk(mini, 192 + dx, 192 + dz, 8, '#ff742e')
    }
    mini.save()
    mini.translate(192, 192)
    const nx = -154 * Math.sin(view), nz = -154 * Math.cos(view)
    disk(mini, nx, nz, 23, '#132d3b')
    mini.font = '800 26px Arial'
    mini.fillStyle = '#fff'
    mini.textAlign = 'center'
    mini.fillText('N', nx, nz + 9)
    mini.shadowColor = '#132d3b99'
    mini.shadowBlur = 9
    triangle(mini, 0, 37, '#fffefa')
    triangle(mini, 0, 28, '#ff622b')
    mini.restore()
    compass.clearRect(0, 0, 640, 100)
    compass.save()
    compass.translate(320, 0)
    compass.shadowColor = '#071b2dc9'
    compass.shadowBlur = 6
    compass.shadowOffsetY = 2
    const heading = view * 180 / Math.PI
    for (let i = Math.floor(heading / 5) - 12; i <= Math.floor(heading / 5) + 12; i++) {
      const px = (i * 5 - heading) * 5.6
      compass.fillStyle = '#fff'
      compass.fillRect(px - 1, 60, 2, i % 3 ? 7 : 13)
      if (!(i % 9)) {
        compass.font = i % 18 ? '600 21px Arial' : '800 27px Arial'
        compass.textAlign = 'center'
        compass.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][((i / 9) % 8 + 8) % 8], px, 46)
      }
    }
    triangle(compass, 82, 10, '#ff642c')
    compass.restore()
    place.textContent = district(x, z).name
    reading.textContent = mode === 'walk' ? '' : mode === 'drive' ? Math.round(Math.abs(speed) * 3.6) + ' km/h' : Math.round(y) + ' m'
  }
  return { update, drawMap }
}
