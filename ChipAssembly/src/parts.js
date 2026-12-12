// All values in model space. A plate lives on the XZ plane, with +Y pointing up.
import {stamp} from './cavity.js';
import * as T from 'three';
import { surface } from './surface.js';

const geometries = new Map();
const v = (...xs) => new T.Vector3(...xs);
const sign = Math.sign;
function faceted(segments, emit) {
  const key = String(segments);
  if (geometries.has(key)) return geometries.get(key);
  const positions = [], normals = [], offsets = [], indices = [];
  // Generate light-catching planar bevels. Position corrections in the vertex
  // shader keep their width constant even on very long or narrow instances.
  function face(points) {
    const p = points.map(a=>v(...a.slice(0,3)).addScaledVector(v(...a.slice(3,6)),.05));
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    const reverse = n.dot(p[0])<0;
    if(reverse) n.negate();
    const start = positions.length/3;
    for(const point of points) {
      positions.push(...point.slice(0,3));
      offsets.push(...point.slice(3,6));
      normals.push(n.x,n.y,n.z);
    }
    for(let i=2;i<points.length;i++){
      if(reverse) indices.push(start,start+i,start+i-1);
      else indices.push(start,start+i-1,start+i);
    }
  }
  emit(face);
  const geo = new T.BufferGeometry();
  for(const [name,data] of Object.entries({position:positions,normal:normals,delta:offsets})) geo.setAttribute(name,new T.Float32BufferAttribute(data,3));
  geo.setIndex(indices);
  geometries.set(key,geo);
  return geo;
}

function boxGeometry(cut) {
  return faceted(cut?'bevel':'plain',face=>{
    const point=(a,b,c,axis)=>[a/2,b/2,c/2,axis===0?0:-a,axis===1?0:-b,axis===2?0:-c];
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
    for(let k=0;k<3;k++){
      const coords=(a,b,c)=> k===0?[a,b,c]:k===1?[c,a,b]:[b,c,a];
      for(const s of [-1,1]) face(corners.map(([b,c])=>point(...coords(s,b,c),k)));
      if(!cut) continue;
      for(const [a,b] of corners){
        const p=(c,i)=>point(...coords(a,b,c),i);
        const j=(k+1)%3;
        face([p(1,k),p(-1,k),p(-1,j),p(1,j)]);
      }
    }
    if(cut) for(const a of [-1,1])for(const [b,c] of corners) face([0,1,2].map(k=>point(a,b,c,k)));
  });
}
function pinGeometry(n) {
  const name='pin'+n;
  if(geometries.has(name)) return geometries.get(name);
  const geo=new T.CylinderGeometry(.5,.5,1,n,1,false,Math.PI/n);
  geo.setAttribute('delta',new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3),3));
  geometries.set(name,geo);
  return geo;
}

// Cut the corners of a slab in plan view as well as beveling its perimeter.
function slabGeometry(width,depth,cut) {
  const a=width/2,b=depth/2,c=Math.min(cut,a*.98,b*.98);
  return faceted('slab'+[width,depth,c].join('_'),face=>{
    const rim=[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];
    const p=(i,t,h)=>{
      const [x,z]=rim[i];
      // Coordinates are initially in the fixed-size horizontal plane.
      return [x,h*.5,z,t?-sign(x)*(Math.abs(x)===a?1:.4142):0,t?0:-h,t?-sign(z)*(Math.abs(z)===b?1:.4142):0];
    };
    for(const h of [-1,1]) face(rim.map((_,i)=>p(i,true,h)));
    for(let i=0;i<8;i++){
      let j=(i+1)%8;
      face([p(i,false,-1),p(i,false,1),p(j,false,1),p(j,false,-1)]);
      for(const h of [-1,1]) face([p(i,false,h),p(j,false,h),p(j,true,h),p(i,true,h)]);
    }
  });
}

export function random(seed) {
  return ()=>{seed = (Math.imul(1664525,seed) + 1013904223)>>>0;return seed/4294967296};
}

export const paint={
  // base colour, roughness, light emission, brush strength
  black:   [0x11171e,.44,0,.08],
  carbon:  [0x263039,.40,0,.12],
  gun:     [0x475364,.33,0,.2],
  steel:   [0x79899c,.31,0,.26],
  blue:    [0x405c80,.30,0,.22],
  silver:  [0xb7c4d0,.28,0,.25],
  chrome:  [0xd7e0ed,.18,0,.18],
  ceramic: [0x969698,.41,0,.2],
  copper:  [0xd07a46,.31,0,.22],
  brass:   [0xd9a16a,.26,0,.17],
  gold:    [0xffca79,.22,0,.2],
  bronze:  [0x904728,.37,0,.18],
  light:   [0x65c7ff,.24,1.65,.07],
  ice:     [0xb7e6ff,.20,1.4,.07],
  red:     [0xf44327,.33,1.0,.05]
};
const linear={};
for(const [name,params] of Object.entries(paint)) linear[name]=new T.Color(params[0]);

export class Parts{
  constructor(name,seed=1){
    this.group=new T.Group();
    this.group.name=name;
    this.layer=name.startsWith("L")?Number(name.slice(-1))-1:-1;
    this.batches=new Map();
    this.rng=random(seed);
    this.count=0;
  }
  add(geo,mat,x,y,z,w,h,d,bevel,yaw) {
    if(!this.batches.has(geo)) this.batches.set(geo,[]);
    const [_,rough,emit,brushed]=paint[mat];
    const tint=linear[mat];
    const f=.92+this.rng()*.16;
    this.batches.get(geo).push(x,y,z,w,h,d,yaw,tint.r*f,tint.g*f,tint.b*f,bevel,rough,emit,brushed);
    this.count++;
  }
  box(mat,x,y,z,w,h,d,bevel=0,yaw=0) {
    stamp(this.layer,x,y+h/2,z,w,d,yaw);
    this.add(boxGeometry(bevel>0),mat,x,y,z,w,h,d,Math.min(bevel,w*.48,h*.48,d*.48),yaw);
  }
  pin(mat,x,y,z,r,h,n=10) {
    stamp(this.layer,x,y+h/2,z,r*2,r*2,0,r);
    this.add(pinGeometry(n),mat,x,y,z,2*r,h,2*r,0,0);
  }
  slab(mat,x,y,z,w,h,d,cut=.12,bevel=.01,yaw=0){
    stamp(this.layer,x,y+h/2,z,w,d,yaw);
    this.add(slabGeometry(w,d,cut),mat,x,y,z,1,h,1,Math.min(bevel,h*.47,cut*.75),yaw);
  }
  line(mat,x,z,ex,ez,y,width,h,bevel=0){
    const dx=ex-x,dz=ez-z;
    this.box(mat,(x+ex)/2,y,(z+ez)/2,Math.hypot(dx,dz)+width*.32,h,width,bevel,-Math.atan2(dz,dx));
  }
  finish(){
    const transform=new T.Object3D();
    for(const [geo,batch] of this.batches){
      const count=batch.length/14, spec=new Float32Array(count*4);
      // Share vertices across batches, but keep per-instance attributes separate.
      const g=new T.BufferGeometry();
      g.setIndex(geo.index);
      for(const [name,a] of Object.entries(geo.attributes)) g.setAttribute(name,a);
      const mesh=new T.InstancedMesh(g,surface,count);
      const color=new T.Color();
      for(let i=0;i<count;i++){
        const j=i*14;
        transform.position.fromArray(batch,j);
        transform.scale.fromArray(batch,j+3);
        transform.rotation.y=batch[j+6];
        transform.updateMatrix();
        mesh.setMatrixAt(i,transform.matrix);
        mesh.setColorAt(i,color.fromArray(batch,j+7));
        spec.set(batch.slice(j+10,j+14),4*i);
      }
      g.setAttribute('finish',new T.InstancedBufferAttribute(spec,4));
      mesh.onBeforeRender=()=>{
        surface.uniforms.section.value=this.layer;
        surface.uniformsNeedUpdate=true;
      };
      mesh.name=this.group.name+' • '+count;
      mesh.frustumCulled=false;
      this.group.add(mesh);
    }
    this.batches.clear();
    return this.group;
  }
}
