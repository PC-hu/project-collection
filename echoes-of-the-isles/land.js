import * as T from 'three'
import {
  V,
  grid,
  group,
  mesh,
  ball,
  gem,
  cyl,
  ring,
  box,
  rod,
  seedRand,
  sin,
  cos,
  tau,
  PI,
  exp,
  abs,
  max,
  min,
  hypot,
  clamp,
  merge,
  glow,
  texture,
} from './geo.js'
import { places, feathers } from './story.js'
const sq = (x) => x * x
const bump = (x, z, r) => exp(-(x * x + z * z) / (r * r))
export function height(x, z) {
  const r = hypot(x, z),
    coast = 93 + 6 * sin(x * 0.09) + 6 * cos(z * 0.107) + 4 * sin((x - z) * 0.16)
  let y =
    5.7 +
    1.15 * cos(x * 0.133 + z * 0.038) +
    1.45 * sin(0.13 * z - 0.05 * x) +
    0.63 * cos(x * 0.21 + z * 0.151) +
    0.22 * sin(z * 0.34 - x * 0.327)
  y +=
    15.5 * bump(x, z - 79, 24) +
    13 * bump(x, z + 33, 24) +
    7 * bump(x + 42, z + 49, 20) +
    5 * bump(x - 58, z - 9, 21) -
    9 * bump(x + 26, z - 2, 16) -
    6 * bump(x - 77, z + 19, 16)
  y -= max(0, r - coast + 14) * 0.72
  let flat = clamp(1.72 - hypot(x, z + 24) / 7, 0, 1)
  return y * (1 - flat) + 17.6 * flat
}
export const routes = [
  [0, 2],
  [2, 1],
  [2, 3],
  [2, 6],
  [1, 5],
  [5, 6],
  [3, 4],
  [4, 6],
]
export function trail(x, z) {
  let d = 1e4
  for (let [i, j] of routes) {
    let a = places[i],
      b = places[j],
      u = b.x - a.x,
      v = b.z - a.z,
      t = clamp(((x - a.x) * u + (z - a.z) * v) / (u * u + v * v), 0, 1)
    d = min(d, hypot(x - a.x - u * t, z - a.z - v * t))
  }
  return d
}
const stone = '#f5e4c5',
  white = '#fff6db',
  shade = '#ac9e8e',
  gold = '#edb953',
  sea = '#208199',
  wood = '#855045',
  navy = '#285576'
export function world(scene, camera) {
  const rand = seedRand(1024),
    pick = (a) => a[Math.floor(rand() * a.length)]
  const ground = group(scene),
    movers = [],
    chunks = {},
    shadePts = [],
    barriers = []
  const at = (x, z, y = height(x, z)) => {
    let k = Math.floor(x / 26) + '_' + Math.floor(z / 26)
    return group((chunks[k] ??= group(ground)), x, y, z)
  }
  const dim = (x, z, r, s = 0.38) => shadePts.push({ x, z, r, s })
  const block = (x, z, r) => barriers.push({ x, z, r })
  const skyImage = new T.Texture(document.getElementById('sky'))
  skyImage.needsUpdate = true
  const skyMat = new T.ShaderMaterial({
    uniforms: { sky: { value: skyImage } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader:
      'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform sampler2D sky;void main(){vec3 n=normalize(d);float a=atan(n.x,-n.z)/6.283185+.5;float h=asin(n.y);vec2 uv=vec2(fract(a*2.-.64),clamp(.15+h*.86,.02,.991));vec3 c=texture2D(sky,uv).rgb;gl_FragColor=vec4(mix(c,vec3(.14,.42,.84),smoothstep(.86,1.44,h)),1.);}`,
  })
  const sky = mesh(scene, new T.SphereGeometry(410, 32, 20), skyMat)
  sky.renderOrder = -8
  const oceanM = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader: `uniform float time;varying vec3 world;
  float hash(vec2 v){return fract(sin(dot(v,vec2(12.417,78.233)))*43758.54);}
  float noise(vec2 v){vec2 i=floor(v),f=smoothstep(vec2(0.),vec2(1.),fract(v));return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  void main(){vec2 v=world.xz;float t=time*.48;float dist=distance(world,cameraPosition);float r=noise(v*.13+vec2(t*.23,.15));float n=noise(v*vec2(.87,4.1)+r*4.+vec2(-t,.8*t));float q=noise(v*.024+vec2(.05*t,.08*t));vec3 c=mix(vec3(.0,.49,.78),vec3(.16,.894,.862),clamp(.2+.5*q+.45*r-dist*.002,0.,1.));c+=.07*n+.47*smoothstep(.81,.92,n)*smoothstep(.25,.7,r);gl_FragColor=vec4(mix(c,vec3(.795,.941,1.),smoothstep(68.,248.,dist)),1.);}`,
  })
  const water = mesh(scene, new T.PlaneGeometry(600, 600), oceanM)
  water.rotation.x = -PI / 2
  const cave = '#515977'
  function tower(x, z, h, r = 2.4, roof = sea, base = height(x, z), withRoof = true) {
    let p = at(x, z, base)
    cyl(p, stone, 0, h * 0.43, 0, r, r * 0.78, h * 1.16, 12)
    cyl(p, shade, 0, 0.7, 0, r * 1.15, r * 1.1, 2.3, 12)
    for (let y of [0.21, 0.7, 0.95, 1]) {
      cyl(
        p,
        y === 0.95 ? gold : white,
        0,
        y * h,
        0,
        r * (1.17 - 0.187 * y),
        r * (1.155 - 0.187 * y),
        r * 0.163,
        12,
      )
    }
    for (let j = 0; j < 8; j++) {
      let v = group(p)
      v.rotation.y = (tau * j) / 8
      box(v, navy, 0, 0.834 * h, r * 0.798, r * 0.32, h * 0.14, 0.124)
      gem(v, gold, 0, 0.903 * h, r * 0.801, r * 0.174, 0.4, 0.061)
      box(v, white, r * 0.332, h * 0.446, r * 0.844, 0.21, h * 0.91, 0.21)
    }
    if (withRoof) {
      cyl(p, roof, 0, h + r * 1.264, 0, 1.23 * r, 0, 2.62 * r, 12)
      cyl(p, gold, 0, h + 0.03, 0, r * 1.258, r * 1.252, 0.121, 12)
      rod(p, gold, [0, h + r * 2.5, 0], [0, h + r * 3.31, 0], 0.115, 0.04)
      gem(p, gold, 0, h + r * 2.672, 0, r * 0.126, r * 0.219)
      for (let j = 0; j < 6; j++)
        rod(
          p,
          gold,
          [0, h + r * 2.65, 0],
          [1.24 * r * sin((j * PI) / 3), h, 1.24 * r * cos((j * PI) / 3)],
          0.027,
          0.06,
        )
    }
    if (Math.hypot(x, z) < 110) {
      dim(x, z, r * 2.6)
      block(x, z, r + 0.18)
    }
  }
  function windmill(x, z, h) {
    let y = height(x, z)
    tower(x, z, h, h * 0.192, '#c55d3f')
    const g = group(scene, x, y + 0.814 * h, z + h * 0.207)
    cyl(g, wood, 0, 0, 0, 0.429, 0.426, 0.64).rotation.x = PI / 2
    for (let j = 0; j < 4; j++) {
      let a = group(g)
      a.rotation.z = (j * PI) / 2
      box(a, wood, 0, 0.343 * h, 0, 0.17, h * 0.68, 0.145)
      box(a, '#fff1ce', h * 0.059, h * 0.418, 0, h * 0.115, h * 0.49, 0.071)
      for (let i = 0; i < 6; i++)
        box(
          a,
          i === 5 ? '#b9472c' : wood,
          h * 0.061,
          h * (0.19 + i * 0.092),
          0.04,
          h * 0.146,
          i === 5 ? 0.33 : 0.072,
          0.066,
        )
    }
    merge(g)
    movers.push((t) => (g.rotation.z = 0.28 * t + 0.4))
  }
  windmill(-14, 53, 9)
  windmill(65, 30, 10)
  windmill(-77, 29, 12)
  for (let [x, z, h, r] of [
    [63, 5, 22, 3.7],
    [69, 11, 12, 2.65],
    [48, 7, 14, 2.65],
    [59, 2, 12, 2.6],
    [69, -2, 15, 2.5],
    [57, -4, 17, 3],
    [-71, 17, 7, 2.35],
    [-57, 12, 9, 2.3],
    [-45, -51, 9, 2.7],
    [-53, -49, 7, 2.4],
    [-50, -37, 6, 1.9],
  ]) {
    tower(x, z, h, r, x < 0 ? '#aa5337' : sea, height(x, z), z > -32)
  }
  function house(x, z, s, rot = 0) {
    let g = at(x, z)
    g.scale.setScalar(s)
    g.rotation.y = rot
    box(g, stone, 0, 1, 0, 4, 4, 3.6)
    for (let j of [-1, 1]) {
      box(g, x < 0 ? '#c46642' : sea, j * 1.133, 3.42, 0, 2.832, 0.24, 4.29).rotation.z =
        -0.58 * j
      box(g, wood, 1.94 * j, 1, 1.775, 0.13, 4, 0.165)
      box(g, navy, 1.237 * j, 1.53, 1.801, 0.651, 1.02, 0.041)
      box(g, white, 1.237 * j, 1.53, 1.846, 0.076, 1.014, 0.054)
    }
    box(g, wood, 0, 1, 1.84, 1.157, 2.54, 0.162)
    box(g, wood, 0, 2.71, 1.85, 4.1, 0.2, 0.176)
    const roof = new T.Shape()
    roof.moveTo(-2, 2.8)
    roof.lineTo(0, 4.12)
    roof.lineTo(2, 2.8)
    roof.closePath()
    mesh(g, new T.ExtrudeGeometry(roof, { depth: 3.62, bevelEnabled: false }), stone, 0, 0, -1.81)
    for (let j of [-1, 1]) rod(g, wood, [0, 4.1, 1.824], [2 * j, 2.8, 1.824], 0.072)
    ball(g, navy, 0, 3.28, 1.823, 0.343, 0.343, 0.059, 2)
    ring(g, gold, 0, 3.28, 1.856, 0.341, 0.047, 14)
    box(g, shade, 1, 3.7, -0.95, 0.484, 2, 0.531)
    dim(x, z, 4 * s)
    block(x, z, 2.45 * s)
  }
  for (let k of [
    [-21, 54, 1.12, 0.311],
    [-17, 44, 0.98, -0.56],
    [13, 47, 1.19, 0.623],
    [-64, 13, 1, 0.3],
    [-69, 23, 1.42, 1.1],
    [-56, 29, 1, 0.2],
    [48, 15, 1, 0.25],
    [61, 23, 1.35, -1],
    [71, 20, 1.1, 0],
  ])
    house(...k)
  function column(x, z, h, r = 0.65) {
    let g = at(x, z)
    cyl(g, stone, 0, h * 0.44, 0, r, r * 0.841, h * 1.15, 8)
    for (let v of [0.04, 0.138, 0.91, 0.999])
      cyl(g, v === 0.91 || v === 0.138 ? gold : white, 0, v * h, 0, r * 1.358, r * 1.28, 0.32, 8)
    for (let j = 0; j < 5; j++)
      box(
        g,
        white,
        r * 0.885 * sin(j * 1.257),
        h * 0.51,
        r * 0.885 * cos(j * 1.257),
        0.161,
        h * 0.757,
        0.161,
      )
    dim(x, z, 2)
    block(x, z, r + 0.13)
  }
  for (let [x, z] of [
    [-5, 56],
    [6, 54],
    [-5, 20],
    [5, 19],
    [-7, 0],
    [7, -1],
    [32, -49],
    [46, -40],
    [49, -44],
    [-41, -39],
    [-43, -46],
    [-53, -42],
  ]) {
    column(x, z, 3 + 4 * rand())
  }
  const altar = at(0, -24)
  for (let j = 0; j < 3; j++)
    cyl(
      altar,
      j === 1 ? gold : stone,
      0,
      -0.29 + 0.115 * j,
      0,
      6 - 0.54 * j,
      6 - 0.54 * j,
      0.39,
      48,
    )
  for (let r of [2, 3.95, 4.53]) ring(altar, gold, 0, 0.152, 0, r, 0.062, 60).rotation.x = PI / 2
  for (let j = 0; j < 10; j++) {
    let a = (tau * (j + 1.5)) / 12,
      x = 8 * sin(a),
      z = -24 + 8 * cos(a)
    column(x, z, 4.6 + 5 * (1 - cos(a)), 0.77)
    gem(at(x, z), sea, 0, 5.8 + 5 * (1 - cos(a)), 0, 0.58, 1.43)
  }
  const halo = group(scene, 0, 38, -30)
  for (let r of [9, 11.36, 11.85])
    ring(halo, r === 11.36 ? stone : gold, 0, 0, 0, r, r === 11.36 ? 0.53 : 0.187, 96)
  for (let j = 0; j < 24; j++) {
    let a = group(halo)
    a.rotation.z = (j * PI) / 12
    gem(a, gold, 0, 10.25, 0, 0.74, j % 3 ? 1.72 : 3.67, 0.67)
    gem(a, sea, 0, 10.25, 0.56, 0.426, j % 3 ? 0.83 : 1.81, 0.233)
  }
  const crystal = group(scene, 0, 34, -30)
  gem(crystal, sea, 0, 0, 0, 2.72, 6.5)
  gem(crystal, glow('#88fffa'), 0, 0, 0, 2.818, 4.11)
  ring(crystal, gold, 0, 0, 0, 4, 0.19).rotation.x = 1.281
  merge(halo)
  movers.push((t) => {
    halo.rotation.z = t * 0.048
    crystal.rotation.y = 0.5 * t
    crystal.position.y = 34 + sin(t) * 0.59
  })
  for (let j = 0; j < 45; j++) {
    let a = j * 2.4,
      r = 158 + rand() * 89,
      x = r * sin(a),
      z = r * cos(a),
      w = 11 + rand() * 34,
      h = 19 + rand() * 48
    let g = at(x, z, -3)
    for (let i = 0; i < 5; i++) {
      let s = 1 - i * 0.119,
        dx = w * (rand() - 0.5),
        dz = w * (rand() - 0.5)
      ball(
        g,
        pick(['#77a3b4', '#7a96b0', '#66919e']),
        dx,
        0,
        dz,
        w * 0.72 * s,
        h * s,
        w * 0.6 * s,
        1,
      )
    }
  }
  for (let [x, y, z, s] of [
    [-75, 34, -93, 1],
    [-104, 19, 6, 0.66],
    [65, 63, -148, 0.68],
    [92, 46, -57, 1],
    [-40, 49, -115, 0.354],
    [126, 28, 39, 0.56],
    [34, 36, 134, 0.8],
    [-97, 58, 90, 1.1],
    [-17, 54, -172, 1.2],
  ]) {
    const g = at(x, z, y)
    g.scale.setScalar(s)
    cyl(g, '#7c97a3', 0, -6, 0, 2, 12, 12, 9)
    for (let j = 0; j < 11; j++) {
      let a = j * 2.4
      ball(g, '#648191', 6 * sin(a), -4, 6 * cos(a), 5, 4 + rand() * 6, 6)
      ball(g, '#74ae61', 7 * sin(a), -0.12, 7 * cos(a), 5, 1.719, 6, 1)
    }
    ball(g, '#77ad65', 0, 0.22, 0, 11, 1.944, 11, 1)
    tower(x, z, 11 * s, 2.89 * s, sea, y)
    tower(x + 5 * s, z + 1, 6 * s, 1.46 * s, sea, y)
    for (let j = 0; j < 5; j++) {
      let fx = x + 3.5 * s + (j - 2) * 0.721 * s,
        fz = z + 10 * s
      let m = cyl(
        at(fx, fz, 0),
        j % 2 ? '#adf6f5' : '#7addec',
        0,
        y / 2,
        0,
        0.52 * s,
        0.66 * s,
        y,
        6,
      )
      m.rotation.z = 0.012 * j
    }
  }
  const leaves = [],
    leafRand = seedRand(881)
  function tree(x, z, s, type) {
    let g = at(x, z)
    g.scale.setScalar(s)
    const pine = type === 3,
      colors = [
        ['#348668', '#6fb648', '#a1d444', '#bddf4c'],
        ['#c9608a', '#ed85a2', '#ffb0bf', '#ffd2d5'],
        ['#b85428', '#f88b27', '#fcb938', '#ffdd59'],
        ['#276456', '#388570', '#55a276', '#9ac75d'],
      ][type]
    cyl(g, '#714b46', 0, 1.95, 0, 0.393, 0.139, 4.6, 7)
    if (pine)
      for (let j = 0; j < 4; j++)
        cyl(g, colors[j], 0, 2.79 + j * 1.21, 0, 2.04 - j * 0.338, 0, 3.42, 10)
    else {
      for (let j = 0; j < 5; j++) {
        let a = j * 2.4,
          x = 1.637 * cos(a),
          z = 1.637 * sin(a),
          y = 3.1 + rand() * 1.575
        rod(g, '#704a46', [0, 1.7, 0], [x, y, z], 0.204, 0.091)
        for (let i = 0; i < 3; i++) {
          let cx = x + (rand() - 0.5) * 1.645,
            cy = y + i * 0.43,
            cz = z + (rand() - 0.5) * 1.5,
            k = 1 + rand() * 0.71
          ball(g, colors[i], cx, cy, cz, k * 1.351, k * 0.759, k * 1.08, 1).rotation.y = a
          for (let v = 0; v < 3; v++)
            ball(
              g,
              colors[min(3, i + 1)],
              cx + rand() * 2.5 - 1.25,
              cy + 0.581,
              cz + rand() * 1.6 - 0.8,
              0.799,
              0.57,
              0.866,
            )
        }
      }
      ball(g, colors[2], 0, 5.56, 0, 2.34, 1.485, 2.396, 1)
      ball(g, colors[3], -0.38, 6.31, 0.06, 1.973, 0.888, 1.599, 1)
      for (let l = 0; l < 104; l++) {
        let a = l * 2.4,
          r = leafRand() * 0.59 + 2.87,
          dx = cos(a) * r,
          dz = sin(a) * r
        let dy = 3.42 + leafRand() * 2.322 + sin(5 * a) * 0.55
        if (l > 68) {
          dx *= 0.68
          dz *= 0.68
          dy += 1.13
        }
        leaves.push([
          x + s * dx,
          height(x, z) + s * dy,
          z + s * dz,
          s * (0.82 + leafRand() * 0.82),
          a,
          colors[dy > 5.64 ? 3 : dy > 4.127 ? 2 : 1],
        ])
      }
    }
    dim(x, z, 4.6 * s, 0.48)
    dim(x + 1.78 * s, z + 1.296 * s, 3.5 * s, 0.33)
    block(x, z, 0.348 * s + 0.15)
  }
  for (let j = 0; j < 355; j++) {
    let x = (rand() - 0.5) * 183,
      z = (rand() - 0.5) * 181,
      y = height(x, z)
    if (
      y < 1.25 ||
      trail(x, z) < 4.85 ||
      hypot(x, z + 24) < 12 ||
      barriers.some((o) => hypot(o.x - x, o.z - z) < o.r + 1.4) ||
      hypot(x, z - 70) < 9
    )
      continue
    tree(
      x,
      z,
      0.563 + rand() * 0.799,
      x > 17 && z < -8 ? 1 : x < -20 && z >= 0 ? 2 : z < -28 ? 3 : 0,
    )
  }
  for (let a of [
    [-7.55, 68, 1.28, 0],
    [8.87, 64, 1.16, 0],
    [14, 55, 0.876, 0],
    [39, -54, 1.477, 1],
    [-34, -45, 1.39, 3],
  ])
    tree(...a)
  for (let i = 0; i < 600; i++) {
    let x = (rand() - 0.5) * 203,
      z = (rand() - 0.5) * 201,
      y = height(x, z),
      d = trail(x, z)
    if (y < -0.86 || d < 2.44 || hypot(x, z + 24) < 8 || hypot(x, z - 73) < 6) continue
    let g = at(x, z),
      s = 0.26 + rand() * 0.94
    if (i % 3 === 0 || y < 1.1) {
      if (y < 1) s *= 2
      for (let j = 0; j < 3; j++)
        ball(
          g,
          pick(['#95a2a5', '#879497', '#aeb8ab']),
          j * s * 0.51,
          -0.1,
          0,
          s * 0.838,
          s * (1.25 - 0.293 * j),
          s * 0.791,
          0,
        ).rotation.y = j * 0.44
      dim(x, z, 2.2 * s, 0.33)
    } else {
      for (let j = 0; j < 6; j++)
        ball(
          g,
          pick(['#569844', '#85bb3c', '#4a9e57', '#92ca45']),
          s * (rand() - 0.5) * 1.846,
          s * rand() * 0.53,
          s * (rand() - 0.5) * 1.68,
          s * 0.712,
          s * 0.562,
          s * 0.744,
        )
      dim(x, z, 1.75 * s, 0.29)
    }
  }
  for (let i = 0; i < 840; i++) {
    let x = rand() * 150 - 75,
      z = rand() * 153 - 72,
      y = height(x, z)
    if (trail(x, z) > 1.394 || y < 0.33 || hypot(x, z + 24) < 6) continue
    const s = 0.14 + 0.56 * rand()
    ball(at(x, z), pick(['#e8d4a0', '#e2c997', '#dac89e']), 0, -0.051, 0, s, 0.09, s * 0.757, 0)
  }
  const inkTex = texture(512, 512, (g, w, h) => {
    g.fillStyle = '#888'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 23000; i++) {
      const lum = 47 + leafRand() * 169,
        L = i < 1000 ? 9 : 2.72
      g.fillStyle = 'rgba(' + lum + ',' + lum + ',' + lum + ',.53)'
      g.beginPath()
      g.ellipse(
        leafRand() * w,
        leafRand() * h,
        L * leafRand() + 0.42,
        L * leafRand() + 0.28,
        leafRand() * PI,
        0,
        tau,
      )
      g.fill()
    }
  })
  inkTex.wrapS = inkTex.wrapT = T.RepeatWrapping
  inkTex.colorSpace = T.NoColorSpace
  const camRadius = { value: 5 }
  const scenery = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  function enrich(m, hollow) {
    m.onBeforeCompile = (s) => {
      s.uniforms.paper = { value: inkTex }
      s.uniforms.camRadius = camRadius
      s.vertexShader =
        'varying vec3 vWorld;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvWorld=(modelMatrix*vec4(position,1.)).xyz;',
        )
      s.fragmentShader =
        'uniform sampler2D paper;uniform float camRadius;varying vec3 vWorld;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    ${hollow ? 'if(length(vViewPosition)<camRadius && length(vViewPosition.xy)<1.04+0.17*vViewPosition.z) discard;' : ''}
    vec2 coords=vWorld.xz+vWorld.y*vec2(.36,.72);
    float ink=texture2D(paper,coords*.102).r-.527;
    float grain=texture2D(paper,coords*.442).r-.527;
    diffuseColor.rgb*=1.+ink*.72+grain*.43;
   `,
        )
    }
    m.customProgramCacheKey = () => (hollow ? 'scenery' : 'terrain')
  }
  enrich(scenery, true)
  for (let k in chunks) {
    const block = merge(chunks[k])
    if (!block) continue
    block.material = scenery
    block.castShadow = block.receiveShadow = true
  }
  const leafTex = texture(128, 128, (g) => {
    for (let j = 0; j < 63; j++) {
      const a = leafRand() * tau,
        l = leafRand() * 49,
        h = leafRand() * 52 + 201
      g.fillStyle = 'rgb(' + h + ',' + h + ',' + h + ')'
      g.beginPath()
      g.ellipse(
        64 + l * cos(a),
        64 + l * sin(a) * 0.819,
        6 + leafRand() * 9,
        3 + leafRand() * 4,
        a + 0.68,
        0,
        tau,
      )
      g.fill()
    }
  })
  const leafMat = new T.MeshLambertMaterial({
    color: '#ffffff',
    map: leafTex,
    alphaTest: 0.52,
    side: T.DoubleSide,
  })
  const panels = new T.InstancedMesh(new T.PlaneGeometry(), leafMat, leaves.length),
    leafDummy = new T.Object3D()
  leaves.forEach(([x, y, z, s, a, c], i) => {
    leafDummy.position.set(x, y, z)
    leafDummy.scale.set(s, s * 0.82, s)
    leafDummy.rotation.set(-0.606, PI / 2 - a, leafRand() - 0.5, 'YXZ')
    leafDummy.updateMatrix()
    panels.setMatrixAt(i, leafDummy.matrix)
    panels.setColorAt(i, new T.Color(c))
  })
  panels.receiveShadow = true
  scene.add(panels)
  const n = 245,
    step = 224 / n,
    shadeMap = new Float32Array((n + 1) ** 2)
  for (let { x, z, r, s } of shadePts) {
    let x0 = (x + 112) / step,
      z0 = (z + 112) / step,
      l = r / step
    for (let a = max(0, Math.floor(x0 - l)); a <= min(n, x0 + l); a++)
      for (let b = max(0, Math.floor(z0 - l)); b <= min(n, z0 + l); b++) {
        let k = b * (n + 1) + a
        shadeMap[k] = min(
          0.65,
          shadeMap[k] + max(0, 1 - ((a - x0) ** 2 + (b - z0) ** 2) / l ** 2) * s,
        )
      }
  }
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  enrich(material, false)
  let terrain = grid(scene, material, n, n, (u, v) => {
    let x = u * 224 - 112,
      z = 112 - v * 224
    return [x, height(x, z), z]
  })
  terrain.receiveShadow = true
  let cols = [],
    c = new T.Color(),
    tmp = new T.Color(),
    pos = terrain.geometry.attributes.position
  for (let k = 0; k < pos.count; k++) {
    let x = pos.getX(k),
      y = pos.getY(k),
      z = pos.getZ(k),
      d = trail(x, z)
    let l = clamp(
      0.53 +
        0.21 * sin(x * 0.27 + z * 0.334) +
        0.135 * cos(z * 0.45 - x * 0.22) +
        0.09 * sin(z * 0.86) +
        rand() * 0.16,
      0,
      1,
    )
    c.set('#4aa36b').lerp(tmp.set(x > 15 && z < -9 ? '#b4cc73' : '#b5d84f'), l)
    if (y < 2) c.lerp(tmp.set(y < 0 ? '#8bd8ba' : '#ffdc93'), clamp((2 - y) * 1.363, 0, 1))
    if (d < 2.48 && y > 0.15) c.lerp(tmp.set('#efd096'), clamp(1.96 - d + rand() * 0.46, 0, 1))
    c.multiplyScalar(
      1 - shadeMap[(n - Math.floor(k / (n + 1))) * (n + 1) + (k % (n + 1))],
    ).toArray(cols, k * 3)
  }
  terrain.geometry.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  const blades = {},
    time = { value: 0 },
    wind = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  wind.onBeforeCompile = (s) => {
    s.uniforms.windTime = time
    s.vertexShader =
      'uniform float windTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.x+=uv.y*(0.048+0.081*sin(windTime*2.2+position.x*.73+position.z*.39));',
      )
  }
  const flowerTex = texture(128, 128, (c) => {
    c.translate(64, 64)
    for (let j = 0; j < 6; j++) {
      c.fillStyle = 'white'
      c.beginPath()
      c.ellipse(0, 27, 15, 31, 0, 0, tau)
      c.fill()
      c.rotate(PI / 3)
    }
    c.fillStyle = '#ffc533'
    c.beginPath()
    c.arc(0, 0, 17, 0, tau)
    c.fill()
  })
  const flowers = new T.MeshBasicMaterial({
    map: flowerTex,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.42,
  })
  function patch(x, z) {
    let key = Math.floor(x / 15) + ',' + Math.floor(z / 15)
    return (blades[key] ??= [
      { v: [], c: [], u: [] },
      { v: [], c: [], u: [] },
    ])
  }
  for (let k = 0; k < 17000; k++) {
    let x = rand() * 181 - 90,
      z = rand() * 178 - 87
    if (k < 1000) {
      x = (rand() - 0.5) * 28
      z = 73 + (rand() - 0.5) * 28
    }
    const y = height(x, z)
    if (y < 0.8 || trail(x, z) < 1.57 || hypot(x, z + 24) < 6) continue
    const [p, f] = patch(x, z),
      bloom = rand() < (z > 57 ? 0.33 : 0.166),
      kind = pick(['#fffdf4', '#fffff3', '#ffda53', '#fff8f0', '#93baff', '#ffadc6'])
    for (let j = 0; j < 8; j++) {
      let a = x + rand() * 1.74 - 0.87,
        b = z + rand() * 1.74 - 0.87,
        h = height(a, b) - 0.066,
        L = 0.134 + rand() * 0.315,
        s = rand() * 0.045 + 0.021,
        ax = rand() * 0.218 - 0.053
      p.v.push(a - s, h, b - 0.026, a + s, h, b + 0.025, a + ax, h + L, b + 0.062)
      p.u.push(0, 0, 1, 0, 0.5, 1)
      p.c.push(
        0.129,
        0.38,
        0.069,
        0.167,
        0.409,
        0.08,
        0.431 + rand() * 0.33,
        0.64 + rand() * 0.24,
        0.079,
      )
      if (bloom && j < 4) {
        let r = 0.069 + rand() * 0.088,
          A = a + ax,
          B = b + 0.059,
          H = h + L - 0.026
        f.v.push(
          A - r,
          H - 0.042,
          B + r,
          A + r,
          H - 0.042,
          B + r,
          A + r,
          H + 0.067,
          B - r,
          A - r,
          H - 0.042,
          B + r,
          A + r,
          H + 0.067,
          B - r,
          A - r,
          H + 0.067,
          B - r,
        )
        f.u.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1)
        for (let i = 0; i < 6; i++) f.c.push(...c.set(kind).toArray())
      }
    }
  }
  const tufts = []
  for (let pair of Object.values(blades))
    for (let i = 0; i < 2; i++) {
      let { v, c, u } = pair[i]
      if (!v.length) continue
      let geo = new T.BufferGeometry()
      for (let [key, vals, len] of [
        ['position', v, 3],
        ['color', c, 3],
        ['uv', u, 2],
      ])
        geo.setAttribute(key, new T.Float32BufferAttribute(vals, len))
      geo.computeVertexNormals()
      geo.computeBoundingSphere()
      const tuft = mesh(scene, geo, i ? flowers : wind)
      tuft.receiveShadow = true
      tufts.push(tuft)
    }
  const birds = []
  for (let j = 0; j < 24; j++) {
    let g = group(scene),
      p = group(g)
    for (let a of [-1, 1]) gem(p, white, 0.422 * a, 0, 0, 0.57, 0.061, 0.2).rotation.z = a * 0.235
    merge(p)
    birds.push(g)
  }
  return {
    barriers,
    tick(t, zoom) {
      camRadius.value = zoom - 0.51
      sky.position.copy(camera.position)
      oceanM.uniforms.time.value = time.value = t
      for (let m of movers) m(t)
      for (let a of tufts)
        a.visible =
          a.geometry.boundingSphere.center.distanceTo(camera.position) <
          (a.material === wind ? 36 : 47)
      for (let [i, b] of birds.entries()) {
        let a = t * 0.146 + i * 0.526
        b.position.set(
          37 * cos(a) + sin(i * 37) * 24,
          26 + sin(a * 2) * 3 + i * 0.45,
          49 * sin(a) + 15 * cos(i * 23),
        )
        b.rotation.y = -a
        b.rotation.z = 0.32 * sin(4 * t + i)
      }
    },
  }
}
