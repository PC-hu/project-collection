import { group, batch, cyl, ring, oval, rod, box, surface, span, tau, v } from './shapes.js'

const hubY = 2.22
const tab = v(0.405, 0.05, -0.17)
const horn = v(0.51, 0, -0.23)

function screw(p, m, x, y, z, r) {
  cyl(p, m.graphite, x, y, z, r * 1.3, r * 0.35, 16)
  cyl(p, m.silver, x, y + r * 0.4, z, r, r * 0.75, 6)
  cyl(p, m.ink, x, y + r * 0.8, z, r * 0.44, r * 0.1, 6)
}

function crown(p, m) {
  cyl(p, m.graphite, 0, 0, 0, 0.207, 0.18, 12)
  for (const s of [-1, 1]) {
    ring(p, m.silver, s * 0.1, 0.09, 0.227, 0.052, 0.013)
    ring(p, m.ink, s * 0.13, 0.08, 0.18, 0.025)
  }
  for (let i = 0; i < 4; i++) {
    const fork = group(p, 'fork')
    fork.rotation.y = (i * tau) / 4
    for (const s of [-1, 1]) {
      box(fork, m.steel, 0.25, s * 0.069, 0, 0.32, 0.082, 0.178, 0.023)
      box(fork, m.graphite, 0.26, s * 0.112, 0, 0.2, 0.014, 0.066, 0.006)
    }
    cyl(fork, m.graphite, 0.35, 0, 0, 0.086, 0.226)
    screw(fork, m, 0.35, 0.116, 0, 0.048)
    screw(fork, m, 0.166, 0.133, 0, 0.027)
    for (const [x, r, w, mat] of [
      [0.314, 0.065, 0.17, m.ink],
      [0.405, 0.093, 0.046, m.silver],
      [0.457, 0.072, 0.062, m.graphite],
      [0.451, 0.078, 0.019, m.brass],
    ]) {
      cyl(fork, mat, x, 0, 0, r, w).rotation.z = Math.PI / 2
    }
    for (const s of [-1, 1]) {
      rod(fork, m.brass, v(0.12, 0.004, s * 0.135), v(0.31, 0.004, s * 0.074), 0.024)
    }
  }
  cyl(p, m.silver, 0, 0.154, 0, 0.126, 0.049)
  cyl(p, m.ink, 0, 0.183, 0, 0.088, 0.033, 12)
  oval(p, m.orange, 0, 0.202, 0, 0.091, 0.035, 0.091)
  ring(p, m.brass, 0.2, 0.085, 0.096, 0.01)
  batch(p)
}

function grip(p, m) {
  cyl(p, m.silver, 0.553, 0, 0, 0.083, 0.153, 24, 0.062).rotation.z = Math.PI / 2
  cyl(p, m.graphite, 0.51, 0, 0, 0.092, 0.054).rotation.z = Math.PI / 2
  rod(p, m.steel, v(0.51, 0, 0), horn, 0.033)
  rod(p, m.silver, v(0.621, 0, 0), horn, 0.022)
  oval(p, m.brass, ...horn.toArray(), 0.043)
  for (const s of [-1, 1]) {
    box(p, m.steel, 0.73, s * 0.044, 0, 0.324, 0.049, 0.163, 0.021)
    box(p, m.silver, 0.73, s * 0.069, 0, 0.23, 0.012, 0.115, 0.006)
  }
  for (const x of [0.67, 0.82]) {
    cyl(p, m.graphite, x, 0, 0, 0.036, 0.161)
    screw(p, m, x, 0.082, 0, 0.027)
  }
  batch(p)
}

function blade(p, m) {
  // Rounded front edge, swept tip and contrasting bands make the roll visible.
  const profile = [
    [0.594, 0.069, 0, m.ink],
    [0.89, 0.078, 0, m.orange],
    [0.93, 0.09, 0, m.ivory],
    [0.95, 0.096, 0, m.blade],
    [1.14, 0.16, 0.036, m.blade],
    [1.34, 0.166, 0.046, m.blade],
    [4.86, 0.132, 0.05, m.ivory],
    [4.95, 0.132, 0.05, m.blade],
    [5.02, 0.132, 0.05, m.orange],
    [5.23, 0.12, 0.087, m.orange],
    [5.38, 0.091, 0.16, m.ink],
    [5.4, 0.002, 0.181],
  ]
  for (let j = 1; j < profile.length; j++) {
    const [x, w, z, mat] = profile[j - 1],
      [end, b, d] = profile[j]
    const section = (u, t, extra = 0) => {
      const a = t * tau,
        width = w + u * (b - w)
      return v(
        x + (end - x) * u,
        Math.sin(a) * (width * 0.11 + 0.008 + extra) * (1 - 0.45 * Math.cos(a)),
        z + (d - z) * u + Math.cos(a) * (width + extra),
      )
    }
    surface(p, mat, 1, 24, section)
    if (j >= 5 && j <= 6) surface(p, m.steel, 1, 5, (u, t) => section(u, 0.415 + 0.17 * t, 0.001))
  }
  batch(p)
}

function plateBase(p, m) {
  ring(p, m.silver, -0.04, 0.123, 0.349, 0.056)
  ring(p, m.ink, 0, 0.125, 0.36, 0.029)
  ring(p, m.steel, -0.081, 0.128, 0.288, 0.03)
  for (let i = 0; i < 3; i++) {
    const lug = group(p, 'bracket')
    lug.rotation.y = 0.31 + (i * tau) / 3
    box(lug, m.graphite, 0.349, -0.044, 0, 0.167, 0.066, 0.096, 0.018)
    screw(lug, m, 0.399, -0.007, 0, 0.029)
  }
  batch(p)
}
function plateUpper(p, m) {
  ring(p, m.brass, 0.018, 0.153, 0.35, 0.023)
  ring(p, m.graphite, 0.05, 0.111, 0.346, 0.056)
  ring(p, m.silver, 0.076, 0.11, 0.284, 0.024)
  ring(p, m.ink, 0.082, 0.121, 0.17, 0.017)
  for (let i = 0; i < 4; i++) {
    const lug = group(p, 'rotating bracket')
    lug.rotation.y = (i * tau) / 4
    box(lug, m.steel, 0.338, 0.053, -0.17, 0.213, 0.06, 0.105, 0.015)
    oval(lug, m.brass, ...tab.toArray(), 0.047)
    screw(lug, m, 0.324, 0.088, -0.17, 0.023)
    for (const a of [0, 0.46, 0.92, 1.38]) screw(lug, m, 0.241 * Math.cos(a), 0.092, 0.241 * Math.sin(a), 0.016)
  }
  batch(p)
}

function makeLink(p, m) {
  const link = group(p, 'pitch link')
  const shaft = cyl(link, m.silver, 0, 0, 0, 0.016, 1)
  const sleeve = cyl(link, m.orange, 0, 0, 0, 0.025, 0.56)
  const ends = [-1, 1].map((s) => {
    const end = group(link, 'joint')
    oval(end, m.graphite, 0, 0, 0, 0.035)
    cyl(end, m.silver, 0, -s * 0.046, 0, 0.028, 0.042, 6)
    cyl(end, m.brass, 0, -s * 0.078, 0, 0.023, 0.024, 12)
    return batch(end)
  })
  return function connect(a, b) {
    span(shaft, a, b)
    sleeve.position.copy(shaft.position)
    sleeve.quaternion.copy(shaft.quaternion)
    sleeve.scale.y = shaft.scale.y
    for (const [i, end] of ends.entries()) {
      end.position.copy(i ? b : a)
      end.quaternion.copy(shaft.quaternion)
    }
  }
}

export function buildRotor(root, m) {
  const mast = group(root, 'mast')
  cyl(mast, m.steel, 0, 1.73, 0, 0.083, 0.986)
  for (const [y, r, h, mat] of [
    [1.269, 0.271, 0.107, m.ink],
    [1.33, 0.224, 0.057, m.silver],
    [1.38, 0.16, 0.06, m.graphite],
    [1.421, 0.128, 0.042, m.brass],
    [1.995, 0.105, 0.09, m.ink],
    [2.047, 0.137, 0.04, m.silver],
  ]) {
    ring(mast, mat, y, 0.078, r, h)
  }
  batch(mast)
  const head = group(root, 'head')
  crown(group(head, 'crown'), m)
  const plate = group(root, 'plate')
  plateBase(group(plate, 'stationary'), m)
  const rotating = group(plate, 'rotating')
  plateUpper(rotating, m)
  const supports = [0, 1, 2].map(() => cyl(plate, m.steel, 0, 0, 0, 0.026, 1))
  const links = group(root, 'links')
  const blades = group(root, 'blades')
  const arms = []
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4
    const pivot = group(head, 'pivot')
    pivot.rotation.y = a
    const cuff = group(pivot, 'cuff')
    const azimuth = group(blades, 'azimuth')
    azimuth.rotation.y = a
    const wing = group(azimuth, 'blade')
    if (!i) {
      grip(cuff, m)
      blade(wing, m)
    } else {
      cuff.add(arms[0].cuff.clone())
      wing.add(arms[0].wing.clone())
    }
    arms.push({ a, cuff, wing, connect: makeLink(links, m) })
  }

  for (const arm of arms) arm.wing.scale.x = 0.92

  // Teaching animation only. Evaluate both endpoints in the model frame so
  // callers may move, scale or reparent the whole aircraft independently.
  function update({ phase, collective, cyclic, spread }) {
    const lift = (collective - 0.35) * 0.17
    plate.position.y = 1.706 + lift + spread * 0.52
    plate.rotation.z = cyclic * 0.239
    rotating.rotation.y = head.rotation.y = blades.rotation.y = phase
    head.position.y = hubY + spread * 1.61
    blades.position.y = head.position.y + spread * 0.67
    supports.forEach((part, i) => {
      const a = 0.31 + (i * tau) / 3
      const base = v(0.235, 1.278 + spread * 0.52, 0).applyAxisAngle(v(0, 1, 0), a)
      const pivot = v(0.397, -0.044, 0).applyAxisAngle(v(0, 1, 0), a)
      span(part, base.sub(plate.position).applyQuaternion(plate.quaternion.clone().invert()), pivot)
    })
    for (const { a, cuff, wing, connect } of arms) {
      const axis = v(0, 1, 0)
      const bottom = tab
        .clone()
        .applyAxisAngle(axis, a + phase)
        .applyQuaternion(plate.quaternion)
      const angle = 0.09 + 2.5 * (lift + bottom.y - tab.y)
      cuff.rotation.x = wing.rotation.x = angle
      wing.position.x = spread * 0.32

      const top = horn
        .clone()
        .applyQuaternion(cuff.quaternion)
        .applyAxisAngle(axis, a + phase)
        .add(head.position)
      bottom.add(plate.position)
      bottom.y += spread * 0.545
      top.y -= spread * 0.545
      connect(bottom, top)
    }
  }
  return { layers: { blades, head, links, plate, mast }, update }
}
