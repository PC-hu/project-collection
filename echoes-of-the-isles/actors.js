import { coiffure, wardrobe, dressLimb, swordDetail } from './costume.js'
import * as T from 'three'
import {
  V,
  mesh,
  box,
  group,
  ball,
  cyl,
  gem,
  rod,
  ring,
  grid,
  PI,
  sin,
  cos,
  clamp,
  merge,
  glow,
  shadow,
  seedRand,
  texture,
} from './geo.js'
import { people } from './story.js'
import { sculptFace } from './faces.js'
const gold = '#edb954',
  light = '#fff0ab',
  ink = '#23304b',
  dark = '#19253e',
  ivory = '#fff8db'
function strand(p, c, pts, w, d = w * 0.55) {
  const curve = new T.CatmullRomCurve3(pts.map((x) => V(...x)))
  grid(p, c, 6, 7, (u, v) => {
    let pt = curve.getPoint(v),
      z = curve.getTangent(v),
      x = V(0, 0, 1).cross(z)
    if (x.length() < 0.15) x = V(1, 0, 0).cross(z)
    x.normalize()
    const y = z.clone().cross(x),
      t = u * PI * 2,
      r = (0.48 + 0.6 * sin(PI * Math.pow(v, 0.66))) * (1 - v ** 5) + 0.002
    return pt
      .addScaledVector(x, w * r * cos(t))
      .addScaledVector(y, d * r * sin(t))
      .toArray()
  })
}
function face(p, h) {
  const skin = h.id === 1 ? '#d98f6b' : '#ffdbbc'

  const eyes = new T.MeshBasicMaterial({
    map: texture(256, 128, (ctx) => {
      ctx.translate(128, 64)
      for (let j of [-1, 1]) {
        ctx.save()
        ctx.scale(j, 1)
        ctx.fillStyle = '#fff9ef'
        ctx.beginPath()
        ctx.ellipse(54, -4, 26, h.kid ? 19 : 13, -0.1, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = ink
        ctx.beginPath()
        ctx.ellipse(50, -5, h.kid ? 17 : 12, h.kid ? 22 : 15, 0, 0, 7)
        ctx.fill()
        ctx.fillStyle = h.id === 3 ? '#eeae40' : h.color
        ctx.beginPath()
        ctx.ellipse(50, 0, h.kid ? 14 : 10, h.kid ? 15 : 9, 0, 0, 7)
        ctx.fill()
        ctx.fillStyle = '#1a273f'
        ctx.beginPath()
        ctx.arc(50, -7, h.kid ? 10 : 7, 0, 7)
        ctx.fill()
        ctx.strokeStyle = '#492e33'
        ctx.lineWidth = 6
        ctx.beginPath()
        ctx.moveTo(27, -9)
        ctx.quadraticCurveTo(57, h.kid ? -37 : -20, 83, h.kid ? -17 : -22)
        ctx.stroke()
        ctx.fillStyle = 'white'
        ctx.beginPath()
        ctx.arc(55, -11, 4, 0, 7)
        ctx.fill()
        ctx.strokeStyle = '#674440'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(24, -27)
        ctx.lineTo(72, -38)
        ctx.stroke()
        ctx.restore()
      }
      ctx.strokeStyle = '#a0504b'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(-14, 43)
      ctx.quadraticCurveTo(0, 48, 14, 40)
      ctx.stroke()
    }),
    transparent: true,
    side: T.DoubleSide,
  })
  ball(p, skin, 0, 0, 0, 0.194, 0.24, 0.194, 4)
  grid(p, eyes, 26, 10, (u, v) => {
    let a = (u - 0.5) * 2.0,
      b = (v - 0.5) * 1.05 - 0.23
    return [0.197 * sin(a) * cos(b), 0.243 * sin(b), -0.198 * cos(a) * cos(b)]
  })
  const hair = h.hair,
    rand = seedRand(987 + h.id),
    shade = new T.Color(hair).multiplyScalar(0.72)
  ball(p, shade, 0, 0.074, 0.033, 0.24, 0.235, 0.239, 3)
  for (let j of [-1, 1]) {
    ball(p, skin, 0.185 * j, -0.042, 0.01, 0.035, 0.055, 0.029, 1)
    rod(p, gold, [j * 0.194, -0.06, 0], [j * 0.2, -0.135, 0.01], 0.008)
    gem(p, h.gem, j * 0.2, -0.149, 0.01, 0.018, 0.038)
    if (h.id === 3)
      ring(p, gold, j * 0.08, -0.044, -0.185, 0.061, 0.005, 16).rotation.y = -j * 0.36
  }
  for (let i = 0; i < 26; i++) {
    let a = ((i - 13) * PI) / 13,
      f = cos(a),
      s = sin(a),
      side = rand() * 0.07 + 0.022
    let y = f > 0.64 ? 0.048 + rand() * 0.052 : -0.13 - rand() * 0.09

    strand(
      p,
      i % 4 ? hair : shade,
      [
        [0, 0.268, 0.003],
        [0.16 * s, 0.235, -0.153 * f + 0.015],
        [0.218 * s, 0.113, -0.23 * f + 0.026],
        [0.225 * s - side, y, -0.237 * f + 0.04],
      ],
      0.068,
      0.036,
    )
  }
  for (let i = 0; i < 17; i++) {
    let a = i * 2.399
    strand(
      p,
      i % 3 ? hair : shade,
      [
        [-0.06, 0.254, 0.025],
        [sin(a) * 0.1, 0.302, 0.135 * cos(a)],
        [0.207 * sin(a), 0.218, 0.224 * cos(a) + 0.025],
        [sin(a) * 0.263 - 0.044, 0.07 + 0.09 * rand(), cos(a) * 0.25 + 0.075],
      ],
      0.08,
      0.042,
    )
  }
  for (let j of [-1, 1])
    strand(
      p,
      hair,
      [
        [0.13 * j, 0.204, -0.126],
        [0.177 * j, 0.011, -0.141],
        [0.19 * j, -0.17, -0.107],
      ],
      0.04,
    )
  if (h.id === 4)
    for (let j of [-1, 1]) {
      rod(p, gold, [0.151 * j, 0.205, 0], [0.191 * j, 0.459, 0.038], 0.045, 0.014)
      rod(p, gold, [0.168 * j, 0.31, 0.02], [0.301 * j, 0.417, 0.028], 0.028, 0.009)
      gem(p, ivory, j * 0.283, 0.285, 0, 0.034, 0.063, 0.021)
      rod(p, gold, [j * 0.283, 0.391, 0], [j * 0.283, 0.285, 0], 0.006)
    }
  if ([1, 3].includes(h.id)) {
    const l = h.id === 3 ? 0.91 : 0.69
    for (let i = 0; i < 8; i++) {
      let x = (i - 3.5) * 0.041
      strand(
        p,
        i % 3 ? hair : shade,
        [
          [x, 0.115, 0.179],
          [x * 0.9, 0.01, 0.27],
          [x * 1.2, -0.38, 0.36],
          [x * 1.26 + 0.05, -l + 0.12 * rand(), 0.5],
        ],
        0.088,
      )
    }
  }
}
export function humanoid(parent, id) {
  const h = people[id],
    p = group(parent),
    base = group(p),
    body = group(base, 0, 0.97),
    head = group(body, 0, 0.891, -0.014),
    joints = [],
    arms = [],
    capes = [],
    wings = group(body, 0, 0.505, 0.151)
  const { cape, coat, gem: acc, kid } = h,
    skin = id === 1 ? '#d48a68' : '#ffdbbc',
    wear = group(body)
  base.scale.setScalar(kid ? 0.71 : id === 5 ? 1.06 : 1)
  head.scale.setScalar(kid ? 1.23 : 1)
  if (kid) head.position.y += 0.055
  if (id === 0 || id === 2) head.position.y += 0.029
  const bespoke = id === 0 || id === 2
  let blink, braid
  if (bespoke) {
    blink = sculptFace(head, kid)
    braid = coiffure(head, kid)
    braid?.removeFromParent()
  } else face(head, h)
  merge(head)
  if (braid) head.add(braid)
  ball(wear, ink, 0, 0.036, 0, 0.192, 0.144, 0.126, 2)
  const torso = cyl(wear, coat, 0, 0.336, 0, 0.16, bespoke ? 0.205 : 0.252, 0.523, 16)
  torso.scale.z *= 0.67
  cyl(wear, skin, 0, 0.646, -0.012, 0.086, 0.077, 0.192, 12)
  for (let j of [-1, 1]) {
    if (!bespoke) {
      rod(wear, cape, [0, 0.153, -0.115], [0.131 * j, 0.58, -0.14], 0.063, 0.081)
      rod(wear, gold, [0.024 * j, 0.13, -0.141], [0.201 * j, 0.6, -0.112], 0.01)
    }
    let skirt = group(wear, 0.137 * j, 0.059, 0)
    skirt.rotation.z = j * 0.175
    if (id === 2) skirt.scale.y = 0.42
    for (let m = 0; m < 2; m++)
      grid(skirt, m ? gold : coat, 6, 5, (a, b) => {
        let t = (a * 1.17 - 0.3) * PI,
          l = b * (m ? 0.035 : 0.97) + (m ? 0.965 : 0)
        return [
          j * (0.041 + sin(t) * (0.085 + 0.042 * l)),
          -l * (0.52 + a * 0.21),
          -cos(t) * 0.16 + 0.19 * l * l,
        ]
      })
    let leg = group(base, j * 0.095, 0.944, 0),
      calf = group(leg, 0, -0.445, 0)
    joints.push({ leg, calf })
    leg.rotation.z = 0.065 * j
    cyl(leg, ink, 0, -0.203, 0, 0.077, 0.105, 0.473, 12)
    ball(leg, ink, 0, -0.441, 0, 0.08, 0.087, 0.079, 1)
    cyl(calf, dark, 0, -0.198, 0, 0.06, 0.085, 0.415, 10)
    for (let yy of [-0.05, -0.079, -0.347])
      cyl(
        calf,
        yy === -0.05 ? gold : cape,
        0,
        yy,
        0,
        yy > -0.1 ? 0.087 : 0.067,
        yy > -0.1 ? 0.09 : 0.071,
        0.02,
      )
    gem(calf, gold, 0, -0.033, -0.069, 0.065, 0.099, 0.03)
    ball(calf, dark, 0, -0.407, -0.047, 0.082, 0.076, 0.147, 2)
    box(calf, '#382e41', 0, -0.461, -0.04, 0.145, 0.046, 0.233)
    let arm = group(body, 0.253 * j, 0.529, 0),
      fore = group(arm, 0, -0.3, 0)
    arms.push({ arm, fore })
    ball(arm, coat, 0, -0.117, 0, 0.089, 0.209, 0.099, 2)
    cyl(arm, cape, 0, -0.239, 0, 0.081, 0.096, 0.08)
    cyl(arm, gold, 0, -0.207, 0, 0.1, 0.095, 0.021)
    ball(arm, ink, 0, -0.301, 0, 0.071, 0.076, 0.078, 1)
    cyl(fore, ink, 0, -0.119, 0, 0.059, 0.076, 0.255)
    for (let y of [-0.027, -0.195, -0.225])
      cyl(fore, gold, 0, y, 0, y > -0.1 ? 0.08 : 0.062, y > -0.1 ? 0.08 : 0.066, 0.017)
    gem(fore, gold, j * 0.06, -0.09, 0, 0.029, 0.124, 0.056)
    ball(fore, ink, 0, -0.28, 0, 0.062, 0.094, 0.07, 1)
    if (bespoke) dressLimb(arm, fore, calf, j, kid)
    else {
      ball(arm, gold, 0, -0.013, 0, 0.12, 0.081, 0.136, 2)
      ball(arm, id === 5 ? ivory : coat, 0, 0.009, 0, 0.121, 0.078, 0.128, 2)
      gem(arm, gold, 0.103 * j, -0.02, 0, 0.028, 0.088, 0.061)
      gem(arm, acc, 0.125 * j, -0.012, 0, 0.024, 0.054, 0.039)
    }
    const cloth = group(body, 0, 0.543, 0.144)
    capes.push(cloth)
    if (id === 2) {
      cloth.position.x = 0.186 * j
      cloth.scale.set(0.47, 0.93, 0.27)
    }
    const clothLen = [1, 0.875, 0.51, 1.15, 0.715, 0.94][id]
    let clothFn = (a, b, offset = 0) => [
      j * (0.007 + 0.285 * a + 0.31 * b * a + 0.1 * b * b),
      -b * (1.06 + 0.17 * sin(PI * a) - 0.28 * a) * clothLen,
      0.04 + b * 0.133 + b * b * 0.35 + sin(9 * a + 0.5 * b) * (0.027 + b * 0.048) + offset,
    ]
    grid(cloth, cape, 16, 9, clothFn)
    for (let a of [0, 0.92, 0.98])
      grid(cloth, gold, 1, 10, (u, v) => clothFn(a + 0.019 * u, v, 0.006))
    for (let b of [0.765, 0.94])
      grid(cloth, gold, 14, 1, (u, v) => clothFn(u, b + v * 0.012 - 0.11 * abs2(u - 0.44), 0.012))
    grid(cloth, id === 2 ? '#f5ac39' : coat, 10, 2, (u, v) =>
      clothFn(u, 0.825 + v * 0.081 - 0.25 * abs2(u - 0.45), 0.018),
    )
    if (id !== 2) {
      for (let f of [-1, 1]) {
        grid(cloth, gold, 15, 2, (u, v) =>
          clothFn(0.445 + f * (0.016 * v + 0.234 * sin(u * PI)), 0.286 + 0.381 * u, 0.016),
        )
        grid(cloth, light, 8, 2, (u, v) =>
          clothFn(0.445 + f * (0.012 * v + 0.298 * sin(u * PI)), 0.39 + 0.203 * u, 0.02),
        )
      }
      grid(cloth, gold, 8, 3, (u, v) =>
        clothFn(0.445 + (v - 0.5) * 0.164 * sin(u * PI), 0.296 + u * 0.38, 0.023),
      )
      grid(cloth, acc, 8, 3, (u, v) =>
        clothFn(0.445 + (v - 0.5) * 0.156 * sin(u * PI), 0.391 + u * 0.161, 0.029),
      )
    }
    let w = group(wings)
    for (let k = 0; k < 8; k++) {
      let x = j * (2.44 - 0.171 * k),
        y = 0.8 - 0.227 * k,
        z = 0.14 * k
      const a = [j * 0.08, 0, 0],
        b = [j * (0.92 - 0.061 * k), 0.41 - 0.086 * k, 0.15 * k]
      strand(w, k % 2 === 0 ? ivory : acc, [a, b, [x, y, z]], 0.194, 0.057)
      rod(w, gold, b, [x, y, z], 0.02, 0.005)
    }
    rod(w, gold, [0, 0, 0], [j * 1.84, 0.86, 0], 0.078, 0.02)
    gem(w, acc, j * 1.824, 0.855, 0, 0.14, 0.25).rotation.z = -j * 1.119
  }
  function abs2(a) {
    return Math.abs(a)
  }
  for (let y of [0.081, 0.107, 0.163])
    cyl(
      wear,
      y === 0.107 ? ink : gold,
      0,
      y,
      0,
      0.202,
      0.2,
      y === 0.107 ? 0.102 : 0.02,
      16,
    ).scale.z *= 0.76
  if (bespoke) wardrobe(wear, kid)
  else {
    for (let i = 0; i < 3; i++)
      ball(
        wear,
        id === 2 ? '#fdb838' : cape,
        0,
        0.599 + i * 0.034,
        0.01,
        0.283 - 0.04 * i,
        0.078,
        0.216 - i * 0.023,
        2,
      ).rotation.z = 0.117 - i * 0.093
    ring(wear, gold, 0, 0.503, 0.238, 0.097, 0.016)
    gem(wear, acc, 0, 0.493, 0.252, 0.055, 0.114, 0.034)
    gem(wear, gold, 0, 0.532, -0.228, 0.069, 0.097, 0.018)
    gem(wear, acc, 0, 0.535, -0.243, 0.039, 0.063, 0.017)
  }
  if (id === 4) {
    ball(wear, coat, 0, 0.426, 0.23, 0.343, 0.26, 0.258, 2)
    for (let j of [-1, 1]) gem(wear, gold, 0.143 * j, 0.423, 0.448, 0.06, 0.144, 0.022)
    ring(wear, gold, 0, 0.419, 0.494, 0.078, 0.012)
  }
  if (id === 5)
    for (let j of [-1, 1]) {
      for (let k = 0; k < 3; k++)
        gem(
          wear,
          k === 1 ? gold : ivory,
          j * (0.284 + 0.015 * k),
          0.55 + 0.026 * k,
          0.041,
          0.165,
          0.074,
          0.193,
        ).rotation.z = j * 0.258
    }
  const sword = group(arms[1].fore, 0, -0.29, -0.028)
  rod(sword, ink, [0, 0, 0.21], [0, 0, -0.189], 0.027)
  rod(sword, gold, [-0.161, 0, -0.149], [0.16, 0, -0.149], 0.026)
  ring(sword, gold, 0, 0, -0.145, 0.079, 0.015).rotation.x = PI * 0.5
  gem(sword, acc, 0, 0, -0.16, 0.054, 0.062)
  gem(sword, '#e8fcff', 0, 0, -0.72, 0.066, 0.026, 0.591)
  rod(sword, gold, [0, 0.017, -0.183], [0, 0.013, -1.225], 0.012, 0.004)
  const sheath = group(wear, -0.257, 0.069, 0.02)
  sheath.rotation.x = 0.64
  rod(sheath, cape, [0, 0, 0], [0, 0, 0.97], 0.055, 0.032)
  for (let z of [0.03, 0.121, 0.941])
    cyl(
      sheath,
      gold,
      0,
      0,
      z,
      z > 0.5 ? 0.036 : 0.057,
      z > 0.5 ? 0.035 : 0.059,
      0.044,
    ).rotation.x = PI * 0.5
  rod(sheath, dark, [0, 0, 0], [0, 0, -0.31], 0.031)
  gem(sheath, gold, 0, 0, -0.309, 0.041, 0.05)
  rod(sheath, gold, [-0.119, 0, -0.027], [0.119, 0, -0.027], 0.029)
  if (bespoke) swordDetail(sword, sheath, kid)
  if (bespoke) {
    sword.removeFromParent()
    sheath.removeFromParent()
  }
  for (let a of [
    sword,
    ...(bespoke ? [sheath] : []),
    wings,
    wear,
    ...capes,
    ...joints.map((a) => a.calf),
    ...arms.map((a) => a.fore),
  ])
    merge(a)
  if (bespoke) {
    arms[1].fore.add(sword)
    wear.add(sheath)
  }
  function pose(t, move, air, glide, swipe = 0) {
    blink?.(performance.now() * 0.001)
    if (braid) {
      braid.rotation.z = 0.068 * sin(t * 1.4) + 0.104 * move * sin(t * 0.52)
      braid.rotation.x = -0.055 - 0.33 * move - (glide ? 0.52 : 0) + 0.044 * cos(t * 1.53)
    }
    const stride = sin(t),
      bob = move * Math.abs(stride) * 0.06,
      atk = sin(PI * swipe)
    body.position.y = 0.97 + bob + 0.009 * sin(t * 1.5)
    body.rotation.x = glide ? -0.66 : -0.127 * move
    body.rotation.y = move * stride * 0.111 + atk * 0.63
    head.rotation.x = -body.rotation.x * 0.64 + 0.032 * sin(t * 0.75)
    head.rotation.y = -body.rotation.y * 0.67
    wings.visible = glide
    wings.rotation.x = 0.088 * sin(3 * t)
    sword.visible = swipe > 0
    if (bespoke) sheath.visible = !sword.visible
    for (let i = 0; i < 2; i++) {
      const j = i ? 1 : -1,
        u = j * stride * move,
        { leg, calf } = joints[i],
        { arm, fore } = arms[i]
      leg.rotation.x = air ? (i ? 0.47 : -0.33) : 0.79 * u + 0.064
      calf.rotation.x = air ? -0.819 : -0.096 - 0.968 * move * Math.max(0, -j * cos(t))
      arm.rotation.x = glide ? 0.2 : -0.77 * u - 0.145 + (i ? atk * 1.53 : 0)
      arm.rotation.z = j * (glide ? 1.39 : 0.143 + 0.13 * move + (i ? 0.88 * atk : 0))
      fore.rotation.x = 0.249 + 0.44 * move
      if (i && bespoke) sword.rotation.x = -atk * 1.28
      fore.rotation.y = i ? atk * (swipe * 3.9 - 1.34) : 0
      capes[i].rotation.x = -0.08 - 0.47 * move - 0.044 * sin(3 * t + i * 0.65) - (air ? 0.19 : 0)
      capes[i].rotation.z = j * 0.04 + 0.06 * sin(2.1 * t)
    }
  }
  pose(0, 0, false, false, 0)
  return { p, pose }
}
export function specter(parent, boss) {
  const root = group(parent),
    p = group(root),
    purple = '#38255c',
    violet = '#704595',
    white = glow('#ff99ce')
  if (boss) p.scale.setScalar(2.55)
  ball(p, purple, 0, 0, 0, 0.68, 0.69, 0.56, 1)
  gem(p, violet, 0, -0.49, 0.08, 0.61, 1.01, 0.49)
  gem(p, glow('#ff49a9'), 0, -0.44, -0.456, 0.146, 0.252, 0.082)
  for (let s of [-1, 1]) {
    gem(p, white, 0.23 * s, 0.06, -0.511, 0.19, 0.073, 0.044).rotation.z = 0.369 * s
    rod(p, gold, [s * 0.318, 0.416, 0], [s * 0.75, 1.05, 0.18], 0.183, 0)
    gem(p, ivory, s * 0.354, 0.286, -0.44, 0.114, 0.414, 0.051).rotation.z = -s * 1.143
    for (let i = 0; i < 5; i++)
      gem(
        p,
        i % 2 ? violet : purple,
        s * (0.755 + i * 0.135),
        -0.48 + i * 0.179,
        0.197 * i,
        0.259,
        0.638,
        0.163,
      ).rotation.z = -s * 0.93
  }
  ring(p, gold, 0, 0.04, 0.53, 0.93, 0.03)
  merge(p)
  return { root, p }
}
