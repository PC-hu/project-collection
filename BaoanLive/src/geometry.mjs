import * as T from 'three'
import { TAU } from './navigation.mjs'

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}
export function rgb(n, f = 1) {
  if (Array.isArray(n)) return n.map((c) => c * f)
  return [((n >> 16) / 255) * f, (((n >> 8) & 255) / 255) * f, ((n & 255) / 255) * f]
}
export const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]
export const attribute = (g, name, values, size = 3) =>
  g.setAttribute(name, new T.Float32BufferAttribute(values, size))
export function mesh(parent, geometry, material) {
  const obj = new T.Mesh(geometry, material)
  parent.add(obj)
  return obj
}

export const haze = `
vec3 haze(vec3 color, vec3 point) {
  float d = distance(cameraPosition,point);
  float stage = exp(-.00038 * dot(point.xz-vec2(0.,-50.),point.xz-vec2(0.,-50.)));
  vec3 air = mix(vec3(.127,.09,.22),vec3(.42,.117,.31),stage);
  return mix(color, air, smoothstep(6.,194.,d) * .43);
}
`

// Static opaque geometry uses baked display-space colours, in a single indexed draw per batch.
export class Batch {
  vertices = []
  colors = []
  indices = []

  quad(a, b, c, d, tint, tb = tint, tc = tint, td = tint) {
    const i = this.vertices.length / 3
    this.vertices.push(...a, ...b, ...c, ...d)
    this.colors.push(...rgb(tint), ...rgb(tb), ...rgb(tc), ...rgb(td))
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  box(x, y, z, w, h, d, tint, yaw = 0, tilt = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const point = (i, j, k) => {
      const u = (i * w) / 2,
        v = (j * h * Math.cos(tilt) - k * d * Math.sin(tilt)) / 2
      const l = (j * h * Math.sin(tilt) + k * d * Math.cos(tilt)) / 2
      return [x + c * u + s * l, y + v, z - s * u + c * l]
    }
    const [a, b, e, f, g, m, n, o] = [
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
    ].map((p) => point(...p))
    this.quad(a, b, e, f, tint)
    this.quad(m, g, o, n, rgb(tint, 0.83))
    this.quad(g, a, f, o, rgb(tint, 0.72))
    this.quad(b, m, n, e, rgb(tint, 0.62))
    this.quad(f, e, n, o, rgb(tint, 1.38))
    this.quad(g, m, b, a, rgb(tint, 0.48))
  }

  rod(a, b, r, tint, sides = 4) {
    const axis = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const u = new T.Vector3(...(Math.abs(axis.y) > 0.95 ? [1, 0, 0] : [0, 1, 0])).cross(axis).normalize()
    const v = new T.Vector3().crossVectors(axis, u)
    const i = this.vertices.length / 3
    for (let j = 0; j < sides; j++) {
      const angle = (TAU * j) / sides
      const offset = u
        .clone()
        .multiplyScalar(Math.cos(angle) * r)
        .addScaledVector(v, Math.sin(angle) * r)
      const color = rgb(tint, 0.95 + (0.35 * offset.y - 0.18 * offset.x) / r)
      this.vertices.push(
        a[0] + offset.x,
        a[1] + offset.y,
        a[2] + offset.z,
        b[0] + offset.x,
        b[1] + offset.y,
        b[2] + offset.z,
      )
      this.colors.push(...color, ...color)
      const k = i + j * 2,
        l = i + ((j + 1) % sides) * 2
      this.indices.push(k, k + 1, l, l, k + 1, l + 1)
    }
  }

  finish(parent, fragmentShader) {
    const g = new T.BufferGeometry()
    attribute(g, 'position', this.vertices)
    attribute(g, 'tint', this.colors)
    g.setIndex(this.indices)
    const material = new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: `${haze}
        attribute vec3 tint;
        varying vec3 vColor, w;
        void main() {
          vec4 p = modelMatrix * vec4(position,1.);
          w=p.xyz;
          vColor = haze(tint,p.xyz);
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: fragmentShader ?? `varying vec3 vColor; void main() { gl_FragColor=vec4(vColor,1.); }`,
    })
    const result = mesh(parent, g, material)
    this.vertices = []
    this.colors = []
    this.indices = []
    return result
  }
}

export function plane(parent, width, height, pos, shader, uniforms, transparent = false) {
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 world;
      void main(){
        vUv=uv;
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: 'varying vec2 vUv; varying vec3 world;\n' + shader,
    transparent,
    depthWrite: !transparent,
    side: T.DoubleSide,
  })
  const result = mesh(parent, new T.PlaneGeometry(width, height), material)
  result.position.set(...pos)
  return result
}

export const noise = `
float hash(vec2 p) {
  vec3 v = fract(vec3(p.xyx) * vec3(.1031,.103,.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
`
