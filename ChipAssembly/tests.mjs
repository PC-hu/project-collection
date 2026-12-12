import assert from 'node:assert/strict';
import * as T from 'three';
import {makeChip,layers} from './src/chip.js';
import {buildSilicon} from './src/silicon.js';
import {buildLocal} from './src/local.js';
const scene=new T.Scene();
const chip=makeChip(scene);
let count=0,triangles=0;
scene.traverse(mesh=>{
  if(!mesh.isInstancedMesh)return;
  count+=mesh.count;
  triangles+=mesh.geometry.index.count/3*mesh.count;
  assert(mesh.instanceMatrix.array.every(Number.isFinite));
  assert(mesh.geometry.getAttribute('finish').array.every(Number.isFinite));
});
for(const [fn,n,top] of [[buildSilicon,32,.12],[buildLocal,16,.14]]){
  const pads=new Set();
  fn({box(){},pin(mat,x,y,z,r,h){
    if(Math.abs(y+h/2-top)<1e-6)pads.add(x.toFixed(3)+','+z.toFixed(3));
  }});
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=(i-(n-1)/2)*11.2/n,z=(j-(n-1)/2)*11.2/n;
    assert(pads.has(x.toFixed(3)+','+z.toFixed(3)));
  }
}
for(const gap of [0,35,75,100]){
  chip.setStack(gap);
  chip.posts.forEach((post,i)=>{
    assert(post.scale.y>0);
    assert(Math.abs(post.position.y-chip.sheets[i].position.y-layers[i].pad)<1e-7);
    const shoulder=post.position.y+post.scale.y;
    assert(Math.abs(shoulder-chip.sheets[i+1].position.y+layers[i+1].depth)<.005);
  });
}
for(let k=0;k<4;k++){
  chip.setStack(75,k);
  assert.deepEqual(chip.sheets.filter(s=>s.visible),[chip.sheets[k]]);
  assert(chip.posts.every(p=>!p.visible));
}
console.log({count,triangles,vias:chip.posts.map(p=>p.userData.vias)});
