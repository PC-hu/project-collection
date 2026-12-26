import * as T from 'three'
import { TAU, tiers, mix } from './navigation.mjs'
import { Batch, random, mesh, plane, polar, rgb, noise, haze, attribute } from './geometry.mjs'

function environment(scene, time) {
  mesh(
    scene,
    new T.SphereGeometry(400, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
      fragmentShader: `
      varying vec3 ray;
      ${noise}
      void main(){
        vec3 r=normalize(ray);
        float h=max(.0,r.y);
        vec3 sky=mix(vec3(.021,.019,.085),vec3(.31,.17,.41),exp(-4.*h));
        vec2 uv=r.xz/(.18+h);
        float cloud=noise(uv*2.)*.56+noise(uv*6.)*.32+noise(uv*13.)*.12;
        sky+=vec3(.16,.07,.15)*smoothstep(.32,.87,cloud)*exp(-2.*h);
        sky+=.38*step(.9985,hash(floor(uv*160.)))*smoothstep(.06,.7,h);
        gl_FragColor=vec4(sky,1.);
      }`,
    }),
  ).frustumCulled = false

  plane(
    scene,
    1600,
    1600,
    [0, -0.015, 0],
    `
    uniform float time;
    ${noise}
    ${haze}
    void main() {
      vec2 p=world.xz;
      float d=length(p);
      float track=length(vec2(p.x,max(0.,abs(p.y)-38.)));
      float t=smoothstep(38.,38.08,track)*(1.-smoothstep(48.9,49.,track));
      float line=1.-smoothstep(.012,.02+fwidth(track)*.7,abs(fract((track-38.)/1.22+.5)-.5));
      vec2 grid=abs(fract(p/1.22+.5)-.5);
      float edge=smoothstep(.002,.008+fwidth(p.x)*.25,min(grid.x,grid.y));
      float floorNoise=noise(p*8.)*.042+.018*hash(floor(p*58.));
      vec3 ground=mix(vec3(.065,.059,.109)*(.67+.33*edge),vec3(.19,.065,.124)+line*.22,t);
      ground+=floorNoise;
      ground=mix(ground,vec3(.045,.052,.105)+floorNoise*.48,smoothstep(79.,121.,d));
      vec2 offset=vec2(p.x*.43,p.y*5.);
      float highlight=noise(offset)*.46+.27*noise(offset*5.)+.27*noise(offset*.25);
      float front=exp(-abs(p.y+51.)*.033)*smoothstep(-99.,-61.,p.y)*(1.-smoothstep(45.,92.,abs(p.x)));
      float wash=.56+.37*sin(p.x*.39+time*.63)+.08*sin(5.*p.x);
      ground+=front*highlight*(vec3(.67,.05,.33)*wash+vec3(.16,.047,.32));
      ground*=1.-.48*smoothstep(135.,229.,d);
      if(d>110.){
        float lane=abs(d-134.);
        float a=atan(p.x,p.y);
        float sector=cos(a*16.);
        float paths=smoothstep(.7,.88,sector);
        float road=1.-smoothstep(4.,5.,min(abs(p.x),abs(p.y)));
        float landscape=noise(p*.4)*.5+noise(p*.11)*.5;
        ground=mix(vec3(.025,.061,.08)*(.59+landscape),ground,1.-smoothstep(136.,144.,d));
        ground+=vec3(.29,.28,.41)*exp(-abs(d-118.)*.124);
        ground+=vec3(.15,.13,.17)*max(paths,road);
        ground+=vec3(.13,.19,.26)*(1.-smoothstep(.8,2.3,abs(d-158.)));
        ground+=vec3(.75,.51,.27)*road*exp(-abs(abs(min(abs(p.x),abs(p.y)))-5.)*1.9);
        ground+=vec3(.07,.06,.1)*(1.-smoothstep(6.,6.2,lane));
        ground+=vec3(.72,.56,.42)*exp(-abs(lane-6.)*1.9);
      }
      gl_FragColor=vec4(haze(ground,world),1.);
    }`,
    { time },
  ).rotation.x = -Math.PI / 2
}

const roofPoint = (a, t, arch = 0) => {
  const h = Math.sin(a) ** 2
  return polar(a, 61 + 54 * t, 31.6 + h * 5.4 + 1.5 * t - 1.58 * Math.sin(t * Math.PI) + arch)
}

function canopy(frame, lights, rng) {
  const n = 36,
    arc = TAU / n
  for (let i = 0; i < n; i++) {
    // Paired radial cables with six arches spanning each membrane bay.
    const start = arc * i
    const node = (f, t) => roofPoint(start + f * arc, t, Math.sin(f * Math.PI) * mix(1.15, 2, t))
    const color = (f, t) => {
      const glow = 0.56 + 0.38 * Math.sin(f * Math.PI) + 0.06 * Math.sin(t * Math.PI)
      const a = start + arc * f
      const magenta = Math.max(0, -Math.cos(a)) ** 5
      const hot = 0.5 + 0.5 * Math.cos(6 * a + t * 2)
      const base = [0.39 + 0.29 * magenta + 0.14 * hot, 0.36 + 0.07 * hot, 0.59 + 0.18 * hot + 0.06 * magenta]
      return base.map((v, k) => (v + (k === 0 ? 0.12 : 0.045) * Math.sin(t * Math.PI)) * glow)
    }
    for (let k = 0; k < 6; k++) {
      const s = k / 6,
        t = (k + 1) / 6
      for (let j = 0; j < 10; j++) {
        const f = j / 10,
          g = (j + 1) / 10
        frame.quad(
          node(f, s),
          node(f, t),
          node(g, t),
          node(g, s),
          color(f, s),
          color(f, t),
          color(g, t),
          color(g, s),
        )
        for (const v of k === 0 ? [0, t] : [t]) {
          const a = node(f, v),
            b = node(g, v)
          a[1] -= 0.05
          b[1] -= 0.05
          frame.rod(a, b, v === 0 ? 0.115 : 0.064, 0x33273f)
        }
      }
      const low = (a, v) => {
        const [x, y, z] = roofPoint(a, v)
        return [x, y - 5.1 * (1 - v) - 0.2, z]
      }
      frame.rod(node(0, s), node(0, t), 0.136, 0x241933)
      frame.rod(low(start, s), low(start, t), 0.063, 0x21152c)
      frame.rod(low(start, s), node(0, s), 0.037, 0x281f38)
      if (k === 0) {
        frame.rod(low(start, 0), low(start + arc, 0), 0.15, 0x231a31)
        frame.rod(node(0, 0), node(1, 0), 0.16, 0x31293b)
        frame.rod(low(start, 0), node(1, 0), 0.025, 0x2e233f)
        frame.rod(node(0, 0), low(start + arc, 0), 0.025, 0x2e233f)
      }
    }
    for (const j of [0, 0.5]) {
      const a = start + arc * j
      frame.rod(polar(a, 142, 0), polar(a, 142, 6), 0.083, 0x3c3553)
      lights.glow(...polar(a, 142, 6.1), 9, 0xffbd76, 1.17)
      lights.glow(...polar(a, 142, 0.94), 17, 0xffb867, 0.5)
    }
    const eaves = (a, y) => polar(a, 115.27, roofPoint(a, 1)[1] + y)
    frame.rod(eaves(start, 0), eaves(start + arc, 0), 0.26, 0x70adc0)
    frame.rod(eaves(start, -0.69), eaves(start + arc, -0.69), 0.22, 0x6cebc0)
    for (let j = 0; j < 4; j++) {
      const a = start + (arc * j) / 4,
        b = start + (arc * (j + 1)) / 4
      frame.quad(
        polar(a, 109.3, 0.05),
        polar(b, 109.3, 0.05),
        polar(b, 109.3, tiers(b).hi),
        polar(a, 109.3, tiers(a).hi),
        0x276556,
        0x276556,
        0x132236,
        0x132236,
      )
      for (const h of [4, 9]) frame.rod(polar(a, 110, h), polar(b, 110, h), 0.39, 0x426f79)
    }
    for (let j = 0; j < 12; j++) {
      const a = start + (j * arc) / 12
      const [x, y, z] = roofPoint(a, 1)
      const r = j % 2 ? 114 : 111
      const trunk = polar(a, r, 0)
      const end = polar(a + (rng() - 0.5) * 0.072, r, y)
      frame.rod(trunk, end, 0.19 + rng() * 0.15, j % 2 ? 0x52877c : 0x327264, 6)
      if (j % 3 === 0) {
        lights.glow(x, y - 0.8, z, 3.5, 0x9effdf, 0.78)
        lights.glow(...polar(a, 116, 1), 12, 0x39ffad, 0.95)
      }
    }
  }
}

function grandstand(scene, frame, lights, rng) {
  const sections = Array.from({ length: 18 }, () => ({ seats: [], seatTint: [] }))
  const variation = random(71)
  const steps = 180
  const sector = TAU / steps
  for (let i = 0; i < steps; i++) {
    const a = sector * i,
      b = a + sector
    const { seats, seatTint } = sections[Math.floor(i / 10)]
    const p = tiers(a),
      q = tiers(b)
    const band = (r, s, y, w, h, color, top = color) =>
      frame.quad(polar(a, r, y), polar(b, s, w), polar(b, s, w + h), polar(a, r, y + h), color, color, top, top)
    const ring = (r, s, y, w, color, thickness) => frame.rod(polar(a, r, y), polar(b, s, w), thickness, color)
    // Concourse, tinted hospitality boxes, handrails and the ribbon display.
    frame.quad(
      polar(a, p.middle, p.lo),
      polar(b, q.middle, q.lo),
      polar(b, q.concourse, q.lo),
      polar(a, p.concourse, p.lo),
      0x30283e,
    )
    band(p.concourse, q.concourse, p.lo, q.lo, 2.8, 0x0e0e25, 0x352645)
    band(p.concourse - 0.24, q.concourse - 0.24, p.lo + 2, q.lo + 2, 0.6, 0x3e2557)
    const ribbon = i % 6 === 0 ? 0xff9bc6 : i % 6 < 4 ? 0xe3368f : 0x8463ff
    band(p.concourse - 0.27, q.concourse - 0.27, p.lo + 2.2, q.lo + 2.2, 0.21, ribbon)
    ring(p.concourse - 0.29, q.concourse - 0.29, p.lo + 2.1, q.lo + 2.1, 0xff60c6, 0.045)
    ring(p.middle, q.middle, p.lo + 0.76, q.lo + 0.76, 0x746088, 0.04)
    ring(p.r, q.r, 0.92, 0.92, 0x625477, 0.053)
    ring(109, 109, p.hi + 0.35, q.hi + 0.35, 0x968ca3, 0.065)
    band(p.r, q.r, 0, 0, 0.82, 0x201630, 0x423453)
    if (i % 5 !== 0)
      band(
        p.concourse - 0.05,
        q.concourse - 0.05,
        p.lo + 0.5,
        q.lo + 0.5,
        1.2,
        rng() < 0.17 ? 0xc47990 : 0x27243f,
        rng() < 0.36 ? 0xf2b38e : 0x503653,
      )
    frame.rod(polar(a, p.concourse - 0.14, p.lo), polar(a, p.concourse - 0.14, p.lo + 2.9), 0.13, 0x241931)
    for (let tier = 0; tier < 2; tier++) {
      const rows = tier ? 25 : 21
      const point = (edge, f, extra = 0) => {
        const { r, middle, lo, concourse, hi } = edge ? q : p
        const radius = tier ? mix(concourse, 109, f) : mix(r, middle, f)
        const y = tier ? mix(lo + 2.8, hi, f) : mix(0.8, lo, f)
        return polar(edge ? b : a, radius, y + extra)
      }
      for (let j = 0; j < rows; j++) {
        const f = j / rows,
          g = (j + 1) / rows
        const c = point(0, f),
          d = point(1, f),
          e = point(1, g),
          l = point(0, g)
        const tunnel = i % 5 === 2 && j >= 6 && j <= 10
        const step = i % 5 === 0
        const value = tunnel ? 0.09 : step ? 1.3 : 0.52 + rng() * 0.54
        const color = rgb(i % 10 < 5 ? 0x493b63 : 0x503557, value)
        const lower = rgb(color, 0.47)
        frame.quad(c, d, e, l, lower, lower, color, color)
        if (!step && !tunnel) {
          // Recessed folding seats, oriented along the tangent of each row.
          const count = Math.max(2, Math.round(Math.hypot(c[0] - d[0], c[2] - d[2]) / 0.51))
          for (let u = 0; u < count; u++) {
            const placement = (u + 0.5) / count
            const width = 0.45 / count
            const center = c.map((v, k) => mix(v, d[k], placement))
            const dir = c.map((v, k) => (d[k] - v) * width)
            seats.push(...center, ...dir)
            seatTint.push(...rgb(color, 0.69 + variation() * 0.73))
          }
        }
        if (step && j % 3 === 0) lights.glow(...point(0, f, 0.22), 0.83, 0xcdb7ff, 0.86)
        if (tunnel && j === 10) frame.rod(c, d, 0.063, 0x43ffdc)
        if (!step && !tunnel) {
          for (let k = 0; k < 3; k++) {
            const v = rng()
            const pt = c.map((n, h) => mix(n, d[h], v))
            pt[1] += 0.49 + rng() * 0.46
            const tint = [0xff55bb, 0xffaecf, 0xb5d7ff, 0xffeca8, 0xaf84ff, 0xff91d6][Math.floor(rng() * 6)]
            lights.dot(...pt, 0.07 + rng() * 0.18, tint, rng() * 4)
          }
        }
      }
    }
  }
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `
      ${haze}
      attribute vec3 center,tangent,tint;
      varying vec3 color;
      void main(){
        vec3 p=center+tangent*position.x+vec3(0.,position.y+.21,0.);
        p.xz+=normalize(center.xz)*position.z;
        color=haze(tint*(.6+1.65*position.y),p);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `varying vec3 color; void main(){gl_FragColor=vec4(color,1.);}`,
  })
  // Each section can be culled independently, including its instanced seats.
  for (const { seats, seatTint } of sections) {
    const geo = new T.InstancedBufferGeometry()
    attribute(
      geo,
      'position',
      [-1, 0, -0.39, 1, 0, -0.39, -1, 0.04, 0, 1, 0.04, 0, -0.89, 0.49, 0.06, 0.89, 0.49, 0.06],
    )
    geo.setIndex([0, 1, 2, 2, 3, 1, 2, 3, 4, 4, 5, 3])
    const buffer = new T.InstancedInterleavedBuffer(new Float32Array(seats), 6)
    geo.setAttribute('center', new T.InterleavedBufferAttribute(buffer, 3, 0))
    geo.setAttribute('tangent', new T.InterleavedBufferAttribute(buffer, 3, 3))
    geo.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(seatTint), 3))
    geo.instanceCount = seats.length / 6
    const bounds = new T.Box3().setFromBufferAttribute(geo.getAttribute('center'))
    geo.boundingSphere = bounds.expandByScalar(1).getBoundingSphere(new T.Sphere())
    mesh(scene, geo, material)
  }
}

function skyline(scene, rng) {
  const skyline = new Batch()
  for (let i = 0; i < 144; i++) {
    const a = (i * TAU) / 144,
      r = 197 + rng() * 119
    const h = 15 + rng() ** 2 * 114,
      w = 11 + rng() * 18
    const [x, , z] = polar(a, r, 0)
    const tint = rgb(0x262848, 0.43 + rng() * 0.44)
    skyline.box(x, h / 2, z, w, h, 17, tint, a)
    if (rng() < 0.66) skyline.box(x, h - 0.43, z, w + 0.12, 0.62, 17.15, rng() < 0.4 ? 0x9f6ed5 : 0x5badd3, a)
    if (rng() < 0.5) skyline.box(x, h + 1.75, z, w * 0.57, 3.5, 9, tint, a)
  }
  skyline.finish(
    scene,
    `
    varying vec3 w,vColor;
    ${noise}
    void main(){
      vec2 unit=vec2((w.x+w.z)*.49,w.y*.31);
      vec2 cell=floor(unit);
      float f=hash(cell);
      vec2 panel=abs(fract(unit)-.5);
      float glass=(1.-smoothstep(.24,.32,panel.x))*(1.-smoothstep(.17,.28,panel.y));
      float lit=step(.69,f)*glass*step(.03,fwidth(w.y));
      vec3 tint=mix(vec3(.58,.66,1.),vec3(1.,.69,.38),hash(cell*7.));
      gl_FragColor=vec4(vColor+lit*tint*(.19+.34*hash(cell*3.)),1.);
    }`,
  )
}

export function stadium(scene, lights, time) {
  const rng = random(37)
  environment(scene, time)
  const frame = new Batch()
  canopy(frame, lights, rng)
  grandstand(scene, frame, lights, rng)
  skyline(scene, rng)
  frame.finish(scene)
}
