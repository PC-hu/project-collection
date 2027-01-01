import * as THREE from 'three'

// The pool centre in the photograph is 90.5% down the frame. The camera
// sees 14 world units vertically at z=0, with the surface nearly edge-on.
function pool(photo, time) {
  const material = new THREE.ShaderMaterial({
    uniforms: { photo: {value: photo}, time },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      varying vec2 water;
      varying vec4 clip;
      void main() {
        water = position.xy;
        vec3 p = position;
        float r = length(water);
        p.z += .012 * sin(r*8. - time*2.6) * exp(-.22*r);
        clip = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        gl_Position = clip;
      }`,
    fragmentShader: `
      uniform sampler2D photo;
      uniform float time;
      varying vec2 water;
      varying vec4 clip;
      void main() {
        vec2 uv = .5 + .5 * clip.xy / clip.w;
        float r = length(water);
        float t = time * 2.6;
        float drift = sin(4.1*water.x + time) * cos(3.4*water.y - .6*time);
        float wave = sin(8.*r - t + .5*drift) + .42*sin(15.*r - 1.7*t);
        vec2 refraction = vec2(.0015*drift, .0024*wave + .001*drift);
        vec3 reflected = texture2D(photo, uv + refraction).rgb;
        float crest = pow(max(0., wave*.67), 3.);
        float shimmer = pow(.5 + .5*sin(16.*water.y + 2.*drift + time), 4.);
        vec3 light = mix(vec3(.16,.66,1.), vec3(1.,.72,.36), exp(-2.*water.x*water.x));
        reflected += light * (.048 + .38*crest + .10*shimmer) * exp(-.057*r*r);
        float edge = (1.-smoothstep(6.,10.,abs(water.x))) * (1.-smoothstep(6.,12.,abs(water.y)));
        gl_FragColor = vec4(reflected, edge);
      }`,
  })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(20, 24, 120, 144), material)
  plane.rotation.x = -Math.PI/2 - .1
  plane.position.y = -5.67
  return plane
}

function pollen(time, resolution) {
  const positions = [], sizes = [], colors = []
  let seed = 2495
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 440; i++) {
    const x = (random()-.5)*26, y = (random()-.5)*10
    const near = random() < .09
    if (near && Math.abs(x) < 6) continue
    const strength = random()**4
    positions.push(x, y, near ? 2 + random()*8 : -random()*6)
    sizes.push(near ? 10 : 1.6 + 3.8*strength, near ? .14 : .11 + .73*strength)
    colors.push(...(random() < .82 ? [1,.8,.44] : [.5,.88,1]))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('spark', new THREE.Float32BufferAttribute(sizes, 2))
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3))
  return new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { time, resolution },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float time, resolution;
      attribute vec2 spark;
      attribute vec3 tint;
      varying vec4 glow;
      void main() {
        float phase = position.x*5. + position.y*3.;
        vec3 p = position + vec3(.24*sin(time*.36+phase), .36*cos(time*.47+phase), sin(time*.29+phase));
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = spark.x * 6. * resolution * (29./-eye.z);
        glow = vec4(tint, spark.y*(.77+.23*sin(time*1.4 + phase)));
      }`,
    fragmentShader: `
      varying vec4 glow;
      void main() {
        vec2 d = gl_PointCoord - .5;
        float r = dot(d,d)*36.;
        gl_FragColor = vec4(glow.rgb, glow.a*(exp(-4.*r) + .23*exp(-.65*r)));
      }`,
  }))
}

// Animate the lightweight layer independently so the full GLB stays idle.
export function createAtmosphere(canvas, image, software) {
  const gl = canvas.getContext('webgl2', {alpha:true, depth:false})
  if (!gl) return // The photograph is visible without the effects layer.
  const renderer = new THREE.WebGLRenderer({canvas, context:gl, alpha:true})
  const camera = new THREE.PerspectiveCamera(2*THREE.MathUtils.radToDeg(Math.atan(7/29)), 16/9, .1, 60)
  camera.position.z = 29
  const scene = new THREE.Scene()
  const time = {value:0}, resolution = {value:1}
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let frame, last = 0, paused = false
  const interval = 1000 / (software ? 15 : 30)
  function tick(now) {
    if (now - last >= interval - 1) {
      time.value += Math.min(now-last, 100)/1000
      renderer.render(scene, camera)
      last = now
    }
    frame = requestAnimationFrame(tick)
  }
  function refresh() {
    cancelAnimationFrame(frame)
    if (paused || document.hidden || gl.isContextLost()) return
    const width = Math.min(canvas.clientWidth * devicePixelRatio, software ? 1280 : 1920)
    resolution.value = width/1600
    renderer.setSize(width, Math.round(width*9/16), false)
    last = performance.now()
    renderer.render(scene, camera)
    if (!reduced.matches) frame = requestAnimationFrame(tick)
  }
  function start() {
    // Sample the same sRGB pixels as the underlying image at the pool edges.
    const texture = new THREE.Texture(image)
    texture.needsUpdate = true
    scene.add(pool(texture, time), pollen(time, resolution))
    window.addEventListener('resize', refresh)
    document.addEventListener('visibilitychange', refresh)
    reduced.addEventListener('change', refresh)
    canvas.addEventListener('webglcontextrestored', refresh)
    refresh()
  }
  if (image.complete && image.naturalWidth) start()
  else image.addEventListener('load', start, {once:true})
  return {
    setPaused(value) {
      if (paused === value) return
      paused = value
      if (scene.children.length) refresh()
    },
  }
}
