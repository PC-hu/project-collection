import * as THREE from 'three'

const TAU = 2 * Math.PI
const span = 1028, height = 576
const separation = 1.9

// Each class has three meshes. Tiny vessels keep the silhouette and large
// facets, with vents, deck machinery and individual lamps on the nearer ones.
function vessel(type, detail) {
  let seed = type === 'bastion' ? 42 : 108
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
  const positions = [], paint = []
  function tri(a, b, c, shade) {
    positions.push(...a, ...b, ...c)
    paint.push(shade, shade, shade)
  }
  function cap(row, shade) {
    for (let i = 1; i < row.length - 1; i++) tri(row[0], row[i], row[i+1], shade)
  }
  function loft(rows, shade) {
    cap(rows[0].slice().reverse(), shade)
    for (let j = 1; j < rows.length; j++) {
      const p = rows[j-1], q = rows[j]
      for (let i = 0; i < p.length; i++) {
        const k = (i + 1) % p.length
        tri(p[i], p[k], q[k], shade)
        tri(p[i], q[k], q[i], shade)
      }
    }
    cap(rows[rows.length-1], shade)
  }
  function block(x, y, z, l, h, w, shade, taper = 1) {
    const a = l/2, b = h/2, c = w/2
    loft([-1,1].map(s => [
      [x+s*a*taper, y+b, z-c*taper], [x+s*a*taper, y+b, z+c*taper],
      [x+s*a, y-b, z+c], [x+s*a, y-b, z-c]
    ]), shade)
  }
  function body(sections, shade, z0 = 0) {
    loft(sections.map(([x,y,w,h]) => [
      [-.71,1],[.71,1],[1,.5],[1,-.45],[.63,-1],[-.63,-1],[-1,-.45],[-1,.5]
    ].map(([a,b]) => [x, y+b*h, z0+a*w])), shade)
  }
  function drum(x, y, r, top, h, n, shade) {
    loft([r, top].map((radius,j) => Array.from({length:n}, (_,i) =>
      [x + radius * Math.cos(i*TAU/n), y + h*j, -radius*Math.sin(i*TAU/n)]
    )), shade)
  }

  // Negative paint values encode warm running lights.
  function tower(x, y, z, h, w) {
    block(x, y+h*.28, z, w, h*.56, .8*w, .8, .58)
    if (!detail) return
    block(x, y+h*.55, z, w*.72, h*.08, w*.69, 1.3)
    block(x, y+h*.75, z, w*.38, h*.46, w*.31, 1, .26)
    if (detail > 1) {
      block(x, y+h*.95, z, .003, h*.38, .003, .95)
      if (rand() < .23) block(x, y+h*.5, z+.3*w, .22*w, .004, .08*w, -.42)
    }
  }

  if (type === 'bastion') {
    body([[-.43,0,.21,.069],[-.26,0,.34,.104],[-.03,0,.368,.1],
      [.27,0,.238,.067],[.545,0,.031,.03]], .8)
    const sides = [9, 14, 32][detail]
    drum(-.105, .069, .309, .218, .067, sides, 1.1)
    drum(-.105, .129, .136, .092, .049, sides, .82)
    tower(-.105, .15, 0, .2, .058)
    if (detail) {
      drum(-.105, .084, .286, .288, .019, sides, .45)
      drum(-.105, .103, .302, .26, .022, sides, .92)
      drum(-.105, -.13, .18, .235, .058, sides, .73)
      for (let i = 0; i < (detail === 1 ? 6 : 22); i++) {
        const a = TAU*rand(), r = .14*rand()
        tower(-.105 + r*Math.cos(a), .136, r*Math.sin(a), .038 + rand()**2*.222, .019+.023*rand())
      }
      for (const side of [-1,1]) {
        const z = side*.335
        block(-.117, -.019, z, .34, .128, .078, .65)
        block(-.123, .042, z, .33, .047, .089, 1, .86)
        block(-.055, .012, z+side*.04, .019,.017,.004,-1)
      }
    }
    if (detail > 1) {
      drum(-.105, .138, .22, .147, .015, sides, .71)
      drum(-.105, .126, .227, .226, .012, sides, .49)
      drum(-.105, -.165, .097, .16, .035, sides, .46)
      for (let j = 0; j < 72; j++) {
        const a = TAU*(j+rand())/72
        const radius = j % 3 === 0 ? .285 : .209
        const x = -.105 + radius*Math.cos(a), z = radius*Math.sin(a)
        const y = radius === .285 ? .115 : .14
        block(x,y,z,.015+rand()*.05, .005+.022*rand(), .022, .46+rand()*.93)
        if (rand() < .16) block(x,y+.01,z,.006+rand()*.01,.008,.009,-rand())
      }
      for (const s of [-1,1]) {
        body([[.13,.067,.054,.018],[.265,.063,.047,.027],[.479,.035,.017,.013]], .95, s*.062)
        block(.235, .093, s*.06, .018, .01, .02, s>0 ? -.16 : -.87)
        block(.21, .092, s*.065, .014, .008, .015, 1.41)
        block(.298, .068, s*.01, .233, .033, .016, .5)
        block(.434, .048, s*.01, .115, .023, .014, 1.4)
        for (let j=0;j<19;j++) {
          const x = .157 + rand()*.179
          const z = s*(.062 + rand()*.063)
          block(x, .071, z, .003+rand()*.063, .009+.015*rand(), .009, .56+rand()*.76)
        }
        for (let i=0;i<25;i++) {
          const x = -.29 + i*.014
          block(x,-.032+rand()*.044,.376*s,.009,.025+rand()*.055,.019, rand()+.32)
          if (i % 4 === 0) block(x,.082,.333*s,.004, .137*rand(), .006, .87)
          if (rand() < .18) block(x,-.007,.385*s,.01,.008,.006,-.6)
        }
      }
    }
  } else {
    const carrier = type === 'carrier'
    body([[-.5,-.006,.09,.058],[-.412,0,.12,.083],[-.135,0,.123,.078],
      [.226,.004,.08,.061],[.485,.017,.032,.024]], .78)
    block(-.245,.076,0,.27,.043,.14,1.08,.67)
    block(.25,.04,0,.53,.026,.035,.93,.82)
    block(-.338,.072,0,.07,.11,.065,1.15,.55)
    block(.092,.066,0,.114,.058,.055,.85,.36)
    block(-.185,-.078,0,.109,.055,.098,.57)
    if (detail) {
      body([[-.46,.076,.054,.012],[-.257,.086,.078,.025],
        [.214,.074,.053,.019],[.435,.043,.028,.016]],1.1)
      block(-.074,-.065,0,.546,.05,.141,.7,.83)
      block(-.228,.107,0,.075,.025,.056,.85)
      tower(-.26,.11,.016,carrier ? .019 : .091,.02)
      for (const s of [-1,1]) {
        body([[-.434,-.007,.036,.048],[-.384,.001,.041,.067],[-.21,-.007,.034,.059],[.015,0,.015,.033]], .74, s*.113)
        block(-.152,.008,s*.121,.411,.022,.04,.39)
        block(-.153,.023,s*.131,.387,.008,.022,1.28)
        block(.083,-.011,s*.096,.354,.021,.028,.52)
        block(.122,.006,s*.105,.269,.009,.025,.95)
        block(-.315,-.056,s*.148,.063,.021,.017,.81)
        block(-.308,-.055,s*.157,.014,.006,.006,-.49)
        block(.403,.012,s*.039,.151,.01,.045,.56)
        block(-.364,.07,s*.071,.146,.02,.063,.94,.84)
        block(-.276,.076,s*.12,.103,.033,.034,1.31)
        block(-.146,.094,s*.087,.21,.013,.028,1.41)
        block(.272,.065,s*.053,.188,.019,.026,1.35)
        block(-.45,.061,s*.102,.084,.04,.079,.68)
        block(.385,.038,s*.051,.088,.048,.03,.8)
        block(.378,.051,s*.034,.093,.01,.053,1.43)
        block(.424,.029,s*.041,.207,.01,.016,1.23)
      }
    }
    if (detail > 1) {
      block(-.083,.111,0,.325,.012,.048,.52)
      block(-.121,.115,0,.271,.009,.035,1.35)
      block(.23,-.027,0,.14,.056,.082,.68)
      for (let i=0; i<30; i++) {
        const x = -.397 + rand()*.65
        const z = .116*(rand()-.5)
        const y = .108 - .04*(x+.176)
        block(x,y,z,.006+.075*rand(), .009+.009*rand(), .009+.026*rand(), .47+rand()*.93)
        if (rand() < .21) tower(x,y,z,.024*rand(),.014)
      }
      for (const s of [-1,1]) {
        block(-.375,.036,s*.149,.11,.009,.019,1.46)
        block(.139,.024,s*.109,.222,.008,.014,.77)
        block(.152,.042,s*.091,.203,.01,.032,1.18)
        block(.43,.047,s*.019,.164,.005,.01,1.29)
        block(-.297,-.072,s*.069,.084,.051,.052,.76)
        block(-.043,.072,s*.092,.538,.014,.015,1.32)
        block(-.21,.048,s*.156,.307,.009,.02,.56)
        block(.049,-.005,s*.12,.4,.006,.016,.32)
        block(-.154,-.028,s*.148,.371,.007,.009,1.26)
        for (let i=0;i<40;i++) {
          const x = -.407 + rand()*.553
          const z = s*(.049 + rand()*.062)
          const y = .083 - .04*x
          block(x,y,z,.006+.087*rand(),.01+.016*rand(),.006+.014*rand(),.53+rand()*.96)
          block(x,-y+.013,z,.006+.049*rand(),.015+.032*rand(),.029,.38+rand()*.76)
        }
        for (let i=0; i<48; i++) {
          const x = -.416 + i*.016
          const z = s * (x<-.175 ? .152 : x<.052 ? .135 : x<.26 ? .114 : .075)
          const y = rand()*.067-.038
          block(x,y,z,.011+.005*rand(), .009+rand()*.035,.012,.48+rand()*.65)
          if (rand() < .29) block(x,y,s*.008+z,.004+rand()*.01,.0029,.003,-.14-rand()*.49)
          if (i % 8 === 0) block(x,-.012,z-s*.012,.006,.099,.031, .78)
        }
        for (let i=0;i<5;i++) {
          block(-.49,-.013,s*(.016+i*.025),.037,.076,.02,.49)
          block(-.51,-.016,s*(.016+i*.025),.005,.042,.011,.96)
        }
      }
    }
    for (let i=0; i<positions.length; i+=3) {
      positions[i+1] *= carrier ? .91 : .69
      positions[i+2] *= carrier ? .98 : .67
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('paint', new THREE.Float32BufferAttribute(paint,1))
  geometry.computeVertexNormals()
  return geometry
}

function fleetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { separation: { value: separation } },
    vertexShader: `
      attribute float paint;
      varying float shade;
      varying vec3 p, world, n;
      void main(){
        p = position;
        shade = paint;
        mat4 m = modelMatrix * instanceMatrix;
        world = (m * vec4(position, 1.)).xyz;
        n = normalize(mat3(m) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: `
      uniform float separation;
      varying float shade;
      varying vec3 p, world, n;
      float cell(vec3 v) {
        v = fract(floor(v)*vec3(.1031,.1030,.0973));
        v += dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      void main() {
        vec3 d = world - cameraPosition;
        vec3 ray = normalize(d);
        vec3 sun = normalize(vec3(-.48,.26,-.83));
        vec3 normalW = normalize(n);
        float up = max(normalW.y,0.);
        float direct = max(0., dot(normalW,sun));
        float spec = pow(max(dot(normalize(sun-ray),normalW),0.),16.);
        float detail = 1.-smoothstep(.009,.049,min(length(dFdx(p)),length(dFdy(p))));
        float panel = cell(p * vec3(24.,99.,57.));
        float grain = cell(p * vec3(165.,238.,286.));
        float grainFactor = 1. + detail * (.61*(panel-.5) + .53*(grain-.5));
        vec3 alloy = vec3(.023,.043,.073) + vec3(.012,.032,.061)*up;
        alloy += vec3(.186,.188,.197) * direct;
        alloy += vec3(.458,.444,.438) * spec * (.32 + detail*pow(panel,2.));
        float rim = pow(clamp(1. + dot(ray,normalW),0.,1.),3.);
        float glare = pow(max(0.,dot(normalize(ray.xz),normalize(sun.xz))),8.);
        alloy += vec3(.236,.268,.318) * rim * up * glare * (.47+panel);
        vec3 c = alloy * max(0.,shade) * grainFactor;
        if (shade<0.) c = vec3(1.,.803,.53) * -shade;

        // Accumulated blue scatter and a warmer bank of mist near the solar reflection.
        float band = -ray.y;
        float dawn = exp(-pow(10.*abs(band-.151),2.));
        float horizon = smoothstep(.103,.158,band);
        vec3 air = mix(vec3(.155,.233,.336),vec3(.377,.503,.666),horizon);
        air = mix(air,vec3(.112,.208,.35),smoothstep(.166,.5,band));
        air += vec3(.315,.242,.196)*glare*dawn*horizon;
        float fog = 1.-exp(-max(length(d)/separation-41.,0.)*.0111);
        c = mix(c,air,fog);
        gl_FragColor = vec4(c,1.);
      }
    `
  })
}

export function createFleet(camera) {
  const group = new THREE.Group()
  group.name = 'Orbital convoy'
  const batches = new Map()
  const material = fleetMaterial()
  function add(type, detail, position, heading, size) {
    const key = type + '-' + detail
    if (!batches.has(key)) batches.set(key, { geometry: vessel(type,detail), matrices: [] })
    const m = new THREE.Matrix4().makeRotationY(heading)
    m.scale(new THREE.Vector3(size,size,size))
    m.setPosition(position)
    batches.get(key).matrices.push(m)
  }

  // The reference locations define a one-time arrangement in space. Moving
  // the camera later gives the different depths their own parallax.
  const f = .5*height*camera.projectionMatrix.elements[5]
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0)
  const forward = camera.getWorldDirection(new THREE.Vector3())
  const azimuth = Math.atan2(-right.z,right.x)
  const horizontal = Math.hypot(forward.x,forward.z)
  let seed = 3156
  const random = () => (seed = Math.imul(1664525, seed)+1013904223 >>> 0) / 4294967296
  function place(type, x, y, w, depth, yaw = .49+random()*.54) {
    const u = (x-span/2)/f
    const position = new THREE.Vector3(u, (height/2-y)/f,-1).multiplyScalar(depth*separation)
      .applyMatrix4(camera.matrixWorld)
    const along = Math.abs(Math.cos(yaw) + u*horizontal*Math.sin(yaw))
    const across = Math.abs(-Math.sin(yaw) + u*horizontal*Math.cos(yaw))
    const extent = Math.max(along, .62*along + (type==='bastion' ? .68 : .23)*across)
    const size = w*depth*separation/(f*extent)
    add(type, w >= 76 ? 2 : w >= 27 ? 1 : 0, position, azimuth-yaw, size)
  }

  const formations = {
    carrier: [
      [876,68,201,73,-.07], [214,12,138,132,.38], [687,74,46,122,.52],
      [157,69,39,135], [411,42,31,137], [724,40,35,154], [914,195,61,94,.81],
      [1029,426,75,75,1.06], [425,442,30,85,.85]
    ],
    cruiser: [
      [528,33,44,162], [593,34,26,196], [620,62,50,153],
      [474,80,31,147], [662,25,31,152], [49,17,28,123], [106,94,29,170],
      [716,105,41,137,.6], [759,109,31,162], [841,119,24,175], [924,124,24,158],
      [966,124,27,172], [1003,138,17,176], [765,165,22,120], [1024,199,36,117],
      [968,232,39,128], [946,219,18,118], [864,320,45,86,.9], [939,332,24,99,.85],
      [908,375,55,89,.76], [960,420,27,97,.77], [774,490,61,70,.94],
      [659,462,25,80,1.12], [520,423,25,81,.96], [609,466,23,102],
      [754,544,23,74,1.06], [729,558,29,90,.97], [974,567,26,85,.87], [475,542,28,88]
    ],
    bastion: [
      [57,49,33,130], [90,31,29,136], [145,67,28,165], [223,106,49,107],
      [481,24,43,174], [624,13,21,164], [679,77,49,117], [119,142,31,122],
      [25,153,14,141], [24,258,25,120], [97,314,27,111], [137,384,51,75,.71],
      [257,407,106,79,.72], [53,497,122,75,1.24], [326,532,120,74,1.47],
      [184,562,72,83,1.04], [224,502,28,101], [451,393,12,111]
    ]
  }
  for (const [type, list] of Object.entries(formations)) {
    for (const entry of list) place(type,...entry)
  }
  for (let i=0; i<193; i++) {
    const x = random()*span, y = -10+random()*161
    if (x>767 && x<1007 && y>20 && y<85) continue
    const w = 4 + random()**2 * 18
    place(random()>.63?'bastion':'cruiser',x,y,w,141+random()*167)
  }
  for (let i=0; i<85; i++) {
    const x = random()*span, y = 151+random()*441
    place(random()>.65?'bastion':'cruiser',x,y,4+random()**2*13,109+random()*93)
  }
  // Additional squadrons beyond the original field of view.
  for (let i=0; i<326; i++) {
    const phi = TAU*random(), radius = 101 + random()*278
    const p = new THREE.Vector3(radius*Math.cos(phi), random()*73-56, radius*Math.sin(phi))
    const ndc = p.clone().project(camera)
    if (ndc.z < 1 && Math.abs(ndc.x)<1.1 && Math.abs(ndc.y)<1.1) continue
    const size = 1.25 + 6.7*random()**4
    add(random()>.68?'bastion':'cruiser',size>5?1:0,p,(random()-.5)*.94,size*1.4)
  }
  for (const [key, { geometry, matrices }] of batches) {
    const mesh = new THREE.InstancedMesh(geometry,material,matrices.length)
    mesh.name = key
    matrices.forEach((m,i) => mesh.setMatrixAt(i,m))
    group.add(mesh)
  }
  return group
}
