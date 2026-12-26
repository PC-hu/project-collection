import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TAU } from './calibre.js'

export const metal = (color, roughness=.29, metalness=.85) => new T.MeshStandardMaterial({color, roughness, metalness})
export const brass = metal(0xe9ac56), gold = metal(0xffd484,.22), bronze = metal(0xac6c36)
export const steel = metal(0xc3cad1,.31), polished = metal(0xf2ebe2,.16,.97)
export const gun = metal(0x556073,.37), base = metal(0x303844,.46), shadow = metal(0x101620,.48,.4)
export const blue = metal(0x124276,.21,.62), ruby = metal(0xc20642,.16,.38)
export const enamel = metal(0xf9f2de,.34,.1), ink = metal(0x0c2336,.36,.47)

export function group(parent,x=0,y=0,z=0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x,y,z)
  return g
}
export function mesh(parent,geometry,material,x=0,y=0,z=0,rot=0) {
  const m = new T.Mesh(geometry,material)
  parent.add(m)
  m.position.set(x,y,z)
  m.rotation.z = rot
  return m
}

// Revolve a chamfered section around the arbor.
export function ring(g, r, hole, z, h, mat, x=0, y=0, bevel=.055, steps) {
  const b = Math.min(bevel,h*.35,(r-hole)*.32)
  const section = [[hole,-h/2+b],[hole+b,-h/2],[r-b,-h/2],[r,-h/2+b],
    [r,h/2-b],[r-b,h/2],[hole+b,h/2],[hole,h/2-b],[hole,-h/2+b]]
  const geom = new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),steps || Math.min(192,Math.ceil(26+12*r)))
  geom.rotateX(Math.PI/2)
  return mesh(g,geom,mat,x,y,z)
}
export function bar(g,x,y,z,w,h,d,m,rot=0) {
  return mesh(g,new T.BoxGeometry(w,h,d),m,x,y,z,rot)
}
export function cut(g,points,z,h,mat,bevel=.03,rot=0) {
  const shape = new T.Shape(points.map(p => new T.Vector2(...p)))
  const geom = new T.ExtrudeGeometry(shape,{depth:h-2*bevel,bevelSegments:1,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel})
  return mesh(g,geom,mat,0,0,z-h/2+bevel,rot)
}
export function each(n,fn,offset=0) {
  for (let i=0;i<n;i++) {
    const a = i * TAU/n + offset
    fn(a,Math.cos(a),Math.sin(a),i)
  }
}
export function screw(g,x,y,z,r=.43) {
  const a = (x*32+y*19)%Math.PI
  ring(g,r*1.25,0,z,.08,shadow,x,y)
  ring(g,r*1.14,r*.88,z+.03,.08,polished,x,y)
  ring(g,r,0,z+.09,.14,blue,x,y)
  bar(g,x,y,z+.165,r*1.57,r*.22,.02,shadow,a)
}
export function bearing(g,x,y,z,r=.52) {
  ring(g,r*1.17,0,z,.14,shadow,x,y)
  ring(g,r,r*.53,z+.08,.18,gold,x,y)
  ring(g,r*.76,r*.59,z+.17,.05,bronze,x,y)
  ring(g,r*.65,r*.19,z+.16,.16,ruby,x,y,.08,16)
  ring(g,r*.22,0,z+.2,.11,polished,x,y)
}
export function gear(g, {n,r,z,angle}, mat=brass, arms=5, escapement=false) {
  const mod = 2*r/n, pinion=n<=14
  const root = escapement ? r*.72 : r-mod*1.14
  const rim = pinion ? 0 : root*.88
  const points = []
  each(n,a=>{
    const profile = escapement ?
      [[-.5,root],[-.37,root],[-.14,r*.96],[-.2,r*.99],[.03,r],[.065,.94*r],[-.015,.92*r],[.02,root]] :
      [[-.5,root],[-.345,root],[-.30,r-mod*.39],[-.23,r],[-.135,r+.82*mod],
       [.135,r+.82*mod],[.23,r],[.30,r-mod*.39],[.345,root]]
    for (const [t,radius] of profile) {
      const p = a+t*TAU/n
      points.push(new T.Vector2(radius*Math.cos(p),radius*Math.sin(p)))
    }
  },angle)
  const shape = new T.Shape(points)
  if (rim) {
    const hole = new T.Path()
    hole.absarc(0,0,rim,0,TAU,true)
    shape.holes.push(hole)
  }
  const depth = pinion ? .32 : .22, b= Math.min(.024,mod*.075)
  const geom = new T.ExtrudeGeometry(shape,{curveSegments:50,depth:depth-2*b,bevelThickness:b,bevelSize:b,bevelSegments:1})
  mesh(g,geom,mat,0,0,z-depth/2+b)
  if (!rim) return
  ring(g,rim+.07,rim-.05,z,.26,mat===steel?polished:gold)
  ring(g,r*.23,0,z,.28,mat)
  each(arms,a=>{
    const w = r*.037
    cut(g,[[.14*r,-2*w],[.31*r,-w],[.66*r,-w],[rim,-1.9*w],[rim+.02,1.9*w],[.66*r,w],[.31*r,w],[.14*r,2*w]],z,.21,mat,.025,a)
  },angle+.2)
}

// Static solids in the same coordinate frame can share a single draw per alloy.
export function batch(g) {
  const batches = new Map()
  for (const child of [...g.children]) {
    if (!child.isMesh || child.userData.dynamic) continue
    const geom = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry
    child.updateMatrix()
    geom.applyMatrix4(child.matrix)
    if (!batches.has(child.material)) batches.set(child.material,[])
    batches.get(child.material).push(geom)
    g.remove(child)
  }
  for (const [m,gs] of batches) mesh(g,mergeGeometries(gs),m)
}

// Procedural light tent with alternating softboxes and black flags for polished edges.
export function studio(scene) {
  const data = new Float32Array(512*256*4)
  for(let y=0;y<256;y++) for(let x=0;x<512;x++) {
    const u=x/512, v=y/256
    const light = .08 + .25*v + .6*Math.cos(u*15)**8 +
      (u>.09&&u<.19?2:0) + (u>.51&&u<.74?1.7:0) +
      (u>.8&&u<.94?4:0) + (v>.82 ? 2:0) + (Math.abs(v-.53)<.018?1.7:0)
    data.set([light,light*.99,light*.98,1],(y*512+x)*4)
  }
  const env = new T.DataTexture(data,512,256,T.RGBAFormat,T.FloatType)
  env.mapping=T.EquirectangularReflectionMapping
  env.needsUpdate=true
  scene.environment=env
  scene.environmentIntensity=.7
  const key = new T.DirectionalLight(0xfff1da,2.6)
  key.position.set(-9,11,14)
  scene.add(key)
  const fill = new T.DirectionalLight(0xdbe9ff,1.25)
  fill.position.set(11,-3,4)
  scene.add(fill)
}
