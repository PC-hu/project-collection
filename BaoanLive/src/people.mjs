import * as T from 'three'
import { TAU } from './navigation.mjs'
import { mesh, attribute, random, rgb, haze } from './geometry.mjs'

// Local coordinates face +Z. Rings follow the body profile or a bent limb.
function figure(style, detailed, performer = false) {
  const positions = [],
    indices = [],
    parts = [],
    screenUV = []
  const n = detailed ? 10 : 4
  const skin = 1,
    hair = 2,
    pants = 3,
    coat = 4,
    light = 5,
    black = 6,
    display = 7,
    white = 8
  function phone(x, y, z) {
    const start = parts.length
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]) {
      positions.push(x + (u - 0.5) * 0.128, y + v * 0.223, z)
      parts.push(display)
      screenUV.push(u, v)
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 3, start)
  }
  function loft(rings, part, num = n) {
    const start = positions.length / 3
    rings.forEach(([x, y, z, rx, rz, slant = 0], j) => {
      for (let i = 0; i < num; i++) {
        const a = (TAU * i) / num
        positions.push(x + Math.sin(a) * rx, y + Math.cos(a) * slant, z + Math.cos(a) * rz)
        parts.push(part)
        screenUV.push(0, 0)
        const a0 = start + j * num + i,
          b = start + j * num + ((i + 1) % num)
        if (j) indices.push(a0 - num, b - num, a0, b - num, b, a0)
      }
    })
    const last = start + num * (rings.length - 1)
    for (let j = 1; j < num - 1; j++) indices.push(start, start + j + 1, start + j, last, last + j, last + j + 1)
  }
  function tube(a, b, r, s, part, k = 6) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u = new T.Vector3(...(Math.abs(v.x) > 0.85 ? [0, 1, 0] : [1, 0, 0])).cross(v).normalize()
    const w = new T.Vector3().crossVectors(v, u)
    const start = positions.length / 3
    for (let j = 0; j < k; j++) {
      const ang = (TAU * j) / k
      const off = u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(w, Math.sin(ang))
      positions.push(
        ...a.map((x, i) => x + off.getComponent(i) * r),
        ...b.map((x, i) => x + off.getComponent(i) * s),
      )
      parts.push(part, part)
      screenUV.push(0, 0, 0, 0)
      const l = start + 2 * j,
        m = start + 2 * ((j + 1) % k)
      indices.push(l, m, l + 1, l + 1, m, m + 1)
    }
    if (detailed)
      for (let i = 1; i < k - 1; i++)
        indices.push(start, start + 2 * i + 2, start + 2 * i, start + 1, start + 2 * i + 1, start + 2 * i + 3)
  }
  const long = [0, 3, 8, 9, 12].includes(style) && !performer
  const cap = style % 6 === 2 && !performer
  const size = long ? 0.94 : 1.04
  for (const s of [-1, 1]) {
    const x = s * size * 0.097,
      d = performer ? s * 0.153 : s * 0.039
    const leg = performer && style === 0 ? white : pants
    if (detailed) {
      loft(
        [
          [x + d, 0.066, 0, 0.059, 0.06],
          [x + d, 0.19, 0, 0.072, 0.085],
          [x + d * 0.4, 0.48, 0.03, 0.083, 0.099],
          [x, 0.82, 0, 0.11, 0.127],
          [x, 0.95, 0, 0.096, 0.091],
        ],
        leg,
        7,
      )
      loft(
        [
          [x + d, 0.005, 0.05, 0.076, 0.149],
          [x + d, 0.082, 0.05, 0.073, 0.14],
          [x + d, 0.136, -0.01, 0.069, 0.076],
        ],
        white,
        7,
      )
    } else tube([x + d, 0.04, 0], [x, 0.93, 0], 0.068, 0.109, leg, 4)
  }
  const torso = [
    [0, 0.762, 0, 0.198 * size, 0.14],
    [0, 0.84, 0, 0.214 * size, 0.158],
    [0, 1.051, 0, 0.189 * size, 0.141],
    [0, 1.29, 0.01, 0.236 * size, 0.144],
    [0, 1.37, 0, 0.208 * size, 0.118],
    [0, 1.435, 0.013, 0.087, 0.092],
  ]
  loft(detailed ? torso : [torso[0], torso[3], torso[5]], coat)
  if (detailed) {
    loft(
      [
        [0, 1.35, 0.025, 0.077, 0.073],
        [0, 1.54, 0.025, 0.071, 0.079],
      ],
      skin,
    )
    if (!performer) {
      loft(
        [
          [0, 1.16, -0.12, 0.084, 0.023],
          [0, 1.34, -0.094, 0.198, 0.115],
          [0, 1.426, -0.047, 0.162, 0.118],
          [0, 1.455, -0.018, 0.107, 0.119],
        ],
        coat,
      )
    } else {
      tube([0, 0.9, 0.128], [0, 1.42, 0.116], 0.079, 0.056, white)
    }
  }
  loft(
    [
      [0, 1.464, 0.068, 0.063, 0.079],
      [0, 1.548, 0.04, 0.107, 0.131],
      [0, 1.665, 0.018, 0.112, 0.118],
    ],
    skin,
    n,
  )
  const locks = [
    [0, long ? 1.12 : 1.477, long ? -0.149 : -0.051, long ? 0.129 : 0.087, 0.072, 0.016],
    [0, 1.489, -0.061, 0.123, 0.091, 0.066],
    [0, 1.603, -0.012, 0.135, 0.147, 0.064],
    [0, 1.69, 0.014, 0.131, 0.147, 0.014],
    [0, 1.749, 0.01, 0.096, 0.107],
    [0, 1.775, 0.005, 0.047, 0.049],
  ]
  if (detailed && !cap) {
    for (let j = 0; j < 9; j++) {
      const a = (j - 4) * 0.277
      const x = 0.11 * Math.sin(a),
        z = -0.127 * Math.cos(a)
      const len = long ? 0.28 + 0.08 * Math.sin(j * 13) : 0.062 + 0.022 * Math.cos(j * 5)
      tube(
        [x * 0.91, 1.682, z + 0.016],
        [x * 1.11, 1.538 - len, z - (long ? 0.073 : 0.001)],
        0.035,
        0.014,
        hair,
        5,
      )
    }
  }
  loft(detailed ? locks : [locks[0], locks[2], locks[4]], hair)
  if (detailed) {
    for (const s of [-1, 1]) {
      tube([s * 0.106, 1.511, 0.012], [s * 0.113, 1.585, 0.02], 0.019, 0.021, skin)
      tube([s * 0.027, 1.58, 0.165], [s * 0.065, 1.58, 0.148], 0.004, 0.007, black, 4)
      tube([s * 0.026, 1.597, 0.154], [s * 0.069, 1.603, 0.139], 0.006, 0.006, hair, 4)
      for (let j = 0; j < 4; j++)
        tube(
          [s * 0.036 * j, 1.69, 0.103 - 0.014 * j],
          [s * (j * 0.027 + 0.026), 1.627 - 0.018 * j, 0.155 - 0.017 * j],
          0.042,
          0.004,
          hair,
          5,
        )
      if (long) tube([s * 0.104, 1.59, 0.048], [s * 0.138, 1.163, 0.14], 0.044, 0.016, hair, 6)
    }
    tube([0, 1.57, 0.151], [0, 1.544, 0.178], 0.007, 0.014, skin)
    tube([-0.024, 1.507, 0.145], [0.024, 1.507, 0.145], 0.004, 0.006, black)
    if (cap) {
      loft(
        [
          [0, 1.613, 0, 0.139, 0.16],
          [0, 1.715, 0, 0.122, 0.135],
          [0, 1.79, 0, 0.075, 0.079],
        ],
        coat,
      )
      loft(
        [
          [0, 1.621, 0.143, 0.117, 0.124],
          [0, 1.633, 0.143, 0.123, 0.122],
        ],
        coat,
      )
    } else if (style === 6 || style === 3) {
      loft(
        [
          [0, 1.673, -0.064, 0.042, 0.064],
          [0, 1.787, -0.083, 0.085, 0.099],
          [0, 1.852, -0.071, 0.048, 0.05],
        ],
        hair,
      )
    }
  }
  for (const s of [-1, 1]) {
    const raised = !performer && (s > 0 ? style < 7 : style === 3 || style === 8)
    let hand = [s * 0.251, 0.81, 0.079],
      elbow = [s * 0.266, 1.065, 0.024]
    const shoulder = [s * 0.198 * size, 1.306, 0.006]
    if (raised) {
      const x = s * (0.255 + 0.13 * Math.cos(style * 2))
      elbow = [s * 0.328, 1.552, 0.154]
      hand = [x, 1.862 + 0.065 * Math.sin(style), 0.191]
    } else if (performer) {
      if (style === 0) {
        elbow = [s * 0.396, s > 0 ? 1.19 : 1.39, 0.24]
        hand = s > 0 ? [0.127, 1.493, 0.258] : [-0.69, 1.56, 0.18]
      } else {
        elbow = [s * 0.296, 1.16, 0.082]
        hand = [s * 0.141, 1.067, 0.39]
      }
    }
    const joints = detailed ? 7 : 3
    if (!detailed && !raised) {
      tube(shoulder, hand, 0.095, 0.065, coat, 3)
      continue
    }
    tube(shoulder, elbow, 0.09, 0.071, coat, joints)
    tube(elbow, hand, 0.075, 0.052, coat, joints)
    const [x, y, z] = hand
    const palm = [x, y + (raised ? 0.098 : performer ? 0.039 : -0.085), z + 0.029]
    if (detailed) tube(hand, palm, 0.046, 0.045, skin, joints)
    if (performer && !style && s > 0) tube([0.227, 1.46, 0.325], [0, 1.539, 0.188], 0.025, 0.041, black)
    if (!raised) continue
    if (style === 0 || style === 5) {
      // Lit phone held in portrait orientation.
      const edge = (h, w, d) => [x + s * 0.04, h, z + 0.046, w, d]
      if (!detailed) {
        tube(hand, [x, y + 0.252, z], 0.066, 0.066, black, 4)
        continue
      }
      loft([edge(y, 0.104, 0.021), edge(y + 0.255, 0.104, 0.021)], black, 8)
      if (detailed) {
        phone(x + s * 0.04, y + 0.017, z + 0.021)
      }
    } else if (style !== 3 && style !== 4) {
      const tip = [x + s * 0.105, y + 0.486, z + 0.031]
      if (detailed) tube(hand, [x, y + 0.136, z + 0.018], 0.026, 0.024, white, 5)
      tube([x, y + 0.106, z + 0.018], tip, 0.024, 0.02, light, detailed ? 5 : 3)
    } else if (detailed) {
      for (let f = 0; f < 4; f++)
        tube(
          [x + (f - 1.5) * 0.017, y + 0.072, z + 0.03],
          [x + (f - 1.5) * 0.033, y + 0.177 - (f === 3 ? 0.027 : 0), z + 0.018],
          0.011,
          0.008,
          skin,
          4,
        )
    }
  }
  const geo = new T.InstancedBufferGeometry()
  attribute(geo, 'position', positions)
  attribute(geo, 'part', parts, 1)
  attribute(geo, 'phoneUv', screenUV, 2)
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function peopleMaterial(time, texture) {
  return new T.ShaderMaterial({
    uniforms: { time, led: { value: texture } },
    vertexShader: `
      uniform float time;
      attribute vec4 placement, look;
      attribute vec3 jacket, lamp;
      attribute float part;
      attribute vec2 phoneUv;
      varying vec3 phone;
      varying vec3 color;
      ${haze}
      void main(){
        vec3 local=position;
        phone=vec3(phoneUv,part==7.?1.+floor(look.w*3.):0.);
        float t=time*3.14159+look.y;
        bool onStage=look.z>0.;
        float raise=smoothstep(1.38,2.3,local.y);
        float sway=sin(t)*.047;
        if(!onStage) {
          local.x*=.95+.29*look.w;
          local.z*=1.075;
          local.y*=1.+.034*cos(look.y*6.);
        }
        local.x+=sway*local.y+raise*raise*.087*cos(t*.48);
        local.y+=smoothstep(.06,1.62,local.y)*(.037+.03*look.w)*(.5+.5*sin(t*2.));
        local.z+=.018*sin(t+1.1)*local.y;
        float a=look.x+.18*raise*sin(look.y+t*.21), s=sin(a), c=cos(a);
        mat2 rot=mat2(c,-s,s,c);
        vec3 n=normal;
        n.xz=rot*n.xz;
        local.xz=rot*local.xz;
        vec3 p=placement.xyz;
        vec2 delta=p.xz-cameraPosition.xz;
        float d=length(delta);
        if(!onStage && d<.92){
          p.xz+=normalize(delta+vec2(.0001))*(.92-d);
          local.y*=smoothstep(.0,.52,d);
        }
        p+=local*placement.w;
        vec3 viewDir=normalize(cameraPosition-p);
        float facing=dot(n,viewDir);
        float rim=pow(1.-clamp(abs(facing),.0,1.),3.);
        vec3 key=normalize(vec3(-p.x*.3,11.,-56.-p.z));
        float k=max(0.,dot(n,key));
        vec3 base=vec3(.77,.49,.4);
        if(part==2.)base=mix(vec3(.047,.032,.059),vec3(.26,.118,.085),pow(look.w,3.));
        if(part==3.)base=vec3(.072,.066,.13);
        if(part==4.)base=jacket;
        if(part==6.)base=vec3(.053,.036,.078);
        if(part==8.)base=vec3(.94,.89,1.);
        vec3 back=mix(vec3(1.,.082,.403),vec3(.63,.25,1.),.5+.5*sin(p.x*.55+time*.8));
        float strength=.54+.32*cos(t*.5+p.z*.22);
        color=base*vec3(.33,.25,.43)*(.72+.28*n.y)+vec3(.011,.006,.023);
        color+=base*back*k*.65;
        color+=back*(rim*.81+(.13+.5*max(.0,n.y))*k*k)*strength;
        color+=vec3(.18,.068,.18)*pow(max(.0,n.y),4.);
        color*=smoothstep(-.33,.58,local.y);
        if(onStage) {
          color=base*(.79+.4*n.y)+back*(rim*.68+.29*k)+vec3(.065,.021,.104);
          if(part==4.)color+=.33*vec3(.19,.37,1.)*pow(abs(n.y),3.);
        }
        color=haze(color,p);
        if(part==5.)color=lamp*1.24+vec3(.15);
        if(part==7.)color=vec3(1.,.86,.94);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);

      }`,
    fragmentShader: `
      varying vec3 color,phone;
      uniform sampler2D led;
      void main(){
        vec3 c=color;
        if(phone.z>.5){
          vec2 uv=phone.xy;
          c=texture2D(led,vec2(.27+.46*uv.x,(phone.z-1.+uv.y)*.33333)).rgb;
          if(uv.y<.195||uv.y>.897)c=vec3(.04,.016,.075);
          float d=distance((uv-vec2(.5,.1))*vec2(.6,1.),vec2(0.));
          if(d<.062)c=vec3(1.);
          if(d<.044)c=vec3(1.,.015,.18);
          c+=.087;
        }
        gl_FragColor=vec4(c,1.);
      }`,
  })
}

function group(scene, material, geometry, count) {
  const obj = mesh(scene, geometry, material)
  obj.frustumCulled = false
  const data = new T.InstancedInterleavedBuffer(new Float32Array(count * 14), 14)
  data.setUsage(T.DynamicDrawUsage)
  for (const [name, n, start] of [
    ['placement', 4, 0],
    ['look', 4, 4],
    ['jacket', 3, 8],
    ['lamp', 3, 11],
  ]) {
    geometry.setAttribute(name, new T.InterleavedBufferAttribute(data, n, start))
  }
  return { obj, data, geometry }
}

function contactShadows(scene, people) {
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1.18, 2.3))
  const coords = new Float32Array(people.flatMap((p) => [p[0], p[2]]))
  g.setAttribute('spot', new T.InstancedBufferAttribute(coords, 2))
  g.instanceCount = people.length
  const obj = mesh(
    scene,
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec2 spot;
      varying vec2 v;
      void main(){
        vec2 delta=spot-cameraPosition.xz;
        vec2 p=spot+normalize(delta+.0001)*max(0.,.92-length(delta));
        v=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x+position.x,.012,p.y-position.y+.41,1.);
      }`,
      fragmentShader: `
      varying vec2 v;
      void main(){
        float f=1.-smoothstep(.0,.5,length(v-.5));
        f+=1.1*(1.-smoothstep(.0,.35,length((v-vec2(.5,.676))*vec2(1.,2.))));
        gl_FragColor=vec4(.014,.006,.036,min(.91,.62*f));
      }`,
    }),
  )
  obj.frustumCulled = false
  obj.renderOrder = -2
}

export function audience(scene, lights, time, texture) {
  const rng = random(342)
  const material = peopleMaterial(time, texture)
  for (const [i, x, z] of [
    [0, 0, -52.62],
    [1, -7.46, -57.05],
    [2, 7.46, -57.05],
    [3, -3.9, -58.02],
    [4, 4.34, -55.55],
  ]) {
    const { data, geometry } = group(scene, material, figure(i, true, true), 1)
    data.array.set([
      x,
      2.16,
      z,
      i === 0 ? 1.15 : 0.99,
      0,
      i * 0.65,
      1,
      0.56,
      ...rgb(i === 0 ? 0x19134f : 0x301528),
      1,
      1,
      1,
    ])
    geometry.instanceCount = 1
  }

  const jackets = [
    0x352738, 0xb99a98, 0x52416a, 0x201e35, 0x282037, 0x392833, 0x746181, 0x221c2e, 0x111827, 0xda9caf, 0x4e5367,
    0x352142,
  ]
  const colors = [0xff2886, 0xff54cd, 0x7766ff, 0x29e9a8, 0xff7a41, 0xc664ff, 0xff4cbe, 0x31afff]
  const fans = Array.from({ length: 16 }, () => [])
  function fan(x, z, style) {
    const coat = jackets[Math.floor(rng() * jackets.length)]
    const lamp = colors[Math.floor(rng() * colors.length)]
    const scale = 0.86 + rng() * 0.19
    const yaw = Math.atan2(-x, -58 - z) + (rng() - 0.5) * 0.73
    fans[style].push([x, 0, z, scale, yaw, rng() * TAU, 0, rng(), ...rgb(coat), ...rgb(lamp)])
    if ([1, 2, 6, 8].includes(style)) {
      const sign = style === 8 ? -1 : 1
      const side = (0.31 + 0.13 * Math.cos(style * 2)) * sign
      lights.glow(
        x + side * Math.cos(yaw) + 0.205 * Math.sin(yaw),
        2.21 * scale,
        z - side * Math.sin(yaw) + 0.205 * Math.cos(yaw),
        1.07,
        lamp,
        0.58,
      )
    }
  }
  for (let j = 0; j < 95; j++)
    for (let i = -41; i <= 41; i++) {
      const x = (i + rng() * 0.54 - 0.27) * 0.924,
        z = -46.6 + j * 1.14 + (rng() - 0.5) * 0.65
      if (Math.abs(x) > 34 || z > 56 || Math.abs(Math.abs(x) - 16) < 1.16 || Math.abs(z - 13) < 1.3) continue
      if (z > -2 && rng() < (z > 41 ? 0.46 : 0.19)) continue
      if ((Math.abs(x) < 1.28 && Math.abs(z + 6) < 2.16) || Math.hypot(x + 6, z + 35) < 1.5) continue
      fan(x, z, Math.floor(rng() * 16))
    }

  contactShadows(scene, fans.flat())

  // Cull by fan, keeping detailed silhouettes only within walking distance.
  const groups = fans.map((people, i) => ({
    people,
    levels: [false, true].map((full) => group(scene, material, figure(i, full), people.length)),
  }))
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    sphere = new T.Sphere(new T.Vector3(), 1.54)
  return (camera) => {
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const { people, levels } of groups) {
      for (const { geometry } of levels) geometry.instanceCount = 0
      for (const person of people) {
        sphere.center.set(person[0], 1, person[2])
        if (!frustum.intersectsSphere(sphere)) continue
        const near = camera.position.distanceToSquared(sphere.center) < 10 * 10
        const { geometry, data } = levels[near ? 1 : 0]
        data.array.set(person, geometry.instanceCount++ * 14)
      }
      for (const { geometry, data, obj } of levels) {
        obj.visible = geometry.instanceCount > 0
        if (obj.visible) {
          data.clearUpdateRanges()
          data.addUpdateRange(0, geometry.instanceCount * 14)
          data.needsUpdate = true
        }
      }
    }
  }
}
