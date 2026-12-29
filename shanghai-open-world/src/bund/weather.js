import * as T from 'three'
import { random } from '../../assets/kit.js'

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy,1.,1.);
}`

// Correlated, band-limited wave slopes. Sampled in river space and mip-filtered
// so wavelets converge towards the opposite bank, even on low pixel budgets.
export function turbulence() {
  const rand = random(1612)
  const noise = new Uint8Array(512 * 512)
  for (let i = 0; i < noise.length; i++) noise[i] = rand() * 256
  const tex = new T.DataTexture(noise, 512, 512, T.RedFormat)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipMapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

const sky = `
uniform sampler2D noiseMap;
uniform float horizon;
varying vec2 vUv;
float fbm(vec2 p) {
  float v = 0.;
  float weight = 0.58;
  for(int i=0;i<7;i++) {
    v += (texture2D(noiseMap,p / 512.).r - 0.5) * weight;
    p = mat2(1.92,0.77,-0.77,1.92)*p + 17.53;
    weight *= 0.55;
  }
  return v;
}
void main() {
  if(vUv.y < horizon) discard;
  float y = (vUv.y - horizon)/(1. - horizon);
  float x = vUv.x;
  vec2 pos = vec2(x*1.5, y);
  vec2 uv = vec2(pos.x * 3., (pos.y + 0.18*x) * 8.);
  float n = fbm(uv + 0.8 * fbm(pos*4.));
  float layer = fbm(vec2(x*1.7, (y+0.43*x) * 20.));
  vec3 c = mix(vec3(0.44,0.418,0.41), vec3(0.52,0.578,0.676), y);
  float gap = exp(-dot((pos-vec2(0.06,0.8))*vec2(2.1,3.1),(pos-vec2(0.06,0.8))*vec2(2.1,3.1)));
  c += vec3(0.35,0.32,0.28)*gap;
  c += vec3(0.153,0.138,0.12)*(1.-x);
  c += 0.216*n + (0.153 - 0.113*y)*layer;
  gl_FragColor = vec4(c,1.);
  #include <colorspace_fragment>
}`

const river = `
#include <common>
#include <dithering_pars_fragment>
uniform sampler2D noiseMap;
uniform sampler2D city;
uniform float horizon;
uniform float seconds;
varying vec2 vUv;
float noise(vec2 p) {return texture2D(noiseMap,p / 512.,-1.45).r - 0.5;}
void main() {
  vec4 shore = texture2D(city,vUv);
  vec3 c = shore.rgb;
  if(shore.a < 1.) {
    float t = seconds*0.36;
    float drop = max(horizon - vUv.y,0.002);
    float d = 9.2*1.125/drop;
    vec2 p = vec2((vUv.x-0.5)*1.333,1.)*d;
    vec2 q = mat2(0.99,-0.145,0.145,0.99)*p;
    float swell = noise(q*vec2(0.29,0.76)+vec2(-t,t));
    q.y += swell*0.55;
    float crest = noise(q*vec2(1.23,2.2) - vec2(t,-t));
    float ripple = noise(q*vec2(2.92,4.2)+vec2(t,t));
    float wind = noise(q*vec2(6.1,9.8) - vec2(t*2.,-t));
    float n = swell * 0.27 + crest * 0.53 + ripple * 0.65 + wind * 0.6;
    float chop = noise(vUv*vec2(625.,885.) + t);
    float flecks = noise((vUv + vec2(0.12*vUv.y,0.)) * vec2(978.,1330.) + t);
    n += chop*0.31 + flecks*0.17;
    vec2 reflected = vec2(vUv.x + 0.042*n,horizon + 0.06 + abs(drop*0.51 + 0.84*n));
    vec3 r = texture2D(city, reflected).rgb;
    vec3 silt = vec3(0.196,0.175,0.149) + 0.233*pow(1.-vUv.x,1.52) + 0.033*smoothstep(0.74,1.,vUv.x);
    float fresnel = 0.028 + 0.06*smoothstep(0.02,0.132,drop);
    vec3 water = mix(silt,r,fresnel) + (0.114+0.076*(1.-vUv.x))*n;
    water += vec3(0.18,0.176,0.15) * smoothstep(0.39,0.63,n);
    c = c + water*(1.-shore.a);
  }
  gl_FragColor = vec4(max(c,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <dithering_fragment>
}`

export function weather(city, horizon) {
  const uniforms = {
    noiseMap: { value: turbulence() }, seconds: { value: 0 },
    horizon: { value: horizon }, city: { value: city },
  }
  function screen(fragmentShader) {
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      vertexShader, fragmentShader, uniforms, depthWrite: false, dithering: true,
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = 100
    return mesh
  }
  return { sky: screen(sky), composite: screen(river), time: uniforms.seconds }
}
