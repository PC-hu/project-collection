import * as T from 'three'
import { grid, ball, rod, gem, ring, texture, sin, cos, PI, abs, exp, clamp } from './geo.js'

// Cross sections run from chin to crown. The forward distance and the
// back of the jaw are independent, so the chin reads in profile as well.
const adult = [
  [-256, 0, 134, -134],
  [-249, 28, 151, -104],
  [-225, 72, 166, -29],
  [-193, 115, 173, 44],
  [-155, 147, 180, 101],
  [-110, 173, 184, 150],
  [-65, 188, 186, 180],
  [-16, 196, 190, 199],
  [46, 198, 192, 201],
  [115, 184, 182, 191],
  [176, 147, 144, 152],
  [226, 88, 79, 105],
  [256, 0, 0, 0],
]
const child = [
  [-237, 0, 114, -114],
  [-230, 48, 139, -78],
  [-211, 90, 155, -16],
  [-183, 131, 170, 55],
  [-147, 164, 181, 118],
  [-100, 187, 188, 171],
  [-56, 197, 193, 194],
  [10, 201, 199, 204],
  [68, 199, 199, 202],
  [137, 178, 184, 188],
  [192, 142, 143, 153],
  [233, 83, 79, 102],
  [256, 0, 0, 0],
]
function section(rows, y, k) {
  let i = 0
  while (i < rows.length - 2 && rows[i + 1][0] < y) i++
  const a = rows[i],
    b = rows[i + 1],
    left = rows[Math.max(0, i - 1)],
    right = rows[Math.min(rows.length - 1, i + 2)]
  const delta = b[0] - a[0],
    t = clamp((y - a[0]) / delta, 0, 1)
  const da = (b[k] - left[k]) / (b[0] - left[0]),
    db = (right[k] - a[k]) / (right[0] - a[0])
  return (
    a[k] + (b[k] - a[k]) * t * t * (3 - 2 * t) + delta * t * (1 - t) * ((1 - t) * da - t * db)
  )
}
const gaussian = (a, b) => exp(-a * a - b * b)
function skull(kid, u, v) {
  const rows = kid ? child : adult
  const y = Math.max(rows[0][0], 512 * v - 256),
    a = (0.5 - u) * 2 * PI
  const width = section(rows, y, 1),
    front = section(rows, y, 2),
    back = section(rows, y, 3)
  const x = sin(a) * width,
    c = cos(a),
    r = (front + back) * 0.5
  let z = (back - front) * 0.5 - r * c
  if (c > 0) {
    // Soften the forehead and orbital plane, sculpt the bridge and nose tip.
    z -= r * 0.32 * c * (1 - c * c)
    z += 7 * gaussian((abs(x) - 78) / 51, (y + 39) / 29)
    z -= (kid ? 8 : 14) * gaussian(x / 18, (y + 54) / 64)
    z -= (kid ? 13 : 22) * gaussian(x / 19, (y + (kid ? 90 : 99)) / 14)
    z -= 4 * gaussian(x / 46, (y + 146) / 11)
    z -= (kid ? 8 : 4) * gaussian((abs(x) - 94) / 43, (y + 97) / 33)
  }
  return [x / 1000, y / 1000, z / 1000]
}
function brush(g) {
  function path(d, fill, stroke, w = 1) {
    const p = new Path2D(d)
    if (fill) {
      g.fillStyle = fill
      g.fill(p)
    }
    if (stroke) {
      g.lineWidth = w
      g.lineCap = 'round'
      g.strokeStyle = stroke
      g.stroke(p)
    }
  }
  function oval(x, y, rx, ry, color, angle = 0) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, angle, 0, 2 * PI)
    g.fillStyle = color
    g.fill()
  }
  function wash(x, y, w, h, c) {
    g.save()
    g.translate(x, y)
    g.scale(w, h)
    const a = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    a.addColorStop(0, c)
    a.addColorStop(1, c.slice(0, 7) + '00')
    oval(0, 0, 1, 1, a)
    g.restore()
  }
  function ramp(y, b, colors) {
    const r = g.createLinearGradient(0, y, 0, b)
    colors.forEach((c, i) => r.addColorStop(i / (colors.length - 1), c))
    return r
  }
  return { path, oval, wash, ramp }
}
function complexion(kid) {
  return texture(2048, 1024, (g) => {
    // 2048 px around the skull. (0,0) is at the center of the face.
    g.translate(1024, 512)
    const { path, oval, wash, ramp } = brush(g)
    g.fillStyle = ramp(-248, 490, ['#de937e', '#ffdbc2', '#fff0da', '#ffe8d2', '#f9cebb'])
    g.fillRect(-1024, -512, 2048, 1024)
    wash(0, 40, 350, 401, '#fff9e6aa')
    for (const side of [-1, 1]) {
      g.save()
      g.scale(side, 1)
      wash(396, 124, 189, 402, '#c7716a67')
      wash(144, 43, 149, 65, '#bd61534c')
      wash(209, 167, 116, 66, kid ? '#fb705761' : '#ef73533c')
      wash(176, 196, 96, 37, '#ffb0a245')
      wash(119, 122, 79, 18, '#cf585b28')
      const brow = kid
        ? 'M48 11 Q108 -42 205 -24 Q239 -15 249 -4 Q207 -23 164 -19 Q97 -15 55 21Z'
        : 'M38 7 C98 8 163 -48 218 -34 L257 -18 C192 -36 166 -17 116 3 Q57 27 38 7Z'
      path(brow, ramp(-42, 22, kid ? ['#885127', '#c8873e'] : ['#615467', '#867985']))
      path(
        kid ? 'M70 -2 Q152 -45 213 -21' : 'M60 6 Q170 -44 216 -30',
        null,
        kid ? '#e1aa65' : '#c8bbbd',
        2,
      )
      for (let j = 0; j < 5; j++) {
        path('M' + (162 + j * 14) + ' ' + (165 + (j % 2) * 8) + ' l-9 18', null, '#df756849', 2.1)
        if (kid) oval(116 + j * 23, 166 + 10 * sin(j * 4), 2.8, 2.2, '#b3633888')
      }
      g.restore()
    }
    const n = kid ? 181 : 201
    wash(1, n - 4, 42, 26, '#f38e6d7c')
    path('M-7 ' + n + ' q13 13 23 1 q-1 14 -10 15z', '#ce795f91')
    oval(-4, n - 11, 6, 3, '#fffaf0')
    if (kid) {
      wash(0, 291, 90, 68, '#ffab9972')
      path(
        'M-62 259 Q-12 276 61 255 C51 293 23 324 0 322 C-29 320 -55 289 -62 259Z',
        ramp(258, 316, ['#7f4039', '#da7065']),
        '#813f33',
        3,
      )
      path('M-40 293 Q-9 277 32 300 Q4 346 -40 293', '#ff9c8d')
      path('M-57 261 Q1 273 56 258 Q42 269 37 272 Q0 282 -50 268Z', '#fffaf0')
      oval(-5, 338, 17, 3, '#fff3da')
    } else {
      wash(0, 296, 93, 37, '#f7887a55')
      path('M-64 291 Q-42 294 -17 292 Q22 294 65 276 Q9 316 -41 297Z', '#cd757183')
      path('M-66 285 Q-43 296 -9 292 M4 292 Q29 292 66 275', null, '#88473e', 3.1)
      path('M48 283 L71 271 L65 280Z', '#88473e')
      oval(-9, 309, 15, 3, '#fff5ed')
      oval(232, 145, 3.7, 3.5, '#805653')
    }
  })
}
// The eyelid itself is re-drawn at six openings. The iris stays round
// and is clipped by the eyelids instead of being squashed on a blink.
function lids(kid) {
  return texture(768, 1536, (g) => {
    const { path, oval, wash, ramp } = brush(g)
    const line = kid ? '#573326' : '#372635'
    for (let frame = 0; frame < 6; frame++)
      for (const side of [-1, 1]) {
        g.save()
        g.translate(384, frame * 256 + 88)
        g.scale(side, 1)
        const open = 1 - frame / 5,
          hi = (kid ? -100 : -70) * open,
          lo = (kid ? 72 : 51) * open
        const top = 'M41 8 C78 ' + (14 + hi) + ' 183 ' + (11 + hi * 1.3) + ' 229 -18'
        const lower = ' C201 ' + (12 + lo) + ' 96 ' + (16 + lo) + ' 41 8Z'
        if (open > 0) {
          const outer = new Path2D(top + lower)
          g.save()
          g.clip(outer)
          g.fillStyle = ramp(-63, 44, ['#caaeb2', '#eef2ff', '#fffdfa', '#fffbf5'])
          g.fillRect(10, -85, 242, 184)
          const x = kid ? 129 : 126,
            wr = kid ? 63 : 49,
            hr = kid ? 74 : 59
          oval(x, -5, wr + 3, hr + 3, line)
          oval(
            x,
            -5,
            wr,
            hr,
            ramp(
              -hr,
              hr,
              kid
                ? ['#182f23', '#225437', '#4f994a', '#d9f96b']
                : ['#102540', '#0c4c66', '#0fb7b9', '#8bffef'],
            ),
          )
          g.save()
          g.translate(x, -3)
          for (let j = 0; j < 46; j++) {
            const a = (j * PI) / 23,
              r = 0.57 + 0.19 * sin(j * 43)
            g.beginPath()
            g.moveTo(wr * cos(a) * r, hr * sin(a) * r)
            g.lineTo(0.9 * wr * cos(a), 0.9 * hr * sin(a))
            g.strokeStyle = j % 2 ? '#ffffff49' : '#0b26383a'
            g.lineWidth = 1.8
            g.stroke()
          }
          g.restore()
          oval(x, -6, wr * 0.45, hr * 0.64, kid ? '#223926' : '#132e4b')
          oval(x, -10, wr * 0.34, hr * 0.52, '#152136')
          wash(x, hr * 0.69, wr * 0.81, hr * 0.42, kid ? '#ffff9bcc' : '#7ffafddd')
          g.fillStyle = ramp(-64, 11, ['#342939a9', '#35233c00'])
          g.fillRect(22, -78, 219, 95)
          oval(x - side * wr * 0.54, -hr * 0.39, wr * 0.25, hr * 0.17, '#fffefc', -0.38 * side)
          oval(x + side * wr * 0.49, hr * 0.36, wr * 0.108, hr * 0.073, '#f4ffff')
          oval(x - side * wr * 0.25, hr * 0.47, wr * 0.078, hr * 0.062, '#fff9c6')
          g.restore()
          path(
            'M229 -18 C201 ' + (12 + lo) + ' 96 ' + (16 + lo) + ' 41 8',
            null,
            '#9c5144ae',
            2.3,
          )
          path(
            'M61 ' + (hi * 0.57 - 8) + ' Q144 ' + (hi * 1.23 - 17) + ' 213 ' + (hi * 0.6 - 10),
            null,
            '#b66c5799',
            2.5,
          )
        }
        path(
          top +
            ' L249 -34 L238 -16 L254 -22 L224 -5 C185 ' +
            (26 + hi * 1.3) +
            ' 97 ' +
            (22 + hi) +
            ' 41 8',
          line,
        )
        path(top, null, line, 3.6)
        path('M222 -13 Q238 -17 248 -38 L226 -20Z', line)
        if (frame < 3) path('M222 -4 q-6 16 -19 23', null, line, 3)
        g.restore()
      }
  })
}
const cache = new Map()
export function sculptFace(parent, kid) {
  if (!cache.has(kid)) cache.set(kid, [complexion(kid), lids(kid)])
  const [skin, eyes] = cache.get(kid)
  const step = { value: 0 }
  const mat = new T.ShaderMaterial({
    uniforms: { skin: { value: skin }, eyes: { value: eyes }, lid: step },
    vertexShader: `varying vec2 coords;varying vec3 N;
   void main(){coords=uv;N=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coords;varying vec3 N;
   uniform sampler2D skin;uniform sampler2D eyes;uniform float lid;
   void main(){
    vec3 n=normalize(N);
    vec2 q=(coords-.5)*vec2(2048.,-1024.);
    vec3 base=texture2D(skin,coords).rgb;
    float L=dot(n,vec3(-.46,.44,.72));
    base*=mix(vec3(.83,.68,.71),vec3(1.02,1.,1.),smoothstep(-.35,.52,L));
    vec2 a=(q+vec2(384.,0.))/vec2(768.,256.);
    if(a.x>0.&&a.x<1.&&a.y>0.&&a.y<1.){
     vec4 eye=texture2D(eyes,vec2(a.x,1.-(a.y+lid)/6.));
     base=mix(base,eye.rgb,eye.a);
    }
    gl_FragColor=vec4(base,1.);
    #include <colorspace_fragment>
   }`,
  })
  const surface = grid(parent, mat, 144, 105, (u, v) => skull(kid, u, 0.5 - 0.5 * cos(PI * v)))
  const uv = surface.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 - 0.5 * cos(PI * uv.getY(i)))
  for (const j of [-1, 1]) {
    const ear = ball(parent, '#ffd7bb', j * 0.192, -0.063, -0.011, 0.037, 0.064, 0.035, 3)
    ear.rotation.z = -0.28 * j
    ball(parent, '#e7967f', j * 0.201, -0.058, -0.037, 0.017, 0.036, 0.008, 2).rotation.z =
      -0.28 * j
    ball(parent, '#ffdfbd', j * 0.197, -0.072, -0.043, 0.013, 0.017, 0.006, 2)
    if (!kid) {
      const x = j * 0.204
      gem(parent, '#f4c577', x, -0.102, -0.049, 0.015, 0.02, 0.009)
      ring(parent, '#e5af57', x, -0.131, -0.048, 0.019, 0.0037, 20)
      if (j === 1) {
        rod(parent, '#f8d98d', [x, -0.149, -0.05], [x, -0.203, -0.054], 0.003)
        gem(parent, '#157f93', x, -0.215, -0.055, 0.014, 0.037, 0.012)
        gem(parent, '#83fff4', x, -0.21, -0.062, 0.008, 0.018, 0.008)
      }
    }
  }
  return (t) => {
    let a = (t + (kid ? 1.16 : 0)) % (kid ? 3.43 : 4.75)
    if (kid && a > 0.25 && a < 0.49) a -= 0.25
    step.value = Math.max(0, Math.round(5 - abs(a - 0.102) * 49))
  }
}
