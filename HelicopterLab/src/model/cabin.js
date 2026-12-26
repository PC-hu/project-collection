import { group, batch, cyl, ring, oval, rod, tube, box, surface, v } from './shapes.js'

// Sculpted sections of the cabin, sampled again for the glazing, doors and paint.
const stations = [
  [-2.45, -0.31, 0.001, 0.001],
  [-2.428, -0.293, 0.131, 0.253],
  [-2.37, -0.275, 0.253, 0.432],
  [-2.23, -0.225, 0.413, 0.645],
  [-2.035, -0.141, 0.586, 0.791],
  [-1.75, -0.062, 0.75, 0.91],
  [-1.38, -0.009, 0.894, 0.98],
  [-1.1, 0.002, 0.962, 1.005],
  [-0.54, 0.023, 0.998, 1.01],
  [0.46, 0.02, 0.989, 0.977],
  [0.99, 0.059, 0.852, 0.86],
  [1.48, 0.116, 0.673, 0.675],
  [1.86, 0.184, 0.469, 0.5],
  [2.08, 0.24, 0.356, 0.347],
]
const mix = (a, b, u) => a + (b - a) * u
function loft(x, t, offset = 0) {
  const i = Math.max(1, stations.findLastIndex((s) => s[0] < x) + 1)
  const a = stations[i - 1],
    b = stations[i],
    prev = stations[i - 2] || a,
    next = stations[i + 1] || b
  const d = b[0] - a[0],
    k = (x - a[0]) / d
  function interpolate(col) {
    const from = (d * (b[col] - prev[col])) / (b[0] - prev[0])
    const to = (d * (next[col] - a[col])) / (next[0] - a[0])
    return mix(a[col], b[col], k * k * (3 - 2 * k)) + k * (1 - k) * ((1 - k) * from - k * to)
  }
  const round = (n) => Math.sign(n) * Math.pow(Math.abs(n), 0.84)
  return v(
    x,
    interpolate(1) + (interpolate(2) + offset) * round(Math.cos(t)),
    (interpolate(3) + offset) * round(Math.sin(t)),
  )
}

function path(p, mat, point, r, n = 18) {
  return tube(
    p,
    mat,
    Array.from({ length: n + 1 }, (_, i) => point(i / n)),
    r,
  )
}
function border(p, mat, point, r) {
  for (const edge of [0, 1]) {
    path(p, mat, (u) => point(u, edge), r)
    path(p, mat, (t) => point(edge, t), r, 28)
  }
}
const inset = (t) => 0.085 * (2 * t - 1) ** 10
function windows(p, m, s) {
  const front = (u, t) => {
    const x = mix(-2.425 + 0.2 * t ** 4, -1.025 - 0.47 * t ** 1.65 - inset(t), u)
    return loft(x, s * mix(0.014 - 0.01 * (1 - u), 1.85 - 0.17 * u - 0.21 * (1 - u) ** 4, t), 0.026)
  }
  const glaze = (point) => {
    surface(p, m.glass, 32, 36, point, s > 0)
    border(p, m.rubber, point, 0.026)
    border(p, m.graphite, (u, t) => point(u, t).add(v(0, 0.008, s * 0.012)), 0.008)
  }
  glaze(front)
  // Twin wipers follow the windscreen instead of straight chords through it.
  const wiper = (u, t) => front(u, t).add(v(-0.022, 0.019, s * 0.015))
  path(p, m.ink, (t) => wiper(0.36 + 0.31 * t, 0.13 + 0.36 * t), 0.012)
  path(p, m.rubber, (t) => wiper(0.5 + 0.17 * t, 0.09 + 0.72 * t), 0.016)
  oval(p, m.steel, ...wiper(0.36, 0.13).toArray(), 0.024)
  for (const rear of [false, true]) {
    const pane = (u, t) => {
      const left = rear ? -0.159 + 0.014 * t : -1 - 0.395 * t ** 1.6
      const right = rear ? 0.623 - 0.058 * t : -0.274
      const x = mix(left + inset(t), right - inset(t), u)
      return loft(x, s * mix(0.61 + 0.04 * u, rear ? 1.707 : 1.84 - 0.13 * u, t), 0.016)
    }
    glaze(pane)
    const door = (u, t) => {
      const x0 = rear ? -0.2 : -1.013 - 0.52 * Math.sin(t * 1.875) ** 2
      return loft(
        mix(x0 + inset(t), (rear ? 0.757 - 0.097 * t : -0.213) - inset(t), u),
        s * mix(0.492, 2.34, t),
        0.004,
      )
    }
    border(p, m.ink, door, 0.008)
    const pull = loft(rear ? -0.035 : -0.436, 1.846 * s, 0.015)
    box(p, m.ink, ...pull.toArray(), 0.177, 0.046, 0.036, 0.018)
    box(p, m.silver, pull.x, pull.y + 0.01, pull.z + 0.017 * s, 0.146, 0.019, 0.024, 0.008)
    for (const t of [0.23, 0.61, 0.82]) {
      const hinge = door(rear ? 1 : 0, t)
      box(p, m.graphite, ...hinge.toArray(), 0.05, 0.092, 0.035, 0.01)
      cyl(p, m.steel, hinge.x, hinge.y, hinge.z + s * 0.014, 0.012, 0.083, 12)
    }
  }
  path(p, m.steel, (u) => loft(mix(0.632, 1.596, u), 1.66 * s, 0.012), 0.011)
  for (let i = 0; i < 10; i++)
    oval(p, m.graphite, ...loft(0.732 + 0.066 * i, 1.758 * s, 0.004).toArray(), 0.008, 0.008, 0.008, 10)
  const vent = (u, t) =>
    loft(mix(0.846 + inset(t), 1.37 - inset(t), u) + 0.132 * (1 - t), s * mix(0.886, 1.31, t), 0.015)
  surface(p, m.rubber, 16, 12, vent, s > 0)
  border(p, m.steel, vent, 0.012)
  for (let i = 1; i < 9; i++) path(p, m.graphite, (t) => vent(i / 9, t), 0.018, 6)
  const hatch = (u, t) =>
    loft(mix(0.745 + inset(t), 1.663 - inset(t), u) + 0.14 * (1 - t), s * mix(0.765, 1.538, t), 0.006)
  border(p, m.ink, hatch, 0.007)
  for (let j = 0; j < 8; j++) oval(p, m.steel, ...hatch(j / 8, 0.934).toArray(), 0.012, 0.012, 0.012, 10)
  const fuel = group(p, 'cap', ...loft(1.38, s * 1.98, 0.006).toArray())
  fuel.rotation.y = s * 0.39
  fuel.rotation.x = Math.PI / 2 + s * 0.39
  cyl(fuel, m.ink, 0, 0, 0, 0.104, 0.033)
  cyl(fuel, m.steel, 0, s * 0.019, 0, 0.081, 0.015)
  box(fuel, m.graphite, 0, s * 0.029, 0, 0.101, 0.011, 0.022)
  if (m.wordmark)
    surface(p, m.wordmark, 26, 8, (u, t) =>
      loft(mix(-1.22, -0.532, s > 0 ? u : 1 - u), mix(1.94, 2.137, t) * s, 0.016),
    )
}

function roof(p, m) {
  oval(p, m.ivory, 0.386, 0.848, 0, 1.4, 0.373, 0.728, 48)
  oval(p, m.ink, 0.078, 1.1, 0, 0.64, 0.123, 0.565, 36)
  for (const [r, h, y, mat] of [
    [0.383, 0.069, 1.188, m.graphite],
    [0.311, 0.064, 1.241, m.steel],
  ]) {
    cyl(p, mat, 0, y, 0, r, h, 48, r * 0.95)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      cyl(p, m.silver, 0.94 * r * Math.cos(a), y + h * 0.52, 0.94 * r * Math.sin(a), 0.017, 0.019, 6)
    }
  }
  for (const s of [-1, 1]) {
    const pod = group(p, 'fairing', 0.698, 0.862, s * 0.481)
    pod.rotation.z = -0.091
    oval(pod, m.ivory, 0, 0, 0, 1.082, 0.344, 0.362, 40)
    oval(pod, m.graphite, -0.662, 0.072, s * 0.11, 0.398, 0.238, 0.224, 32)
    const intake = group(pod, 'inlet', -0.779, 0.103, s * 0.166)
    intake.rotation.z = 1.35
    intake.rotation.x = -0.31 * s
    intake.rotation.order = 'ZXY'
    ring(intake, m.silver, 0.021, 0.175, 0.223, 0.054, 0.018)
    cyl(intake, m.rubber, 0, 0.021, 0, 0.179, 0.037)
    for (let i = -4; i <= 4; i++) {
      const w = Math.sqrt(0.179 ** 2 - (0.037 * i) ** 2)
      box(intake, m.graphite, i * 0.037, 0.048, 0, 0.012, 0.025, 2 * w)
    }
    const exhaust = group(pod, 'outlet', 0.822, 0.046, 0.053 * s)
    exhaust.rotation.z = -1.47
    ring(exhaust, m.ink, 0, 0.151, 0.23, 0.256, 0.034)
    ring(exhaust, m.steel, 0.137, 0.137, 0.181, 0.137, 0.017)
    ring(exhaust, m.silver, 0.205, 0.138, 0.17, 0.021)
    cyl(exhaust, m.rubber, 0, 0.163, 0, 0.14, 0.021)
    for (let i = 0; i < 7; i++) {
      const x = -0.262 + i * 0.084,
        z = 0.356 * Math.sqrt(1 - (x / 1.082) ** 2)
      box(pod, m.graphite, x, 0.091, s * (z - 0.016), 0.038, 0.175, 0.029, 0.014).rotation.z = -0.318
    }
    oval(pod, m.ink, 0.041, 0.309, 0.06 * s, 0.472, 0.031, 0.115)
    for (let i = -5; i <= 5; i++) box(pod, m.steel, 0.041 + 0.069 * i, 0.331, 0.061 * s, 0.017, 0.014, 0.168)
    oval(p, m.ink, -0.732, 0.943, 0.247 * s, 0.214, 0.059, 0.08)
  }
  oval(p, m.ink, 1.298, 1.084, 0, 0.093, 0.056, 0.091)
  oval(p, m.red, 1.298, 1.124, 0, 0.055, 0.055, 0.055)
}

export function buildCabin(root, m) {
  const cabin = group(root, 'cabin')
  for (const s of [-1, 1]) {
    const band = (mat, a, b) => {
      for (let i = 1; i < stations.length; i++) {
        surface(
          cabin,
          mat,
          5,
          15,
          (u, t) => {
            const x = mix(stations[i - 1][0], stations[i][0], u)
            return loft(x, s * mix(a(x), b(x), t))
          },
          s > 0,
        )
      }
    }
    const top = (x) =>
      (0.646 + 0.41 * Math.exp(-((x - 1.93) ** 2) / 0.98)) *
      Math.max(0.001, Math.min(1, (x + 2.42) * 3, (2.08 - x) * 3))
    const keel = (x) => 2.403 - 0.488 * Math.exp(-((x - 2.144) ** 2) / 1.33)
    band(m.ivory, () => 0, top)
    band(m.orange, top, (x) => keel(x) - 0.124)
    band(
      m.ivory,
      (x) => keel(x) - 0.124,
      (x) => keel(x) - 0.072,
    )
    band(m.orange, (x) => keel(x) - 0.072, keel)
    band(m.ink, keel, () => Math.PI)
    windows(cabin, m, s)
    const light = group(cabin, 'lamp', -2.265, -0.461, 0.44 * s)
    light.rotation.y = s * 0.51
    light.rotation.z = 0.285
    oval(light, m.rubber, 0, 0, 0, 0.06, 0.086, 0.164)
    for (const z of [0.06, -0.06]) {
      oval(light, m.silver, -0.046, 0, z, 0.027, 0.048, 0.048)
      oval(light, m.light, -0.061, 0, z, 0.022, 0.036, 0.036)
    }
    // Beacon housings at the cabin shoulders.
    const position = loft(0.819, 1.964 * s)
    oval(cabin, m.ink, ...position.toArray(), 0.159, 0.054, 0.079)
    oval(
      cabin,
      s > 0 ? m.green : m.red,
      position.x - 0.076,
      position.y,
      position.z + 0.046 * s,
      0.067,
      0.038,
      0.042,
    )
  }
  const end = group(cabin, 'joint', 2.078, 0.24, 0)
  end.rotation.z = -Math.PI / 2
  cyl(end, m.ink, 0, 0, 0, 0.368, 0.028, 48)
  ring(end, m.steel, 0.024, 0.249, 0.317, 0.023)
  cyl(end, m.graphite, 0, 0.017, 0, 0.173, 0.052, 24)
  roof(cabin, m)
  return batch(cabin)
}

export function buildSkids(root, m) {
  const legs = group(root, 'skids')
  for (const s of [-1, 1]) {
    const z = s * 1.014
    const points = [
      v(-2.03, -1.165, z),
      v(-1.914, -1.31, z),
      v(-1.713, -1.416, z),
      v(-1.5, -1.443, z),
      v(1.76, -1.443, z),
    ]
    tube(legs, m.ink, points, 0.053, false, 16)
    tube(legs, m.orange, points.slice(0, 2), 0.054)
    oval(legs, m.rubber, ...points[0].toArray(), 0.056)
    rod(legs, m.orange, v(1.63, -1.443, z), v(1.765, -1.443, z), 0.055)
    oval(legs, m.rubber, 1.763, -1.443, z, 0.03, 0.054, 0.054)
    for (const x of [-1.067, 1.036]) {
      const a = v(x * 0.782, -0.591, s * 0.511),
        b = v(x, -1.438, z)
      rod(legs, m.graphite, a, b, 0.064)
      rod(legs, m.ink, a.clone().lerp(b, 0.19), a.clone().lerp(b, 0.63), 0.079)
      rod(legs, m.silver, a.clone().lerp(b, 0.625), a.clone().lerp(b, 0.747), 0.068)
      box(legs, m.graphite, x, -1.418, z, 0.263, 0.112, 0.13, 0.026)
      for (const i of [-1, 1]) {
        cyl(legs, m.silver, x + 0.083 * i, -1.408, z + 0.067 * s, 0.022, 0.012, 6).rotation.x = Math.PI / 2
      }
    }
    tube(
      legs,
      m.steel,
      [
        v(-1.161, -0.763, 0.491 * s),
        v(-1.238, -0.992, 1.092 * s),
        v(-1.121, -1.01, 1.158 * s),
        v(0.29, -1.01, 1.158 * s),
        v(0.389, -0.995, 1.092 * s),
        v(0.432, -0.798, 0.476 * s),
      ],
      0.025,
    )
    box(legs, m.ink, -0.45, -1.011, 1.156 * s, 1.357, 0.052, 0.126, 0.021)
    for (let i = 0; i < 15; i++) box(legs, m.steel, -1.053 + 0.086 * i, -0.985, 1.156 * s, 0.029, 0.009, 0.092)
  }
  return batch(legs)
}
