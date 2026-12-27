import * as T from 'three'
import { random } from '../assets/kit.js'
import { bank } from './layout.js'

// Paint a seamless, distant belt of cloud banks. The sun and gradient are evaluated per ray.
function clouds() {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 512
  const c = canvas.getContext('2d'), rand = random(713)
  for (let i = 0; i < 62; i++) {
    const x = rand() * 4096, y = 486 - rand() ** 1.55 * 303
    const w = 73 + rand() * 217
    for (let j = 0; j < 28; j++) {
      const u = rand() - 0.5
      const dx = w * u, h = (1 - Math.abs(u) * 1.9) * w * (0.042 + rand() * 0.104)
      const r = w * (0.058 + rand() * 0.166)
      c.beginPath()
      c.ellipse(x + dx, y - h + rand() * 5, r, 2 + h, -0.024, 0, Math.PI * 2)
      c.fillStyle = 'rgba(255,255,255,0.21)'
      c.fill()
    }
  }
  const softened = document.createElement('canvas')
  softened.width = 4096
  softened.height = 512
  const blur = softened.getContext('2d')
  blur.filter = 'blur(1.65px)'
  blur.drawImage(canvas, 0, 0)
  const map = new T.CanvasTexture(softened)
  map.wrapS = T.RepeatWrapping
  return map
}

const skyVS = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = (projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.)).xyww;
}`
const skyFS = `
varying vec3 vDir;
uniform sampler2D clouds;
void main() {
  vec3 d = normalize(vDir);
  float a = max(0.,d.y);
  float haze = pow(1.-a, 4.);
  vec3 col = mix(vec3(0.026,0.205,0.566),vec3(0.94,0.82,0.62), haze);
  col += vec3(0.,0.097,0.21)*smoothstep(0.,0.28,a);
  float s = max(0., dot(d, normalize(vec3(1.,0.287,-0.754))));
  col += vec3(0.22,0.121,0.052)*pow(s,16.) + vec3(0.68,0.39,0.13)*pow(s,316.);
  vec2 uv = vec2(atan(d.z,d.x)/6.283185+0.5, a*1.43);
  float bank = texture2D(clouds,uv).a * (1.-smoothstep(0.49,0.69,a)) * smoothstep(0.02,0.13,a);
  col = mix(col, vec3(1.,0.964,0.904), bank * 0.82);
  gl_FragColor = vec4(col,1.);
  #include <colorspace_fragment>
}`

const waterVS = `
varying vec3 world;
varying vec4 reflection;
uniform mat4 reflectedVP;
void main(){
  world = (modelMatrix * vec4(position,1.)).xyz;
  reflection = reflectedVP * vec4(world,1.);
  gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
}`
const waterFS = `
varying vec3 world;
varying vec4 reflection;
uniform sampler2D skyline;
uniform float time;
uniform float mirror;
float hash(vec2 p) {return fract(52.982 * fract(dot(p,vec2(0.06711056,0.00583715))));}
void main() {
  vec3 eye = normalize(cameraPosition-world);
  float t = time;
  vec2 p = world.xz;
  float h = sin(p.x*1.57+p.y*0.624+t) + 0.35*sin(p.y*3.18-p.x*3.49+2.1*t);
  float f = sin(p.x*8.3+h*2.+p.y*0.8+t*1.1) + 0.47*sin(p.y*5.17+2.4*t);
  vec2 uv = reflection.xy/reflection.w*0.5+0.5;
  uv += vec2(h*0.003,(f*0.42+h)*0.015);
  vec3 r = texture2D(skyline,clamp(uv,0.001,0.999)).rgb;
  vec3 color = mix(vec3(0.027,0.33,0.34), vec3(0.11,0.47,0.58), 0.5 + 0.23*h + 0.14*f);
  float fresnel = pow(1.-max(eye.y,0.),3.);
  color = mix(color, r * vec3(0.74,0.94,1.), (0.25+0.59*fresnel)*mirror);
  float glint = smoothstep(1.12,1.43,f) * smoothstep(0.31,1.,h);
  color += (0.08+pow(max(dot(eye.xz,normalize(vec2(-1.,0.69))),0.),30.))*vec3(1.11,0.93,0.56)*glint;
  float haze = 1.-exp(-0.000001*dot(cameraPosition-world,cameraPosition-world));
  gl_FragColor = vec4(mix(color,vec3(0.89,0.814,0.71),haze),1.);
  #include <colorspace_fragment>
}`

export function atmosphere(scene, renderer) {
  scene.fog = new T.FogExp2(0xf8e8d5, 0.00103)
  const sky = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({
    uniforms: { clouds: { value: clouds() } }, vertexShader: skyVS, fragmentShader: skyFS,
    side: T.BackSide, depthWrite: false,
  }))
  sky.layers.enable(1)
  sky.frustumCulled = false
  sky.renderOrder = 50
  scene.add(sky)
  const waterY = -1.54
  const reflection = new T.WebGLRenderTarget(512, 288)
  const reflected = new T.PerspectiveCamera()
  const uniforms = {
    time: { value: 0 }, reflectedVP: { value: new T.Matrix4() },
    skyline: { value: reflection.texture }, mirror: { value: 0 },
  }
  const water = new T.Mesh(new T.PlaneGeometry(bank * 2, 4600), new T.ShaderMaterial({ uniforms, vertexShader: waterVS, fragmentShader: waterFS }))
  water.position.y = waterY
  water.rotation.x = -Math.PI / 2
  scene.add(water)
  const target = new T.Vector3()
  let last = -100
  return (camera, time, quality) => {
    uniforms.time.value = time
    const show = quality > 0 && Math.abs(camera.position.x) < bank + 215
    uniforms.mirror.value = show ? 1 : 0
    if (!show || time - last < (quality === 2 ? 0.045 : 0.12)) return
    last = time
    reflected.copy(camera)
    reflected.layers.set(1)
    reflected.position.y = 2 * waterY - camera.position.y
    camera.getWorldDirection(target)
    target.y *= -1
    reflected.up.set(0, 1, 0)
    reflected.lookAt(target.add(reflected.position))
    reflected.updateMatrixWorld()
    uniforms.reflectedVP.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse)
    // The reflection camera skips street furniture. Keep the shadow pass for the main view.
    const updateShadows = renderer.shadowMap.needsUpdate
    renderer.shadowMap.needsUpdate = false
    renderer.setRenderTarget(reflection)
    renderer.render(scene, reflected)
    renderer.setRenderTarget(null)
    renderer.shadowMap.needsUpdate = updateShadows
  }
}
