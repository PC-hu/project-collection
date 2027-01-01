import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  group,
  mesh,
  grid,
  ball,
  rod,
  ring,
  gem,
  box,
  cyl,
  sin,
  cos,
  PI,
  V,
  merge,
  seedRand,
} from './geo.js'

const gold = '#e8b25c',
  highlight = '#ffe594',
  cream = '#fff5da',
  steel = '#d3e2f0',
  deep = '#123651',
  teal = '#13849c',
  aqua = '#4ef3de',
  leather = '#834937',
  cocoa = '#4b3229',
  leaf = '#356348',
  honey = '#eca633'
const tau = 2 * PI
function rounded(p, c, x, y, z, w, h, d, r) {
  return mesh(p, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)
}
function piping(p, c, points, width, n = 12) {
  const spline = new T.CatmullRomCurve3(points.map((a) => V(...a)))
  return mesh(p, new T.TubeGeometry(spline, n, width, 6, false), c)
}
function stitch(p, c, path, count, r = 0.003) {
  const curve = new T.CatmullRomCurve3(path.map((a) => V(...a)))
  for (let i = 0; i < count; i++) {
    const a = curve.getPoint(i / count),
      b = curve.getPoint((i + 0.57) / count)
    rod(p, c, a.toArray(), b.toArray(), r, r, 4)
  }
}
function star(p, x, y, z, size, c = gold) {
  const g = group(p, x, y, z)
  g.scale.setScalar(size)
  for (let i = 0; i < 4; i++) {
    const ray = group(g)
    ray.rotation.z = (i * PI) / 4
    const l = i % 2 ? 0.58 : 1
    gem(ray, i % 2 ? c : highlight, 0, 0, 0, 0.118, l, 0.068)
  }
  return g
}
// Elliptical swept locks. Project the preferred outward normal to the
// tangent plane so that locks curve naturally over the crown and temples.
function lock(p, colors, points, width, depth, normal, phase = 0) {
  const curve = new T.CatmullRomCurve3(points.map((a) => V(...a)))
  const shade = colors.map((c) => new T.Color(c)),
    cols = []
  const out = V(...normal).normalize()
  let prev = V(1, 0, 0)
  const count = 15,
    frames = []
  for (let k = 0; k <= count; k++) {
    const t = k / count,
      center = curve.getPoint(t),
      tan = curve.getTangent(t)
    const axis = out.clone().cross(tan)
    if (axis.length() < 0.16) axis.copy(prev).addScaledVector(tan, -tan.dot(prev))
    if (k && axis.dot(prev) < 0) axis.negate()
    axis.normalize()
    prev = axis
    const thick = tan.clone().cross(axis).normalize()
    const f = (0.31 + 0.67 * sin(PI * t ** 0.79)) * (1 - t ** 5) + 0.001
    frames.push({ center, axis, thick, f })
  }
  const piece = grid(p, colors[1], 12, count, (u, t) => {
    const { center, axis, thick, f } = frames[Math.round(t * count)]
    const light =
      0.15 + 0.58 * sin(PI * t ** 0.73) + 0.23 * cos(tau * u) + 0.13 * sin(u * 26 + phase)
    const flash = Math.exp(-(((t - 0.454 - 0.039 * sin(u * 17 + phase)) / 0.066) ** 2))
    const c = shade[0]
      .clone()
      .lerp(shade[1], Math.min(1, Math.max(0, light)))
      .lerp(shade[2], flash * 0.5)
    cols.push(c.r, c.g, c.b)
    return center
      .clone()
      .addScaledVector(axis, sin(u * tau) * width * f)
      .addScaledVector(thick, cos(u * tau) * depth * f)
      .toArray()
  })
  piece.geometry.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
}
function silverBraid(head) {
  const g = group(head, 0, -0.042, 0.19),
    palette = ['#acaccd', '#e4e6fb', '#fffdf5']
  for (let s = 0; s < 3; s++) {
    const path = []
    for (let k = 0; k <= 60; k++) {
      const t = k / 60,
        a = PI * 6 * t + (tau * s) / 3
      path.push([
        0.07 * sin(t * 4) + 0.14 * t + 0.036 * sin(a) * (1 - 0.3 * t),
        -0.643 * t,
        0.065 + 0.212 * t + 0.097 * t * t + 0.02 * sin(a * 2),
      ])
    }
    piping(g, palette[s], path, 0.023, 74)
  }
  const end = group(g, 0.087, -0.647, 0.372)
  end.rotation.x = -0.36
  cyl(end, deep, 0, 0, 0, 0.052, 0.057, 0.088, 16)
  for (const y of [-0.04, 0.04]) cyl(end, gold, 0, y, 0, 0.058, 0.056, 0.014, 16)
  gem(end, aqua, 0, 0, 0.057, 0.019, 0.036, 0.012)
  for (let s of [-1, 1]) {
    lock(
      end,
      palette,
      [
        [0, -0.032, 0],
        [s * 0.035, -0.105, 0.025],
        [s * 0.018, -0.212, 0.068],
        [s * 0.076, -0.293, 0.105],
      ],
      0.041,
      0.029,
      [0, 0, 1],
      s,
    )
    grid(end, teal, 3, 14, (u, t) => [
      s * (0.021 + 0.163 * t + 0.018 * sin(t * tau) + u * 0.05),
      -0.24 * t - 0.034 * u,
      0.055 + t * 0.065 + sin(7 * t) * 0.049,
    ])
  }
  merge(g)
  return g
}
function beret(head) {
  const hat = group(head, 0, 0.233, 0.019)
  hat.rotation.z = 0.175
  hat.rotation.x = 0.065
  const cap = (a, v, off = 0) => {
    const r = 0.241 + 0.078 * sin(v * PI) - 0.213 * v ** 3 + off
    const shape = 1 + 0.018 * cos(7 * a)
    return [
      r * shape * sin(a) - 0.067 * v,
      -0.042 + v * 0.185 + 0.014 * sin(3 * a) * sin(v * PI),
      -0.96 * r * shape * cos(a) + 0.06 * v,
    ]
  }
  grid(hat, '#457456', 70, 20, (u, v) => cap(u * tau, v))
  ball(hat, '#457456', -0.061, 0.128, 0.056, 0.137, 0.023, 0.131, 4)
  ball(hat, leaf, -0.056, 0.148, 0.05, 0.033, 0.014, 0.033, 3)
  cyl(hat, '#233e34', 0, -0.039, 0, 0.249, 0.26, 0.05, 48)
  for (let y of [-0.061, -0.02])
    cyl(hat, y < -0.05 ? '#b78645' : '#68824c', 0, y, 0, 0.254, 0.256, 0.008, 48)
  for (let j = 0; j < 7; j++) {
    const a = (tau * (j + 0.51)) / 7
    piping(
      hat,
      '#315c46',
      Array.from({ length: 11 }, (_, i) => cap(a, i / 10, 0.001)),
      0.0022,
    )
  }
  const badge = group(hat, 0.133, -0.018, -0.239)
  badge.rotation.y = -0.424
  for (const j of [-1, 1]) {
    const pos = (t, w) => {
      const a = sin(PI * t) * w
      return [
        0.135 * t + 0.056 * t * t + j * 0.043 * a,
        0.31 * t - j * 0.029 * a,
        -0.023 * t + 0.025 * t * t + j * 0.014 * a,
      ]
    }
    grid(badge, j === 1 ? '#ebe8d3' : '#fff9e6', 4, 20, (u, v) => pos(v, u))
    for (let k = 0; k < 9; k++) {
      const f = 0.1 + k * 0.081
      rod(badge, '#d1b77e', pos(f, 0), pos(f + 0.083, 0.91), 0.0018, 0.0006)
    }
  }
  piping(
    badge,
    gold,
    [
      [0, 0, 0],
      [0.087, 0.167, -0.009],
      [0.193, 0.31, 0],
    ],
    0.0038,
  )
  ring(badge, gold, 0, 0, -0.016, 0.051, 0.007, 36)
  star(badge, 0, 0, -0.018, 0.079)
  gem(badge, '#2ccd88', 0, 0, -0.032, 0.024, 0.037, 0.013)
}
export function coiffure(root, kid) {
  const p = group(root)
  if (kid) p.scale.y = 0.82
  const rand = seedRand(kid ? 412 : 716)
  const light = kid ? ['#b76732', '#ffd775', '#fff2ae'] : ['#9293b4', '#f2f2ff', '#fffefa']
  const mid = kid ? ['#a35427', '#eca048', '#ffe695'] : ['#79819f', '#cbd1e4', '#fffffb']
  ball(p, mid[1], 0, 0.089, 0.046, 0.231, 0.216, 0.24, 5)
  // Hairline follows the nape, leaving the brows visible from the front.
  for (let i = -14; i < 14; i++) {
    const a = (i * tau) / 28,
      s = sin(a),
      c = cos(a)
    if (c > 0.58) continue
    const R = 0.221 + rand() * 0.021,
      d = kid ? 0.034 : 0.062
    lock(
      p,
      i % 3 ? light : mid,
      [
        [0.022, 0.254, 0.025],
        [s * 0.177, 0.227, -c * 0.161 + 0.036],
        [s * R, 0.071, -c * R + 0.024],
        [s * 0.23, -0.06, -c * 0.211 + 0.019],
        [s * (0.216 + d * rand()) + c * 0.047, -0.153 - rand() * 0.069, -c * 0.217 + 0.035],
      ],
      0.056,
      0.032,
      [s, 0, -c],
      i,
    )
  }
  for (let side of [-1, 1]) {
    // Broad, overlapping arcs rather than a horizontal fringe.
    for (let k = 0; k < 8; k++) {
      const a = k * 0.363 + 0.264,
        s = sin(a),
        c = cos(a)
      lock(
        p,
        k % 3 ? light : mid,
        [
          [0.036, 0.258, -0.079],
          [side * 0.09, 0.296, -0.078 - c * 0.051],
          [side * s * 0.215, 0.211, -c * 0.196],
          [side * s * 0.237, 0.134, -c * 0.213],
          [side * (s * 0.224 + 0.044), 0.026 + rand() * 0.067, -c * 0.227 + 0.065],
        ],
        0.077,
        0.038,
        [s * side, 0.331, -c],
        k,
      )
    }
    for (let k = 0; k < 3; k++) {
      const t = k * 0.018
      lock(
        p,
        k === 2 ? mid : light,
        [
          [side * 0.113, 0.213, -0.108],
          [side * 0.169, 0.133, -0.159 + t],
          [side * (0.171 + t), 0.013, -0.134 + t],
          [side * (0.18 + t), -0.094, -0.111 + t],
          [side * (0.14 + t * 2), kid ? -0.135 : -0.155 - k * 0.02, -0.081 + t],
        ],
        0.039,
        0.027,
        [side * 0.63, 0, -1],
        k,
      )
    }
  }
  const bangs = kid
    ? [
        [
          [0.045, 0.226, -0.14],
          [0.002, 0.163, -0.202],
          [-0.048, 0.099, -0.219],
          [-0.09, 0.071, -0.198],
          [-0.114, 0.027, -0.171],
        ],
        [
          [0.015, 0.237, -0.12],
          [0.068, 0.179, -0.196],
          [0.091, 0.117, -0.214],
          [0.139, 0.073, -0.184],
          [0.146, 0.005, -0.169],
        ],
        [
          [-0.085, 0.212, -0.151],
          [-0.135, 0.155, -0.168],
          [-0.149, 0.084, -0.182],
          [-0.184, 0.01, -0.144],
          [-0.208, 0.021, -0.119],
        ],
        [
          [0.021, 0.202, -0.193],
          [0.065, 0.136, -0.232],
          [0.033, 0.07, -0.232],
          [-0.008, 0.032, -0.222],
          [0.006, -0.014, -0.213],
        ],
        [
          [0.154, 0.18, -0.106],
          [0.187, 0.116, -0.17],
          [0.186, 0.051, -0.142],
          [0.2, -0.036, -0.125],
        ],
      ]
    : [
        [
          [0.033, 0.239, -0.135],
          [0.09, 0.238, -0.179],
          [0.155, 0.165, -0.162],
          [0.185, 0.088, -0.15],
          [0.255, 0.027, -0.119],
        ],
        [
          [0.015, 0.24, -0.126],
          [0.022, 0.205, -0.215],
          [0.099, 0.126, -0.212],
          [0.153, 0.071, -0.166],
          [0.173, -0.033, -0.137],
        ],
        [
          [0.063, 0.23, -0.122],
          [-0.06, 0.227, -0.182],
          [-0.156, 0.167, -0.175],
          [-0.213, 0.112, -0.141],
          [-0.269, 0.13, -0.08],
        ],
        [
          [0.035, 0.24, -0.118],
          [-0.021, 0.185, -0.221],
          [-0.094, 0.126, -0.204],
          [-0.156, 0.057, -0.178],
          [-0.192, -0.037, -0.12],
        ],
        [
          [0.044, 0.251, -0.132],
          [0.015, 0.212, -0.222],
          [-0.021, 0.112, -0.237],
          [-0.085, 0.041, -0.21],
          [-0.14, 0.019, -0.191],
        ],
        [
          [0.046, 0.235, -0.137],
          [0.053, 0.161, -0.227],
          [0.088, 0.102, -0.216],
          [0.111, 0.065, -0.192],
          [0.093, 0.007, -0.207],
        ],
        [
          [0.022, 0.236, -0.172],
          [-0.008, 0.161, -0.249],
          [-0.008, 0.08, -0.238],
          [0.024, 0.015, -0.224],
          [0.007, -0.055, -0.221],
        ],
      ]
  bangs.forEach((points, i) =>
    lock(
      p,
      light,
      points,
      kid ? 0.062 : i === 6 ? 0.028 : 0.055,
      kid ? 0.033 : 0.026,
      [0, 0.12, -1],
      i,
    ),
  )
  for (let j of [-1, 1]) {
    lock(
      p,
      light,
      [
        [j * 0.085, 0.19, -0.14],
        [j * 0.139, 0.12, -0.211],
        [j * 0.16, 0.064, -0.193],
        [j * 0.201, -0.047, -0.187],
      ],
      0.008,
      0.009,
      [0, 0, -1],
    )
    if (!kid) {
      lock(
        p,
        light,
        [
          [j * 0.018, 0.265, -0.088],
          [j * 0.141, 0.314, -0.075],
          [j * 0.248, 0.176, -0.051],
          [j * 0.315, 0.156, 0.02],
        ],
        0.016,
        0.012,
        [0, 0, -1],
      )
      lock(
        p,
        light,
        [
          [j * 0.092, 0.239, -0.121],
          [j * 0.204, 0.183, -0.138],
          [j * 0.235, 0.079, -0.088],
          [j * 0.294, 0.031, 0.034],
        ],
        0.03,
        0.018,
        [0, 0, -1],
      )
    }
  }
  if (kid) {
    beret(root)
    return null
  }
  lock(
    p,
    light,
    [
      [0.024, 0.253, -0.121],
      [-0.056, 0.329, -0.086],
      [-0.163, 0.327, 0.011],
      [-0.231, 0.238, 0.05],
    ],
    0.018,
    0.013,
    [0, 0, -1],
  )
  return silverBraid(root)
}

function brooch(parent, x, y, z, kid, scale = 1) {
  const b = group(parent, x, y, z)
  b.scale.setScalar(scale)
  if (kid) {
    for (let i = 0; i < 5; i++) {
      const petal = group(b)
      petal.rotation.z = (i * tau) / 5
      ball(petal, cream, 0, 0.048, 0, 0.029, 0.042, 0.012, 2)
    }
  } else {
    star(b, 0, 0, 0, 0.135)
    ring(b, gold, 0, 0, -0.014, 0.062, 0.007, 28)
    ring(b, highlight, 0, 0, -0.022, 0.048, 0.003, 28)
    for (let j of [-1, 1])
      for (let i = 0; i < 3; i++) {
        gem(
          b,
          i === 1 ? gold : highlight,
          j * (0.08 + i * 0.017),
          0.017 - i * 0.019,
          -0.01,
          0.014,
          0.056,
          0.01,
        ).rotation.z = -j * (0.85 + 0.2 * i)
      }
  }
  ball(b, gold, 0, 0, -0.025, 0.041, 0.047, 0.017, 2)
  gem(b, kid ? '#28aa79' : teal, 0, 0, -0.04, 0.034, 0.046, 0.015)
  gem(b, kid ? '#acff87' : aqua, 0, 0, -0.05, 0.018, 0.031, 0.009)
}
function mailbag(parent) {
  const p = group(parent, 0, 0.211, 0.367)
  rounded(p, leather, 0, 0, 0, 0.506, 0.473, 0.267, 0.055)
  rounded(p, '#bb7345', 0, 0.102, 0.111, 0.532, 0.272, 0.094, 0.044)
  const letter = group(p, 0.056, -0.098, 0.148)
  letter.rotation.z = -0.137
  rounded(letter, '#f9e9c0', 0, 0, 0, 0.277, 0.148, 0.024, 0.011)
  for (const s of [-1, 1]) {
    rod(letter, '#b28455', [s * 0.136, 0.068, 0.013], [0, -0.012, 0.013], 0.003)
    rod(letter, '#b28455', [s * 0.136, -0.067, 0.013], [s * 0.047, 0.01, 0.013], 0.002)
    const x = s * 0.184
    rounded(p, cocoa, x, 0.018, 0.165, 0.058, 0.36, 0.023, 0.01)
    rounded(p, gold, x, 0.035, 0.186, 0.073, 0.073, 0.023, 0.01)
    rounded(p, cocoa, x, 0.035, 0.195, 0.048, 0.048, 0.015, 0.006)
    rod(p, highlight, [x, 0.038, 0.203], [x, 0.067, 0.203], 0.005)
    cyl(p, cream, s * 0.185, 0.219, -0.01, 0.051, 0.052, 0.223, 26).rotation.z = -s * 0.149
    ring(p, '#bd8a53', s * 0.202, 0.331, -0.01, 0.037, 0.003).rotation.x = PI * 0.5
    cyl(p, '#a2563a', s * 0.193, 0.274, -0.01, 0.054, 0.054, 0.022, 24).rotation.z = -s * 0.149
    for (const y of [-0.063, -0.098]) ball(p, gold, x, y, 0.177, 0.0065)
  }
  ball(letter, '#ae3428', 0, -0.009, 0.02, 0.025, 0.025, 0.006, 2)
  star(letter, 0, -0.009, 0.028, 0.016)
  stitch(
    p,
    '#ffcd86',
    [
      [-0.235, 0.173, 0.16],
      [-0.229, 0.008, 0.16],
      [0, -0.019, 0.16],
      [0.229, 0.008, 0.16],
      [0.235, 0.173, 0.16],
    ],
    35,
    0.0021,
  )
  rounded(p, '#714630', -0.245, -0.112, 0.033, 0.113, 0.166, 0.222, 0.036)
  ball(p, '#18896b', -0.259, 0.026, 0.013, 0.062, 0.072, 0.06, 3)
  cyl(p, gold, -0.26, 0.094, 0.01, 0.031, 0.033, 0.036)
}
function collar(w, kid) {
  const colors = kid ? ['#dda02a', '#ffc746', '#ffd563'] : ['#073851', '#125a77', '#1c7186']
  for (let i = 0; i < 3; i++) {
    const shape = (a, t, r = 0) => {
      const belt = sin(a + 0.96 * i) * 0.031 + 0.012 * cos(2 * a + i)
      const y = 0.541 + i * 0.055 + 0.051 * sin(t * tau) + belt - 0.044 * cos(a)
      const d = 0.243 - 0.027 * i + 0.038 * cos(t * tau) + 0.007 * sin(3 * a + i) + r
      return [d * sin(a), y, -d * 0.829 * cos(a)]
    }
    grid(w, colors[i], 52, 16, (u, v) => shape(u * tau, v))
    if (i === 0) grid(w, gold, 52, 2, (u, v) => shape(u * tau, 0.885 + 0.023 * v, 0.002))
  }
  ball(w, colors[2], 0, 0.62, 0, 0.202, 0.084, 0.159, 4)
  for (let s of [-1, 1]) {
    const profile = (t, b) => {
      return [
        s * (0.083 + 0.102 * b + (0.087 - 0.019 * b) * t),
        0.538 + b * 0.196 + 0.012 * sin(t * PI),
        -0.134 + 0.276 * t - 0.035 * sin(PI * t),
      ]
    }
    if (!kid) {
      grid(w, '#fdf2cf', 7, 5, profile)
      grid(w, gold, 7, 2, (u, v) => profile(u, 0.934 + v * 0.07))
      rod(w, gold, profile(0, 0), profile(0, 1), 0.008)
    }
  }
}
export function wardrobe(w, kid) {
  collar(w, kid)
  const sash = kid ? leather : deep
  // Tapered waistcoat and satin lapels.
  const line = (a, v, off = 0) => {
    let r = 0.171 + 0.092 * v + 0.014 * sin(v * PI) + off - 0.045 * Math.max(0, (v - 0.76) / 0.24)
    return [r * sin(a), 0.124 + v * 0.44, -0.722 * r * cos(a)]
  }
  grid(w, kid ? '#52733e' : deep, 42, 8, (u, v) => line(u * tau, v))
  for (const j of [-1, 1]) {
    const trim = (u, v, d) => line(j * (0.046 + 0.523 * v + u * (1.18 - 0.397 * v)), v, d)
    grid(w, kid ? '#789f50' : '#f7f1df', 13, 9, (u, v) => trim(u, v, 0.004))
    for (const a of [0.02, 0.21, 0.94])
      grid(w, a === 0.21 ? sash : gold, 1, 9, (u, v) => trim(a + u * 0.036, v, 0.007))
    for (let i = 0; i < 4; i++) {
      const v = 0.15 + i * 0.169
      gem(w, highlight, ...trim(0.112, v, 0.012), 0.009, 0.016, 0.006)
    }
    const belt = group(w, j * 0.133, 0.127, -0.125)
    belt.rotation.y = -j * 0.512
    rounded(belt, leather, 0, 0, 0, 0.088, 0.088, 0.059, 0.013)
    box(belt, gold, 0, 0.008, -0.033, 0.09, 0.012, 0.009)
    gem(belt, gold, 0, -0.012, -0.038, 0.011, 0.013)
  }
  if (kid) {
    mailbag(w)
    const strap = (u, v, h) => [
      0.208 - 0.388 * v + 0.063 * u,
      0.164 + 0.397 * v,
      -0.125 - 0.073 * sin(v * PI) + h,
    ]
    grid(w, cocoa, 7, 12, (u, v) => strap(u, v, 0))
    for (let s of [0.08, 0.86])
      grid(w, '#dba266', 1, 12, (u, v) => strap(s + u * 0.06, v, -0.004))
    brooch(w, -0.117, 0.504, -0.228, true, 0.79)
  } else {
    for (let j of [-1, 1]) {
      const loop = [
        [0.258 * j, 0.51, -0.118],
        [0.199 * j, 0.422, -0.18],
        [0.134 * j, 0.394, -0.193],
        [0.029 * j, 0.465, -0.228],
      ]
      piping(w, gold, loop, 0.0056)
      stitch(
        w,
        highlight,
        loop.map(([x, y, z]) => [x, y - 0.014, z]),
        24,
        0.004,
      )
    }
    brooch(w, 0, 0.485, -0.241, false, 0.906)
    gem(w, aqua, 0, 0.342, -0.183, 0.018, 0.052, 0.015)
  }
  rounded(w, gold, 0, 0.12, -0.168, 0.101, 0.083, 0.03, 0.009)
  rounded(w, sash, 0, 0.12, -0.183, 0.084, 0.066, 0.013, 0.007)
  star(w, 0, 0.121, -0.196, 0.036)
}
export function dressLimb(arm, hand, foot, j, kid) {
  const cuff = kid ? leather : deep
  // Layered shoulder silhouette and bracer.
  for (let k = 0; k < 3; k++) {
    const g = group(arm, 0.014 * j * k, -0.044 * k, 0)
    g.rotation.z = j * (0.222 + 0.05 * k)
    const arc = (u, v, d = 0) => {
      const a = (u - 0.5) * 3.79,
        w = 0.132 - 0.017 * k + d
      return [
        j * (cos(a) * w * (0.8 + v * 0.315)),
        0.092 - 0.088 * v - 0.033 * cos(a) * v,
        sin(a) * 1.11 * w,
      ]
    }
    grid(g, kid ? ['#6a904b', '#508357', '#42634b'][k] : [cream, steel, deep][k], 18, 5, (u, v) =>
      arc(u, v),
    )
    grid(g, gold, 18, 2, (u, v) => arc(u, 0.903 + 0.1 * v, 0.002))
  }
  ball(arm, kid ? '#6a904b' : cream, 0, 0.034, 0, 0.127, 0.074, 0.144, 4)
  gem(arm, gold, j * 0.15, -0.045, 0, 0.023, 0.093, 0.065)
  gem(arm, kid ? '#7fc455' : teal, j * 0.165, -0.044, 0, 0.018, 0.06, 0.033)
  for (let i = 0; i < 2; i++) {
    const br = cyl(hand, cuff, 0, -0.056 - i * 0.071, 0, 0.077, 0.086, 0.064, 14)
    br.rotation.z = j * 0.146
    cyl(hand, gold, 0, -0.081 - i * 0.071, 0, 0.08, 0.081, 0.009, 14).rotation.z = j * 0.146
  }
  for (let i = 0; i < 4; i++)
    ball(hand, cuff, j * 0.028, -0.318, -0.048 + 0.031 * i, 0.028, 0.05 - 0.004 * i, 0.019, 2)
  ball(hand, cuff, -j * 0.04, -0.281, -0.049, 0.028, 0.048, 0.025, 2).rotation.x = 0.441
  for (let y of [-0.126, -0.309]) {
    cyl(foot, cuff, 0, y, 0, 0.082, 0.084, 0.037, 14)
    gem(foot, gold, 0.078 * j, y, 0, 0.016, 0.02, 0.029)
  }
  for (let s of [-1, 1]) {
    piping(
      foot,
      kid ? '#c28a47' : gold,
      [
        [s * 0.044, -0.088, -0.072],
        [s * 0.021, -0.172, -0.076],
        [s * 0.036, -0.294, -0.068],
        [s * 0.055, -0.347, -0.062],
      ],
      0.004,
    )
  }
  for (let i = 0; i < 3; i++)
    rod(
      foot,
      '#d4b58d',
      [-0.04, -0.174 - i * 0.033, -0.075],
      [0.04, -0.195 - i * 0.033, -0.075],
      0.004,
    )
  ball(foot, cuff, 0, -0.401, -0.096, 0.083, 0.065, 0.117, 2)
  rounded(foot, '#392839', 0, -0.46, -0.051, 0.159, 0.052, 0.309, 0.021)
}
export function swordDetail(sword, sheath, kid) {
  const tone = kid ? leaf : teal
  for (let g of [sword, sheath]) {
    const held = g === sword,
      z = held ? -0.144 : -0.024,
      side = held ? 1 : -1
    for (let i = 0; i < 8; i++)
      cyl(
        g,
        i % 2 ? gold : tone,
        0,
        0,
        z + side * (0.05 + i * 0.026),
        0.034,
        0.034,
        0.011,
        12,
      ).rotation.x = PI * 0.5
    for (let j of [-1, 1]) {
      piping(
        g,
        gold,
        [
          [j * 0.024, 0, z],
          [j * 0.077, 0.002, z + side * 0.047],
          [j * 0.168, 0, z - side * 0.008],
          [j * 0.204, 0.003, z + side * 0.022],
        ],
        0.012,
      )
      gem(g, tone, j * 0.118, 0, z + side * 0.023, 0.062, 0.015, 0.018).rotation.y =
        0.36 * j * side
    }
    ring(g, highlight, 0, 0, z, 0.066, 0.008, 28).rotation.x = PI * 0.5
    gem(g, aqua, 0, -0.032, z, 0.032, 0.034, 0.052)
  }
  for (let j of [-1, 1])
    rod(sword, tone, [0, 0.024 * j, -0.218], [0, 0.014 * j, -1.09], 0.012, 0.002)
  for (let k = 0; k < 5; k++)
    cyl(
      sheath,
      gold,
      0,
      0,
      0.26 + 0.121 * k,
      0.054 - 0.002 * k,
      0.054 - 0.002 * k,
      0.01,
      12,
    ).rotation.x = PI / 2
}
