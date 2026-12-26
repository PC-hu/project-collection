import * as THREE from 'three'

export const tau = Math.PI * 2
export const lerp = (a,b,t) => a + (b-a)*t
export const add = (a,b) => a.map((v,i) => v+b[i])
export const along = (a,b,t) => a.map((v,i) => lerp(v,b[i],t))
export const lift = ([x,y,z], h) => [x,y+h,z]
export const polar = (r,angle,y) => [r*Math.cos(angle),y,r*Math.sin(angle)]
export function series(seed) {
  return (min = 0, max = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return lerp(min, max, seed / 4294967296)
  }
}

// Keep a face's vertices together for hard edges. One batch per assembly
// instead of a separate draw call for each of the thousands of parts.
// Positive finish values are steel reflectances, negative ones are lamps.
export class Assembly {
  positions = []
  finish = []
  indices = []
  lights = []
  face(points, finish = 1) {
    const i = this.finish.length
    for (const point of points) {
      this.positions.push(...point)
      this.finish.push(finish)
    }
    for (let k=2; k<points.length; k++) this.indices.push(i,i+k-1,i+k)
  }
  quad(a,b,c,d,finish) { this.face([a,b,c,d],finish) }
  walls(lower,upper,finish) {
    for (let i=0; i<lower.length; i++) {
      const j = (i+1)%lower.length
      this.quad(lower[i],lower[j],upper[j],upper[i],finish)
    }
  }
  panel(points,thickness,finish=1) {
    this.face(points,finish)
    this.walls(points.map(p=>lift(p,-thickness)),points,finish*.64)
  }
  // yaw is measured from +X towards +Z. Slopes are expressed in local axes.
  box([x,y,z],[length,height,width],finish=1,yaw=0,slope=0,across=0) {
    const c=Math.cos(yaw), s=Math.sin(yaw)
    const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
      const u=length*i*.5, w=width*j*.5
      return [x+c*u-s*w, y+u*slope+w*across-height*.5, z+c*w+s*u]
    })
    const top=points.map(p=>lift(p,height))
    this.face(top,finish)
    this.face(points,finish)
    this.walls(points,top,finish)
  }
  shaft(a,b,r1,r2=r1,finish=1,n=8) {
    const dir=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize()
    const u=new THREE.Vector3(Math.abs(dir.y)>.99 ? 0 : 1,0,Math.abs(dir.y)>.99 ? 1 : 0)
    u.cross(dir).normalize()
    const v=u.clone().cross(dir)
    const lo=[], hi=[]
    for(let i=0;i<n;i++){
      const t=tau*i/n
      const w=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t))
      lo.push(add(a,w.clone().multiplyScalar(r1).toArray()))
      hi.push(add(b,w.multiplyScalar(r2).toArray()))
    }
    this.walls(lo,hi,finish)
    this.face(lo,finish)
    this.face(hi,finish)
  }
  // Sweep an open radial profile around the vertical axis.
  lathe(profile,n=128,start=0,end=tau) {
    for(let i=0;i<n;i++){
      const a=lerp(start,end,i/n), b=lerp(start,end,(i+1)/n)
      for(let j=1;j<profile.length;j++) {
        const [r,y]=profile[j-1], [s,h,finish]=profile[j]
        this.quad(polar(r,a,y),polar(r,b,y),polar(s,b,h),polar(s,a,h),finish)
      }
    }
  }
  halo(p,r,color=[1,.66,.29]) { this.lights.push({p,r,color}) }
  mesh(name,material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3))
    geometry.setAttribute('finish',new THREE.Float32BufferAttribute(this.finish,1))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    const mesh=new THREE.Mesh(geometry,material)
    mesh.name=name
    return mesh
  }
}
