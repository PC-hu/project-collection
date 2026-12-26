import * as T from 'three'
import { mesh, attribute, random, rgb, noise } from './geometry.mjs'

const additive = {
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
}

export class Lights {
  markers = []
  colors = []
  params = []
  beams = []

  point(x, y, z, w, color, f, phase, mode) {
    this.markers.push(x, y, z)
    this.colors.push(...rgb(color, f))
    this.params.push(w, phase, mode)
  }
  dot(x, y, z, w, tint, phase) {
    this.point(x, y, z, w, tint, 1, phase, 0)
  }
  glow(x, y, z, w, tint, f = 1, star = false) {
    this.point(x, y, z, w, tint, f, x * 0.67 + z * 0.13, star ? 2 : 1)
  }

  beam(origin, target, width, tint, intensity, swing) {
    this.beams.push({ origin, target, width, tint, intensity, swing })
  }

  finish(scene, time, resolution) {
    const g = new T.BufferGeometry()
    attribute(g, 'position', this.markers)
    attribute(g, 'tint', this.colors)
    attribute(g, 'params', this.params)
    const lights = new T.Points(
      g,
      new T.ShaderMaterial({
        ...additive,
        uniforms: { time, resolution },
        vertexShader: `
        uniform float time, resolution;
        attribute vec3 params, tint;
        varying vec3 color;
        varying float mode;
        void main(){
          vec4 p=viewMatrix*vec4(position,1.);
          float size=params.x*.5*resolution*projectionMatrix[1][1]/max(1.,-p.z);
          mode=params.z;
          float cycle=.5+.5*sin(params.y*22.+time*(1.6+abs(cos(params.y))*3.));
          float strength=mode==0. ? .25+cycle*.84 : .86+.11*cos(12.566*time)+.13*cycle;
          color=tint*strength*min(1.,size/1.65)*smoothstep(.4,2.,-p.z);
          gl_PointSize=clamp(size,1.5,720.);
          gl_Position=projectionMatrix*p;
        }`,
        fragmentShader: `
        varying vec3 color;
        varying float mode;
        void main(){
          vec2 p=gl_PointCoord*2.-1.;
          float r=length(p);
          float f=1.-smoothstep(.18,1.,r);
          if(mode>.5){
            f=exp(-r*6.)*.58+exp(-r*25.)*1.4+exp(-r*r*980.)*2.3;
            if(mode>1.5) {
              vec2 q=abs(p);
              f+=.4*exp(-min(q.x,q.y)*120.)*exp(-r*2.7);
              f+=.18*exp(-abs(q.x-q.y)*150.)*exp(-r*3.);
            }
            f*=1.-smoothstep(.81,1.,r);
          }
          gl_FragColor=vec4(color*f,1.);
        }`,
      }),
    )
    lights.renderOrder = 5
    scene.add(lights)
    const pos = [],
      target = [],
      tints = [],
      data = [],
      corner = [],
      idx = []
    for (const b of this.beams) {
      const k = pos.length / 3
      for (const j of [0, 1])
        for (const i of [-1, 1]) {
          pos.push(...b.origin)
          target.push(...b.target)
          tints.push(...rgb(b.tint, b.intensity))
          data.push(b.width, b.swing, k * 0.146)
          corner.push(i, j)
        }
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
    const geo = new T.BufferGeometry()
    attribute(geo, 'position', pos)
    attribute(geo, 'aim', target)
    attribute(geo, 'params', data)
    attribute(geo, 'tint', tints)
    attribute(geo, 'corner', corner, 2)
    geo.setIndex(idx)
    const shafts = mesh(
      scene,
      geo,
      new T.ShaderMaterial({
        ...additive,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms: { time },
        vertexShader: `
        uniform float time;
        attribute vec3 aim,tint,params;
        attribute vec2 corner;
        varying vec2 v;
        varying vec3 color;
        void main(){
          vec3 to=aim+params.y*vec3(sin(time*.67+params.z),.38*sin(time*.53+params.z),cos(time*.38+params.z)*.6);
          vec3 side=normalize(cross(to-position,cameraPosition-position));
          float r=mix(.16,params.x,corner.y);
          vec3 p=mix(position,to,corner.y)+side*corner.x*r;
          color=tint*(.84+.12*cos(12.566*time)+.19*sin(params.z+time*2.));
          v=corner;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader: `
        varying vec2 v;
        varying vec3 color;
        void main(){
          float u=abs(v.x);
          float f=(1.-smoothstep(.16,1.,u))*(1.-smoothstep(.07,1.,v.y));
          f*=.33+.67*exp(-v.y*5.);
          gl_FragColor=vec4(color*f,1.);
        }`,
      }),
    )
    shafts.frustumCulled = false
    shafts.renderOrder = 2
    atmosphere(scene, time)
  }
}

function atmosphere(scene, time) {
  // Haze puffs are camera-facing quads with procedurally advected detail.
  const rng = random(121)
  const fog = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  const offsets = [],
    params = []
  for (let i = 0; i < 52; i++) {
    const x = (rng() - 0.5) * 82
    offsets.push(x, 2 + rng() ** 2 * 21, -52 + rng() * 8)
    params.push(5 + rng() * 15, rng() * 10, rng())
  }
  fog.instanceCount = offsets.length / 3
  fog.setAttribute('offset', new T.InstancedBufferAttribute(new Float32Array(offsets), 3))
  fog.setAttribute('params', new T.InstancedBufferAttribute(new Float32Array(params), 3))
  const clouds = mesh(
    scene,
    fog,
    new T.ShaderMaterial({
      ...additive,
      uniforms: { time },
      vertexShader: `
      attribute vec3 offset,params;
      uniform float time;
      varying vec2 v;
      varying vec3 color;
      void main(){
        vec4 p=viewMatrix*vec4(offset,1.);
        p.xy+=position.xy*params.x+vec2(1.8*sin(time*.38+params.y),sin(time*.53+params.y));
        v=uv;
        color=mix(vec3(.63,.18,1.),vec3(1.,.23,.52),params.z)*.22*smoothstep(.0,8.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      ${noise}
      uniform float time;
      varying vec2 v;
      varying vec3 color;
      void main(){
        float w=1.-smoothstep(.0,.5,length(v-.5));
        vec2 uv=v*6.-vec2(.21,.27)*time;
        float n=noise(uv)*.63+noise(uv*3.)*.27+noise(uv*6.)*.1;
        gl_FragColor=vec4(color*w*n,1.);
      }`,
    }),
  )
  clouds.frustumCulled = false
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(0.059, 0.138))
  const seeds = [],
    tints = []
  const palette = [0xff559f, 0xffd751, 0xff85f4, 0xf8ebff, 0x9578ff, 0x72ccff]
  for (let i = 0; i < 880; i++) {
    seeds.push((rng() - 0.5) * 84, rng() * 31, -50 + rng() * 55)
    tints.push(...rgb(palette[i % 6]))
  }
  g.instanceCount = seeds.length / 3
  g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(seeds), 3))
  g.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(tints), 3))
  mesh(
    scene,
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { time },
      vertexShader: `
      attribute vec3 seed,tint;
      varying vec3 color;
      uniform float time;
      void main(){
        vec3 p=seed;
        float t=time*(1.3+.6*cos(seed.z));
        p.y=mod(seed.y-t,31.);
        p.x+=1.45*sin(t*.75+seed.y);
        p.z+=1.2*cos(t+seed.x);
        float a=t*1.6+seed.x;
        vec2 q=position.xy;
        q.x*=sin(t*4.+seed.z);
        vec4 eye=viewMatrix*vec4(p,1.);
        eye.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*q*smoothstep(2.,9.,-eye.z);
        color=tint*(.68+.32*cos(a*3.));
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `varying vec3 color; void main(){gl_FragColor=vec4(color,1.);}`,
    }),
  ).frustumCulled = false
}
