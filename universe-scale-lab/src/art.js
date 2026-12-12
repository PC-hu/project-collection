// All drawings are centred at (0, 0) with a labelled span of 2 units.
// Background stars, glows and instrument marks are decorative.
function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
function disc(c, x, y, r, fill, ry = r) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x, y, r, ry, 0, 0, 2 * Math.PI)
  c.fill()
}
function line(c, color, width, ...coords) {
  c.beginPath()
  c.strokeStyle = color
  c.lineWidth = width
  for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1])
  c.stroke()
}
function ring(c, radius, color, width, y = radius) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.ellipse(0, 0, radius, y, 0, 0, Math.PI * 2)
  c.stroke()
}
function gradient(c, x, y, r, stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  stops.forEach(([t, col]) => g.addColorStop(t, col))
  return g
}
function glow(c, x, y, r, color) {
  disc(
    c,
    x,
    y,
    r,
    gradient(c, x, y, r, [
      [0, color],
      [1, color.slice(0, 7) + '00'],
    ]),
  )
}
function surface(w, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')
}

export function sky(canvas) {
  const { width: w, height: h } = canvas,
    c = canvas.getContext('2d')
  const rand = random(293)
  c.fillStyle = '#040810'
  c.fillRect(0, 0, w, h)
  c.globalCompositeOperation = 'screen'
  const size = Math.max(w, h)
  glow(c, w * 0.63, h * 0.42, size * 0.57, '#0c326060')
  for (let i = 0; i < 1200; i++) {
    const x = rand(),
      spread = rand() + rand() + rand() - 1.5
    const y = 0.8 - x * 0.52 + spread * 0.23 + 0.08 * Math.sin(8 * x)
    glow(c, x * w, y * h, size * (0.008 + rand() ** 3 * 0.12), i % 3 ? '#13468605' : '#5865ad06')
  }
  for (let i = 0; i < (w * h) / 320; i++) {
    const x = rand() * w,
      y = rand() * h,
      v = rand() ** 6
    c.globalAlpha = 0.12 + 0.77 * v
    const r = (0.22 + rand() * 0.55 + v * 0.48) * Math.min(devicePixelRatio, 1.6)
    if (v > 0.93) {
      glow(c, x, y, r * 5, '#559bff66')
      if (v > 0.988) {
        line(c, '#82baff90', 0.55, x - r * 5, y, x + r * 5, y)
        line(c, '#82baff90', 0.55, x, y - r * 5, x, y + r * 5)
      }
    }
    disc(c, x, y, r, i % 5 ? '#c4ddff' : '#ffeacf')
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
}

export const globe = new Image()
globe.src = new URL('./earth.jpg', import.meta.url).href

// Orthographic projection of NASA Blue Marble with a tilted light source.
function earth(c) {
  const n = 1024
  const map = surface(globe.naturalWidth, globe.naturalHeight)
  map.drawImage(globe, 0, 0)
  const { width: w, height: h } = map.canvas
  const tex = map.getImageData(0, 0, w, h).data
  const ctx = surface(n),
    frame = ctx.createImageData(n, n)
  for (let i = 0; i < n * n; i++) {
    const x = (((i % n) + 0.5) * 2) / n - 1,
      y = ((Math.floor(i / n) + 0.5) * 2) / n - 1
    if (x * x + y * y >= 1) continue
    const z = Math.sqrt(1 - x * x - y * y)
    const lon = Math.atan2(x, z * 0.96 + y * 0.28) + 1.32
    const lat = Math.asin(y * 0.96 - z * 0.28)
    const j =
      4 * (Math.floor((0.5 + lat / Math.PI) * h) * w + (Math.floor((0.5 + lon / (2 * Math.PI)) * w) % w))
    const sun = 0.4 * z - 0.76 * x - 0.54 * y
    const light = 0.022 + 0.95 * Math.max(0, sun + 0.08) ** 0.58
    const edge = (1 - z) ** 3 * Math.max(0.12, sun + 0.34)
    const air = (1 - z) ** 1.6 * Math.max(0.08, sun + 0.38)
    frame.data[4 * i] = tex[j] * light * 0.88 + 95 * edge + 1
    frame.data[4 * i + 1] = tex[j + 1] * light * 1.01 + 130 * air + 4
    frame.data[4 * i + 2] = tex[j + 2] * light * 1.24 + 270 * air + 12 + 19 * light
    frame.data[4 * i + 3] = 255
  }
  ctx.putImageData(frame, 0, 0)
  disc(
    c,
    0,
    0,
    1.47,
    gradient(c, 0, 0, 1.47, [
      [0, '#00000000'],
      [0.678, '#62caffde'],
      [0.69, '#398dff88'],
      [0.73, '#1167dd36'],
      [1, '#105ad000'],
    ]),
  )
  c.drawImage(ctx.canvas, -1, -1, 2, 2)
  ring(c, 1, '#aadfff65', 0.003)
}

function cosmos(c, universe, rand) {
  c.rotate(-0.36)
  c.scale(1, universe ? 1 : 0.58)
  disc(
    c,
    0,
    0,
    1,
    gradient(c, 0, 0, 1, [
      [0, '#5070bb77'],
      [0.85, '#45368622'],
      [1, '#74aaff55'],
    ]),
  )
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < (universe ? 650 : 320); i++) {
    const r = rand() ** 0.75 * 0.95
    const a = universe ? rand() * Math.PI * 2 : ((i % 4) * Math.PI) / 2 + 5 * r + rand() * 0.53
    const x = r * Math.cos(a),
      y = r * Math.sin(a)
    const color = i % 3 === 0 ? '#f69574' : '#6292ff'
    glow(c, x, y, 0.03 + 0.13 * rand(), color + '24')
    for (let j = 0; j < 60; j++) {
      const t = rand() * Math.PI * 2,
        d = rand() ** 2 * 0.095
      const u = x + Math.cos(t) * d,
        v = y + Math.sin(t) * d
      if (u * u + v * v < 1) disc(c, u, v, 0.0005 + rand() ** 6 * 0.005, j % 3 ? color + 'bb' : '#ffefcebb')
    }
  }
  if (!universe) {
    glow(c, 0, 0, 0.5, '#ffc388cb')
    glow(c, 0, 0, 0.23, '#fffeddff')
  } else ring(c, 1, '#9bcdffcc', 0.004)
}

function ball(c, id, rand) {
  const colors = {
    gold: ['#ffffdf', '#f4ad45', '#712009'],
    proton: ['#fffafa', '#c04e97', '#340d5e'],
    moon: ['#f8f5ee', '#908e92', '#121622'],
    sun: ['#fffbb3', '#ffb528', '#f05210'],
    coin: ['#f1f6fe', '#808fa7', '#323e56'],
    cell: ['#6c0b2e', '#ff4d57', '#8b102d'],
  }[id]
  if (id === 'sun') glow(c, 0, 0, 1.5, '#ff9320ff')
  const offset = ['sun', 'cell'].includes(id) ? 0 : -0.42
  disc(
    c,
    0,
    0,
    1,
    gradient(c, offset, offset, offset ? 1.51 : 1, [
      [0, colors[0]],
      [0.68, colors[1]],
      [1, colors[2]],
    ]),
  )
  c.clip()
  for (let i = 0; i < 12000; i++) {
    const x = rand() * 2 - 1,
      y = rand() * 2 - 1
    if (id === 'moon' && i % 65 === 0) {
      const r = 0.08 * rand() ** 3
      disc(c, x, y, r, '#ffffff32')
      disc(c, x - 0.18 * r, y - 0.2 * r, r, '#13132555')
    }
    disc(c, x, y, 0.001 + rand() * 0.013, i % 2 ? '#070a260c' : '#ffffff19')
  }
  if (id === 'coin') {
    ring(c, 0.95, '#e8f0ff', 0.024)
    ring(c, 0.87, '#59677a', 0.008)
    c.textAlign = 'center'
    c.fillStyle = '#394462'
    c.font = 'bold .79px serif'
    c.fillText('10¢', 0, 0.25)
  }
}

function symbol(c, id, rand) {
  if (id === 'planck' || id === 'quark') {
    for (let i = 0; i < 19; i++) {
      c.rotate(Math.PI / 19)
      ring(c, 0.94, '#83dfff77', 0.004, 0.36)
    }
    glow(c, 0, 0, 0.85, '#41c4ff99')
    if (id === 'quark') c.setLineDash([0.04, 0.03])
    line(c, '#e4ffff', 0.01, -1, 0, 1, 0)
    for (const x of [-1, 1]) line(c, '#e4ffff', 0.01, x, -0.08, x, 0.08)
  } else if (id === 'dna') {
    for (let i = -15; i <= 15; i++) {
      const y = i * 0.061,
        x = Math.sin(y * 4) * 0.956
      line(c, '#75cdde', 0.016, -x, y, x, y)
      disc(c, x, y, 0.044, '#44d9bf')
      disc(c, -x, y, 0.044, '#869bff')
    }
  } else if (id === 'hair') {
    for (let i = 0; i < 540; i++) {
      const x = rand() * 2 - 1
      line(c, i % 3 ? '#d39a63' : '#633626', 0.009, x, -0.91, x, 0.91)
    }
  } else if (id === 'ant') {
    for (const s of [-1, 1]) {
      for (let i = -1; i <= 1; i++) line(c, '#f9ab5d', 0.024, 0.12, 0, i * 0.41, 0.42 * s, i * 0.68, 0.69 * s)
      line(c, '#ffb755', 0.014, 0.84, 0.1 * s, 1.04, 0.27 * s, 1.22, 0.24 * s)
    }
    for (const [x, r] of [
      [-0.59, 0.41],
      [0.12, 0.29],
      [0.72, 0.28],
    ])
      disc(
        c,
        x,
        0,
        r,
        gradient(c, x, -0.15, r * 1.3, [
          [0, '#ffcd89'],
          [1, '#934427'],
        ]),
        r * 0.82,
      )
  } else if (id === 'metre') {
    c.fillStyle = '#efcc82'
    c.fillRect(-1, -0.13, 2, 0.26)
    for (let i = 0; i <= 100; i++) {
      const x = i * 0.02 - 1
      line(c, '#28251d', 0.005, x, -0.13, x, i % 10 ? -0.063 : 0.038)
    }
  } else if (id === 'iss') {
    line(c, '#9caabf', 0.055, -1, 0, 1, 0)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = s * (0.38 + 0.175 * i)
        line(c, '#687cb0', 0.14, x, -0.46, x, 0.46)
        for (let j = -12; j <= 12; j++) line(c, '#eab060', 0.007, x - 0.07, j * 0.036, x + 0.07, j * 0.036)
      }
      line(c, '#e2ecfb', 0.11, 0, 0, 0, s * 0.34)
      line(c, '#8f9ab0', 0.094, 0, 0, s * 0.24, 0)
    }
  } else {
    const color = id === 'race' ? '#ffab72' : '#95ecff'
    line(c, color, 0.007, -1, 0, 1, 0)
    for (const x of [-1, 1]) {
      glow(c, x, 0, 0.25, color + 'aa')
      disc(c, x, 0, 0.022, '#ffffff')
    }
    for (let i = 1; i < 10; i++) {
      const x = i * 0.2 - 1
      line(c, color, 0.006, x, -0.028, x, 0.028)
    }
  }
}

// Bound memory on mobile. Only nearby illustrations need full resolution.
const cache = new Map()
export function illustration(id) {
  if (cache.has(id)) return cache.get(id)
  if (id === 'earth' && !globe.naturalWidth) return null
  const c = surface(id === 'earth' ? 1536 : 900)
  const rand = random(33)
  c.translate(c.canvas.width / 2, c.canvas.height / 2)
  c.scale(c.canvas.width / 3, c.canvas.height / 3)
  if (id === 'earth') earth(c)
  else if (id === 'galaxy' || id === 'universe') cosmos(c, id === 'universe', rand)
  else if (['gold', 'proton', 'moon', 'sun', 'coin', 'cell'].includes(id)) ball(c, id, rand)
  else symbol(c, id, rand)
  if (cache.size >= 5) cache.delete([...cache.keys()].find((key) => key !== 'earth'))
  cache.set(id, c.canvas)
  return c.canvas
}
