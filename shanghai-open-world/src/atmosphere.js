import * as T from 'three'
import { cloudyProbe } from './bund/materials.js'
import { turbulence, riverSlopes } from './huangpu.js'
import { bank } from './layout.js'

const skyVS = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = (projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.)).xyww;
}`
const skyFS = `
varying vec3 vDir;
uniform sampler2D noiseMap;
void main() {
  vec3 d = normalize(vDir);
  float a = max(0.,d.y);
  float light = max(dot(d,normalize(vec3(1.,0.58,-0.59))),0.);
  vec3 col = mix(vec3(0.48,0.47,0.478),vec3(0.48,0.547,0.648),sqrt(a));
  col += vec3(0.43,0.38,0.33)*pow(light,8.);
  // Project an overcast cloud layer above the city. Rays stay continuous at
  // the azimuth seam. The coarsest mip level fades out into the haze.
  vec2 pos = d.xz / (a + 0.075) * vec2(5.3,2.1);
  float cloud = 0., w = 0.138;
  for(int i=0;i<5;i++){
    cloud += (texture2D(noiseMap,pos/512.).r - 0.5)*w;
    pos = mat2(1.93,0.67,-0.67,1.93)*pos + 15.21;
    w *= 0.61;
  }
  col += cloud*smoothstep(0.,0.19,a);
  gl_FragColor = vec4(col,1.);
  #include <tonemapping_fragment>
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
${riverSlopes}
void main() {
  vec3 eye = normalize(cameraPosition-world);
  float t = time * 0.36;
  float n = slope(world.zx, t);
  float chop = noise(world.zx * vec2(0.74,0.31) + t);
  vec2 uv = reflection.xy/max(reflection.w,0.01)*0.5+0.5;
  uv += vec2(0.017*chop,n*0.089);
  vec3 r = texture2D(skyline,clamp(uv,0.001,0.999)).rgb;
  float horizon = pow(1.-max(eye.y,0.),4.);
  float gap = max(dot(eye.xz,normalize(vec2(-1.,0.59))),0.);
  vec3 silt = vec3(0.202,0.182,0.158) + 0.153*pow(gap,8.);
  vec3 color = mix(silt,r,(0.09+0.23*horizon)*mirror);
  color += 0.14*n + vec3(0.156,0.148,0.137)*smoothstep(0.33,0.68,n);
  float haze = 1.-exp(-0.00000044*dot(cameraPosition-world,cameraPosition-world));
  gl_FragColor = vec4(mix(color,vec3(0.48,0.47,0.478),haze),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function atmosphere(scene, renderer) {
  renderer.toneMapping = T.NeutralToneMapping
  scene.environment = cloudyProbe()
  scene.environmentIntensity = 0.48
  scene.fog = new T.FogExp2(0xbcbec3, 0.00079)
  const noiseMap = { value: turbulence() }
  const sky = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({
    uniforms: { noiseMap }, vertexShader: skyVS, fragmentShader: skyFS,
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
    noiseMap, time: { value: 0 }, reflectedVP: { value: new T.Matrix4() },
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
