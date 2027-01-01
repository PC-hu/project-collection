import { places, feathers } from './story.js'
import { height, routes } from './land.js'
import { clamp, seedRand, tau, cos, sin } from './geo.js'
const map = document.createElement('canvas'),
  size = 680,
  ratio = 3
map.width = map.height = size
export function drawChart() {
  const g = map.getContext('2d'),
    rand = seedRand(57)
  g.save()
  g.translate(340, 340)
  g.scale(ratio, ratio)
  g.fillStyle = '#57a6b9'
  g.fillRect(-120, -120, 240, 240)
  for (let x = -114; x <= 114; x += 0.62)
    for (let z = -114; z <= 114; z += 0.62) {
      let h = height(x, z),
        q = height(x + 0.71, z + 0.91) - h
      g.fillStyle =
        h < -4
          ? '#63b2c6'
          : h < -1
            ? '#7cd0d6'
            : h < 0
              ? '#b3e5dc'
              : h < 1.79
                ? '#f4e4b1'
                : h < 5
                  ? '#a9cf85'
                  : h < 9
                    ? '#8dc281'
                    : h < 12
                      ? '#77ab67'
                      : h < 16
                        ? '#77a471'
                        : '#9eb27c'
      g.fillRect(x, z, 0.82, 0.82)
      g.fillStyle = q < 0 ? '#234867' : '#fffde1'
      g.globalAlpha = clamp(Math.abs(q) * 0.302 + rand() * 0.05, 0, 0.27)
      g.fillRect(x, z, 0.84, 0.84)
      g.globalAlpha = 1
    }
  g.strokeStyle = '#ffebc2'
  g.lineWidth = 1.65
  g.lineCap = 'round'
  for (let [a, b] of routes) {
    let p = places[a],
      q = places[b]
    g.beginPath()
    g.moveTo(p.x, p.z)
    g.lineTo(q.x, q.z)
    g.stroke()
  }
  for (let j = 0; j < 900; j++) {
    let x = rand() * 216 - 108,
      z = rand() * 210 - 105
    if (height(x, z) < 2) continue
    g.fillStyle = x > 14 && z < -16 ? '#eeb8bd99' : x < -27 && z > 0 ? '#d8914499' : '#326b4c4d'
    g.beginPath()
    g.arc(x, z, 0.51 + rand() * 1.31, 0, tau)
    g.fill()
  }
  g.strokeStyle = '#fffae32b'
  g.lineWidth = 0.23
  for (let x = -100; x <= 100; x += 20) {
    g.beginPath()
    g.moveTo(x, -120)
    g.lineTo(x, 120)
    g.moveTo(-120, x)
    g.lineTo(120, x)
    g.stroke()
  }
  g.restore()
}
export function renderMap(canvas, s, b, mini = false, chosen = s.target) {
  const g = canvas.getContext('2d'),
    w = canvas.width,
    k = mini ? 4.3 : ratio,
    x0 = w / 2 - (mini ? b.x * k : 0),
    y0 = w / 2 - (mini ? b.z * k : 0)
  g.save()
  g.fillStyle = '#6ab6cd'
  g.fillRect(0, 0, w, w)
  g.translate(x0, y0)
  let l = (340 * k) / ratio
  g.drawImage(map, -l, -l, l * 2, l * 2)
  function diamond(x, z, r, col, border) {
    g.save()
    g.translate(x * k, z * k)
    g.rotate(0.785)
    g.fillStyle = col
    g.strokeStyle = border
    g.lineWidth = 2.8
    g.fillRect(-r, -r, 2 * r, 2 * r)
    g.strokeRect(-r, -r, 2 * r, 2 * r)
    g.restore()
  }
  g.lineJoin = 'round'
  for (let [i, [x, z]] of feathers.entries())
    if (!s.picked.includes(i)) diamond(x, z, mini ? 3.5 : 3.65, '#fff4a9', '#b08436')
  for (let [i, p] of places.entries()) {
    let goal = i === chosen
    if (goal) {
      g.beginPath()
      g.arc(p.x * k, p.z * k, 21, 0, tau)
      g.strokeStyle = 'white'
      g.lineWidth = 2.4
      g.stroke()
    }
    diamond(
      p.x,
      p.z,
      goal ? 11 : 9,
      goal ? '#ffb337' : s.visited.includes(i) ? '#226787' : '#796d55',
      '#fff7d6',
    )
    if (!mini) {
      g.font = 'bold 21px Microsoft YaHei'
      g.textAlign = 'center'
      g.fillStyle = 'white'
      g.strokeStyle = '#26485a'
      g.lineWidth = 5
      let y = p.z * k + (i === 2 ? -22 : 34)
      g.strokeText(p.name, p.x * k, y)
      g.fillText(p.name, p.x * k, y)
    }
  }
  g.translate(b.x * k, b.z * k)
  g.rotate(-b.yaw)
  g.beginPath()
  g.moveTo(0, -19)
  g.lineTo(13, 12)
  g.lineTo(0, 6)
  g.lineTo(-13, 12)
  g.closePath()
  g.fillStyle = '#22cded'
  g.strokeStyle = '#123758'
  g.lineWidth = 4
  g.stroke()
  g.fill()
  g.restore()
}
