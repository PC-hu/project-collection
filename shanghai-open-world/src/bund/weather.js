import * as T from 'three'
import { turbulence, riverSlopes } from '../huangpu.js'

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy,1.,1.);
}`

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
${riverSlopes}
uniform sampler2D city;
uniform float horizon;
uniform float seconds;
varying vec2 vUv;
void main() {
  vec4 shore = texture2D(city,vUv);
  vec3 c = shore.rgb;
  if(shore.a < 1.) {
    float t = seconds*0.36;
    float drop = max(horizon - vUv.y,0.002);
    float d = 9.2*1.125/drop;
    vec2 p = vec2((vUv.x-0.5)*1.333,1.)*d;
    float nearBank = smoothstep(0.008,0.231,drop);
    float gust = noise(p*vec2(0.18,0.32) - t*0.52);
    vec2 q = p*vec2(0.86,0.53) + vec2(0.64,0.38)*gust;
    q.y += 0.48*noise(p*vec2(0.64,0.58) - t*0.87);
    float n = slope(q,t);
    n += 0.43*noise(q*vec2(1.43,0.98)+t*0.8);
    float chop = noise(vUv*vec2(646.,821.) + t + gust*0.42);
    float flecks = noise((vUv + vec2(0.12*vUv.y,0.)) * vec2(978.,1330.) + t);
    n += (chop*0.39 + flecks*0.25)*(1.12-0.47*nearBank);
    n *= (0.896 + 0.49*gust + 0.153*nearBank) * (1.18 - 0.38*vUv.x);
    float sky = 1. - vUv.x;
    vec2 reflected = vec2(vUv.x + 0.042*n,horizon + 0.06 + abs(drop*0.51 + 0.84*n));
    vec3 r = texture2D(city, reflected).rgb;
    vec3 silt = vec3(0.196,0.175,0.149) + 0.233*pow(1.-vUv.x,1.52) + 0.033*smoothstep(0.74,1.,vUv.x);
    // At the shallower grazing angles more of the pale cloud deck is
    // reflected. Slopes facing the city form dark, intermittent streaks.
    float fresnel = 0.085 - 0.026*nearBank;
    vec3 water = mix(silt,r,fresnel) + (0.049 - nearBank*(0.073+0.053*sky));
    water += nearBank*(0.018*pow(sky, 5.) + 0.027*smoothstep(0.64,0.86,vUv.x)) - 0.008*(1.-nearBank);
    water += (0.082 + 0.062*sky)*n;
    water -= (0.037+0.055*sky+0.079*pow(sky,6.))*smoothstep(0.26,0.62,-n);
    water += vec3(0.054,0.049,0.044)*smoothstep(0.56,0.82,n);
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
