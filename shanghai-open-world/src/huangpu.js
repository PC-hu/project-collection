import * as T from 'three'
import { random } from '../assets/kit.js'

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

// Shared spectra for the near-bank camera and the free-roaming water plane.
export const riverSlopes = `
uniform sampler2D noiseMap;
float noise(vec2 p) {return texture2D(noiseMap,p / 512.,-1.45).r - 0.5;}
float slope(vec2 p, float t) {
  vec2 q = mat2(0.99,-0.145,0.145,0.99)*p;
  float swell = noise(q*vec2(0.29,0.76)+vec2(-t,t));
  q.y += swell*0.55;
  float crest = noise(q*vec2(1.23,2.2) - vec2(t,-t));
  float ripple = noise(q*vec2(2.92,4.2)+vec2(t,t));
  float wind = noise(q*vec2(6.1,9.8) - vec2(t*2.,-t));
  return swell * 0.27 + crest * 0.53 + ripple * 0.65 + wind * 0.6;
}`
