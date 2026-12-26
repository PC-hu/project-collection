import { ExtrudeGeometry, Shape } from 'three'
import { group, batch, cyl, ring, oval, rod, box, surface, mesh, tau, v } from './shapes.js'

function fin(p, mat, points, width) {
  const outline = new Shape()
  points.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)))
  outline.closePath()
  const geo = new ExtrudeGeometry(outline, {
    depth: width,
    bevelSegments: 3,
    steps: 1,
    bevelThickness: 0.022,
    bevelSize: 0.027,
  })
  return mesh(p, geo, mat, 0, 0, -width / 2)
}

function boom(p, m) {
  const shell = (x, t, h = 0) => {
    const u = (x - 2.08) / 2.62
    const edge = Math.max(0, (u - 0.664) * 3)
    const width = 0.347 - 0.221 * u + 0.045 * edge ** 2 + h
    const height = 0.356 - 0.211 * u + 0.319 * edge ** 3 + h
    return v(x, 0.24 + 0.419 * u + height * Math.cos(t), width * Math.sin(t))
  }
  const bands = [
    [2.08, m.orange],
    [2.35, m.ink],
    [2.41, m.orange],
    [2.49, m.ink],
    [2.54, m.orange],
    [3.599, m.ink],
    [3.616, m.orange],
    [4.7],
  ]
  for (const s of [-1, 1]) {
    for (let i = 1; i < bands.length; i++) {
      const [x, mat] = bands[i - 1]
      surface(p, mat, 14, 36, (u, t) => shell(x + (bands[i][0] - x) * u, Math.PI * s * t), s > 0)
    }
    if (m.serial)
      surface(p, m.serial, 18, 12, (u, t) =>
        shell(2.625 + 0.84 * (s > 0 ? u : 1 - u), s * (1.096 + 0.95 * t), 0.009),
      )
    for (const x of [2.384, 3.624, 4.373]) {
      for (let i = 0; i < 9; i++)
        oval(p, m.silver, ...shell(x, s * i * 0.35, 0.002).toArray(), 0.011, 0.011, 0.011, 8)
    }
    const wing = group(p, 'stabilizer', 3.859, 0.52, 0)
    wing.rotation.x = Math.PI / 2
    fin(
      wing,
      m.ink,
      [
        [-0.319, 0],
        [0.253, 0],
        [0.387, 1.352 * s],
        [0.056, 1.352 * s],
      ],
      0.049,
    )
    const end = group(p, 'end plate', 4.057, 0.51, 1.39 * s)
    fin(
      end,
      m.orange,
      [
        [-0.191, -0.05],
        [-0.123, -0.128],
        [0.206, -0.101],
        [0.248, 0.222],
        [0.021, 0.213],
      ],
      0.038,
    )
    oval(end, s > 0 ? m.green : m.red, 0.065, 0.235, 0, 0.067, 0.024, 0.031)
  }
  rod(p, m.ink, v(2.22, 0.561, 0), v(4.476, 0.849, 0), 0.023)
  for (let i = 0; i < 6; i++) {
    const x = 2.413 + 0.335 * i
    box(p, m.graphite, x, 0.589 + 0.129 * (x - 2.413), 0, 0.047, 0.058, 0.069, 0.009)
  }
}

export function buildTail(root, m) {
  const tail = group(root, 'tail')
  const shell = group(tail, 'tail structure')
  boom(shell, m)
  const end = group(shell, 'joint', 2.092, 0.24, 0)
  end.rotation.z = Math.PI / 2
  cyl(end, m.ink, 0, 0, 0, 0.357, 0.024, 48)
  ring(end, m.steel, 0.014, 0.241, 0.299, 0.019)
  cyl(end, m.graphite, 0, 0.008, 0, 0.129, 0.018, 24)
  const duct = group(shell, 'shroud', 5.206, 0.715, 0)
  duct.rotation.x = Math.PI / 2
  ring(duct, m.orange, 0, 0.511, 0.767, 0.29, 0.095, 92)
  ring(duct, m.graphite, 0, 0.484, 0.532, 0.312, 0.023, 92)
  for (const s of [-1, 1]) {
    ring(duct, m.ivory, 0.149 * s, 0.541, 0.59, 0.008, 0.002, 92)
    ring(duct, m.ink, 0.149 * s, 0.613, 0.623, 0.009, 0.002, 92)
    for (let i = 0; i < 22; i++) {
      const a = (i * tau) / 22
      cyl(duct, m.steel, 0.66 * Math.cos(a), 0.148 * s, 0.66 * Math.sin(a), 0.012, 0.012, 8)
    }
  }
  fin(
    shell,
    m.orange,
    [
      [4.724, 1.226],
      [5.36, 2.055],
      [5.919, 2.055],
      [5.734, 1.206],
      [5.259, 1.387],
    ],
    0.124,
  )
  fin(
    shell,
    m.ink,
    [
      [5.26, 1.939],
      [5.364, 2.062],
      [5.923, 2.062],
      [5.894, 1.939],
    ],
    0.132,
  )
  fin(
    shell,
    m.ink,
    [
      [4.795, 0.156],
      [5.467, -0.391],
      [5.832, -0.391],
      [5.669, 0.156],
      [5.206, 0.023],
    ],
    0.096,
  )
  for (const s of [-1, 1]) {
    const z = 0.089 * s
    for (let i = 0; i < 2; i++) {
      const x = 5.145 + 0.12 * i
      rod(shell, m.ivory, v(x, 1.541, z), v(x + 0.221, 1.822, z), 0.033)
    }
    rod(shell, m.ink, v(5.65, 1.345, z), v(5.825, 1.913, z), 0.008)
  }
  oval(shell, m.red, 5.651, 2.101, 0, 0.069, 0.045, 0.032)
  for (let i = 0; i < 3; i++) {
    const spoke = group(duct, 'spoke')
    spoke.rotation.y = (i * tau) / 3
    box(spoke, m.steel, 0.275, -0.118, 0.04, 0.492, 0.034, 0.065, 0.01).rotation.y = -0.18
  }
  batch(shell)
  const fan = group(tail, 'fan', 5.206, 0.715, 0)
  const hub = group(fan, 'fan hub')
  hub.rotation.x = Math.PI / 2
  cyl(hub, m.graphite, 0, 0, 0, 0.128, 0.296)
  ring(hub, m.silver, 0.13, 0.103, 0.133, 0.04)
  oval(hub, m.ivory, 0, 0.145, 0, 0.101, 0.071, 0.101)
  for (let i = 0; i < 10; i++) {
    const blade = group(hub, 'vane')
    blade.rotation.y = (i * tau) / 10
    blade.rotation.z = 0.033
    const edge = group(blade, 'edge')
    edge.rotation.y = -0.13
    edge.rotation.x = 0.361
    box(edge, m.ink, 0.263, 0, -0.011, 0.367, 0.017, 0.097, 0.008)
    box(edge, m.yellow, 0.444, 0, -0.011, 0.033, 0.019, 0.097, 0.008)
  }
  batch(fan)
  return { tail, fan }
}
