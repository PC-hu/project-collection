import * as T from 'three'
import { TAU, mix } from './navigation.mjs'
import { Batch, plane } from './geometry.mjs'

const pink = 0xff32ba,
  violet = 0x9948ff,
  amber = 0xffb024,
  steel = 0x31213e

function displays(scene, frame, lights, time, texture) {
  const screen = (x, y, z, w, h, rotation, index) => {
    const panel = plane(
      scene,
      w,
      h,
      [x, y, z],
      `
      uniform sampler2D wall;
      uniform float idx,time;
      void main(){
        vec2 uv=vUv;
        float pulse=.5+.5*cos(time*3.14159);
        float zoom=idx==1. ? .96+.017*pulse : .982-.036*sin(time*.56)*sin(time*.56);
        uv=(uv-.5)*zoom+.5;
        uv.y=(uv.y+2.-idx)/3.;
        vec3 art=texture2D(wall,uv).rgb;
        float pixels=abs(dFdy(vUv.y))*210.;
        float led=1.-.16*(1.-smoothstep(.14,.82,pixels))*pow(abs(sin(vUv.y*660.)),10.);
        gl_FragColor=vec4((art*(1.035+.035*pulse)+vec3(.035,.009,.035))*led,1.);
      }`,
      { wall: { value: texture }, idx: { value: index }, time },
    )
    panel.rotation.y = rotation
    frame.box(x, y, z - 0.35, w + 0.32, h + 0.34, 0.41, 0x100d1b, rotation)
    const point = (f, d, v = 0.08) => [
      x + w * f * Math.cos(rotation) + v * Math.sin(rotation),
      y + d,
      z - w * f * Math.sin(rotation) + v * Math.cos(rotation),
    ]
    for (const sign of [-1, 1]) {
      const dy = sign * (h / 2 + 0.39)
      frame.rod(point(-0.5, dy), point(0.5, dy), 0.059, 0xff71da)
      for (let k = -5; k <= 5; k++) lights.glow(...point(k * 0.094, dy), 2.25, pink, 0.65)
    }
    if (index !== 1) {
      const s = Math.sign(x),
        outer = point(s * 0.5, 0)
      frame.box(outer[0] + s * 0.81, y, outer[2] - 0.7, 2.16, h, 0.4, 0x85134e, rotation + s * 0.76)
      for (let j = -5; j <= 5; j++)
        frame.box(
          outer[0] + s * 0.82,
          y + j * 1.18,
          outer[2] - 0.42,
          2.08,
          0.13,
          0.07,
          0xff3787,
          rotation + s * 0.76,
        )
    }
  }
  screen(0, 8.76, -60.8, 22.4, 11.56, 0, 1)
  for (const s of [-1, 1]) screen(s * 24.5, 10.43, -55.6, 22.9, 12.68, -s * 0.145, s + 1)

  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 440
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#100d20'
  ctx.beginPath()
  ctx.moveTo(0, 440)
  ctx.lineTo(0, 192)
  ctx.quadraticCurveTo(1024, -176, 2048, 192)
  ctx.lineTo(2048, 440)
  ctx.closePath()
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f6ffff'
  ctx.shadowColor = '#91caff'
  ctx.strokeStyle = '#f1fbff'
  ctx.lineWidth = 4
  for (const [msg, y, font] of [
    ['WTCC-PX', 181, '1000 148px Arial, sans-serif'],
    ['网球音乐嘉年华', 383, '900 188px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'],
  ]) {
    ctx.font = font
    ctx.shadowBlur = 52
    ctx.fillText(msg, 1024, y)
    ctx.shadowBlur = 16
    ctx.strokeText(msg, 1024, y)
    ctx.fillText(msg, 1024, y)
  }
  const sign = plane(
    scene,
    25.4,
    5.43,
    [0, 23.87, -53.45],
    `
    uniform sampler2D label;
    void main(){
      vec4 c=texture2D(label,vUv);
      if(c.a<.5)discard;
      gl_FragColor=c;
    }`,
    { label: { value: new T.CanvasTexture(canvas) } },
  )
  sign.material.side = T.FrontSide
  frame.box(0, 22.4, -53.95, 25.4, 2.65, 0.6, 0x110f20)
}

// A four-chord lattice truss with diagonals on all faces.
function truss(frame, from, to, w = 0.63) {
  const delta = to.map((v, i) => v - from[i]),
    length = Math.hypot(...delta)
  const n = Math.ceil(length / 1.26)
  const u = delta[1] ? [w * 0.5, 0, 0] : [0, w * 0.5, 0]
  const v = [(-delta[2] * w * 0.5) / length, 0, ((delta[0] || delta[1]) * w * 0.5) / length]
  const corner = (k, i) =>
    from.map((f, j) => f + (delta[j] * k) / n + u[j] * (i & 2 ? 1 : -1) + v[j] * (i === 0 || i === 3 ? 1 : -1))
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4
    frame.rod(corner(0, i), corner(n, i), 0.069, 0x31233f)
    for (let j = 0; j < n; j++) {
      frame.rod(corner(j, i), corner(j, next), 0.033, steel, 3)
      frame.rod(corner(j, i), corner(j + 1, next), 0.043, 0x492d52, 3)
    }
  }
}

function halo(frame, lights) {
  const point = (a, h, r) => [Math.sin(a) * r, 17.55 + h + 1.83 * Math.cos(a), -55.8 + Math.cos(a) * 4.2]
  const n = 64
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n,
      b = ((i + 1) * TAU) / n
    for (const r of [5.1, 6.22]) {
      frame.rod(point(a, 0, r), point(b, 0, r), 0.132, steel)
      frame.rod(point(a, 0.48, r), point(b, 0.48, r), 0.068, 0x0d0a1e)
      frame.rod(point(a, -0.08, r), point(b, -0.08, r), 0.096, 0xff77ed)
    }
    frame.rod(point(a, 0, 5.1), point(b, 0, 6.22), 0.073, steel)
    if (i % 2 === 0) {
      const p = point(a, -0.29, 5.7)
      frame.box(...p, 0.42, 0.52, 0.4, 0x110925)
      lights.glow(p[0], p[1] - 0.24, p[2] + 0.26, 3.25, i % 8 === 0 ? 0xffe1ff : pink, 1.46)
    }
    if (i % 8 === 0)
      frame.rod(point(a, 0.41, 6.18), [6.18 * Math.sin(a), 21.4, -55.8 + Math.cos(a) * 4.2], 0.032, steel)
  }
}

function rig(frame, lights) {
  for (const s of [-1, 1]) {
    for (const [x, z, h] of [
      [12.18, -54, 25.12],
      [37.7, -54, 20.8],
      [12, -62, 23],
      [37, -61, 20.8],
    ]) {
      truss(frame, [x * s, 0, z], [x * s, h, z], 1.14)
      truss(frame, [x * s, h - 1, z], [x * s, h - 1, z - 4])
    }
    for (const x of [12.25, 37.64]) {
      for (let j = 0; j < 9; j++) {
        const y = 3.2 + j * 1.84
        frame.box(x * s, y, -53.22, 0.63, 0.67, 0.35, 0x24112c)
        lights.glow(x * s, y, -53, 2.9, j % 3 ? violet : pink, 1.37, true)
      }
    }
    const edge = [s * 38.4, 18.7, -53.4]
    truss(frame, [s * 11.6, 18.7, -57.02], edge, 0.92)
    truss(frame, [s * 11.6, 20.3, -59], [s * 38.4, 20.3, -55.38], 0.57)
    for (let i = 0; i < 20; i++) {
      const x = s * (12.6 + 1.3 * i),
        z = -56.12 + i * 0.183
      frame.box(x, 18.14, z, 0.5, 0.71, 0.5, 0x120d1e)
      frame.rod([x, 18.47, z + 0.36], [x + s * 1.24, 18.47, z + 0.53], 0.056, 0xff65db)
      lights.glow(x, 17.92, z + 0.38, i % 4 ? 2.85 : 4.72, i % 4 ? pink : violet, 1.03, true)
      if (i % 3 === 0) {
        lights.beam(
          [x, 18.12, z],
          [x + s * (8 + i), 42, -21 + i * 0.42],
          2 + i * 0.073,
          i % 2 ? pink : violet,
          0.56,
          8.4,
        )
      }
    }
    // Suspended curved line arrays.
    for (const x of [14.34, 36.27]) {
      for (let j = 0; j < 11; j++) {
        const z = -52.5 - Math.sin(j * 0.19) * 0.48
        const y = 18.76 - j * 0.57
        frame.box(s * x, y, z, 1.78, 0.553, 1.19, 0x100c17, -s * 0.22, (5 - j) * 0.046)
        frame.box(s * x, y - 0.238, z + 0.6, 1.71, 0.032, 0.049, 0x45223c, -s * 0.22)
      }
      for (const t of [-0.68, 0.68]) frame.rod([s * x + t, 19.23, -54], [s * x + t, 18.7, -52.5], 0.037, steel)
    }
    for (const x of [13.2, 35]) {
      truss(frame, [s * x, 19.24, -59], [s * x, 19.24, -51.88], 0.55)
      const p = [s * x, 19.31, -51.55]
      lights.glow(...p, x > 30 ? 18 : 19, x > 30 ? 0xff469e : 0xffb309, 1.94, true)
      for (let i = 0; i < 4; i++)
        lights.beam(
          p,
          [s * (x + i * 8 - 13), 38 + i * 6, -15 + i * 6],
          i === 2 ? 1.8 : 3.7,
          i % 2 ? 0xff58e5 : amber,
          0.89,
          10,
        )
    }
    for (const x of [13.2, 35]) {
      const source = [s * x, 19.31, -51.42]
      lights.beam(source, [s * (x + 35), 30, -7], 3.5, x > 30 ? pink : 0xffc712, 1.12, 10)
      lights.beam(source, [s * (x - 25), 46, -20], 3.4, x > 30 ? violet : 0xffcd2d, 1.04, 6)
      if (x < 30) lights.glow(...source, 35, 0xff9b04, 0.54, true)
    }
    for (let i = 0; i < 7; i++) {
      const x = s * (9 + i * 4.45),
        p = [x, 2.37, -51.1]
      lights.glow(...p, 7.4, i % 2 ? amber : pink, 1.58, true)
      lights.beam(
        p,
        [x - s * (i % 3 === 0 ? 29 : 16), 10 + i * 1.92, -22],
        2.26,
        i % 2 ? amber : 0xff4bb7,
        1.24,
        7,
      )
    }
  }
  for (const [y, z] of [
    [15.64, -60.52],
    [18.4, -60.4],
    [20.59, -53.95],
    [21.8, -60.6],
  ]) {
    truss(frame, [-12.6, y, z], [12.6, y, z], 0.68)
    for (let i = -9; i <= 9; i++) {
      const x = i * 1.3
      frame.box(x, y - 0.48, z, 0.45, 0.73, 0.46, 0x100a1e)
      lights.glow(x, y - 0.71, z + 0.36, 2.24, i % 3 ? pink : 0xffcdfb, 1.28)
      if (y > 20 && i % 3 === 0)
        lights.beam([x, y - 0.59, z + 0.35], [x * 1.56, 1, -46], 1.93, i % 2 ? pink : 0xb79aff, 0.36, 4)
    }
  }
  halo(frame, lights)
}

function instruments(frame, lights) {
  for (const s of [-1, 1]) {
    for (const x of [2.24, 4.7, 8.75, 11.5, 14.8, 17.5, 20.1, 22.7, 25.3, 27.9, 30.5, 33, 35.5]) {
      frame.box(x * s, 2.52, -52.1, 1.44, 0.72, 0.82, 0x191324, 0, -0.26)
      frame.box(x * s, 2.41, -51.66, 1.28, 0.47, 0.06, 0x0b0917)
      frame.box(x * s, 1.24, -51.3, 2.04, 1.73, 0.94, 0x100d19)
      frame.box(x * s, 1.48, -50.81, 1.83, 0.9, 0.035, 0x1c1521)
      frame.box(x * s, 0.79, -50.81, 1.8, 0.18, 0.036, 0x070614)
      lights.glow(x * s, 2.2, -50.7, 2.25, 0xff5ba3, 0.88)
    }
    frame.box(s * 7.46, 3.19, -56.6, 2.88, 0.21, 0.73, 0x1d1329)
    for (const n of [-1, 1])
      frame.rod([s * 7.46 + n * 0.76, 2.15, -56.6], [s * 7.46 - n * 0.76, 3.14, -56.6], 0.044, 0x17101e)
    for (let i = 0; i < 9; i++) {
      const x = s * (2 + i * 4.26)
      frame.box(x, 2.05, -51.57, 3.94, 0.085, 0.18, 0xff52be)
    }
  }
  for (const x of [-4.56, -3.9, -3.24]) {
    frame.rod([x, 2.95, -57.36], [x, 3.43, -57.36], 0.31, 0x6f2850, 12)
    frame.rod([x, 3.39, -57.36], [x, 3.48, -57.36], 0.336, 0xffc8ef, 12)
  }
  for (const x of [-5.01, -4.29, -2.88]) {
    frame.rod([x, 2.15, -57.5], [x, 3.87, -57.5], 0.021, 0xb7a3af)
    frame.rod([x, 3.8, -57.5], [x, 3.86, -57.5], 0.49, 0xfbc569, 12)
  }
  frame.box(-3.9, 2.65, -57.3, 1.11, 1, 0.9, 0x2f173a)
}

function barrier(frame) {
  for (const [x1, z1, x2, z2, count] of [
    [-39.24, -48.35, 39.24, -48.35, 44],
    [-39.24, -69.9, 39.24, -69.9, 44],
    ...[-1, 1].map((s) => [s * 39.24, -48.35, s * 39.24, -69.9, 12]),
  ]) {
    const point = (f, h) => [mix(x1, x2, f / count), h, mix(z1, z2, f / count)]
    for (let i = 0; i < count; i++) {
      const a = point(i, 1.22),
        b = point(i + 1, 1.22)
      frame.quad(a, b, point(i + 1, 0), point(i, 0), 0x341930, 0x341930, 0x141020, 0x141020)
      frame.rod(a, b, 0.059, 0xb55c94)
      frame.rod(a, point(i, 0), 0.049, 0x86426b)
      for (let j = 1; j <= 6; j++) frame.rod(point(i + j / 7, 1.17), point(i + j / 7, 0), 0.019, 0x743d68)
    }
  }
}

export function stage(scene, lights, time, texture) {
  const frame = new Batch()
  frame.box(0, 1.08, -60.1, 77.8, 2.16, 16.7, 0x150e20)
  displays(scene, frame, lights, time, texture)
  rig(frame, lights)
  instruments(frame, lights)
  barrier(frame)
  frame.finish(scene)
}
