import * as T from 'three';
import { Parts, random } from './parts.js';
import { surface } from './surface.js';
import { buildSilicon } from './silicon.js';
import { buildLocal } from './local.js';
import { buildTop } from './top.js';

export const layers=[
  {name:'晶体管层', id:'L01', depth:.34, pad:.12},
  {name:'局部互连层', id:'L02', depth:.148, pad:.14},
  {name:'全局布线层', id:'L03', depth:.36, pad:.074},
  {name:'顶层金属阵列',id:'L04', depth:.21, pad:.396}
];

function surround(p,level){
  const thick=layers[level].depth;
  if(level!==2) {
    p.slab('black',0,-thick/2,0,11.97,thick,11.97,.19,.024);
    p.slab(level?'gun':'steel',0,-thick+.026,0,12.01,.055,12.01,.21,.013);
    p.slab(level===0?'gun':'carbon',0,-.022,0,12,.043,12,.2,.012);
    p.slab(level===0?'steel':'silver',0,-.032,0,12.024,.021,12.024,.206,.006);
  }
  for(const s of [-1,1])for(const rotated of [true,false]){
    const rail=(mat,u,y,v,w,h,d,b=0)=>p.box(mat,rotated?v*s:u,y,rotated?u:v*s,rotated?d:w,h,rotated?w:d,b);
    if(level===2) {
      rail('gun',0,-.24,5.83,11.72,.17,.281,.017);
      rail('steel',0,-.311,5.903,11.73,.054,.165,.012);
      rail('black',0,-.125,5.927,11.72,.134,.098,.007);
      rail('chrome',0,-.09,5.956,11.73,.026,.063,.005);
    }
    if(level===0) {
      rail('copper',0,-.23,5.98,11.66,.04,.033);
      for(let i=-4;i<=4;i++){
        rail('gun',i*1.273,-.155,5.997,1.142,.194,.093,.023);
        rail('black',i*1.273,-.159,6.039,.825,.086,.038,.011);
        for(let j=-3;j<=3;j++)rail('steel',i*1.273+j*.107,-.157,6.055,.061,.068,.022);
        for(const e of [-1,1])rail('silver',i*1.273+e*.469,-.152,6.039,.078,.126,.026,.009);
      }
    }
    if(level===1||level===0){
      rail('steel',0,.026,5.853,11.63,.054,.176,.009);
      rail('black',0,.055,5.853,11.29,.01,.086);
      for(let i=-17;i<=17;i++) rail(i%4===0?'brass':'gun',i*.325,.057,5.847,.176,.022,.091);
    }
    if(level===3||level===1) {
      for(let i=-5;i<=5;i++){
        rail(i%3?'steel':'gun',i*1.042,-thick*.515,5.996,.755,thick*.53,.063,.013);
        rail('black',i*1.042,-thick*.50,6.028,.526,thick*.27,.011);
        rail(i%4===0?'light':'copper',i*1.042,-thick*.5,6.035,.318,thick*.133,.012);
      }
    }
  }
  if(level!==2){
    for(let i=-13;i<=13;i++){
      p.box('carbon',i*.418,-thick-.01,0,.214,.021,11.5,.003);
      p.box('steel',i*.418,-thick-.022,0,.037,.009,11.5);
    }
    if(!level)for(let i=-14;i<=14;i++)for(let j=-14;j<=14;j++){
      if(Math.abs(i)<6&&Math.abs(j)<6) continue;
      p.pin('gun',i*.39,-.373,j*.39,.133,.069,10);
      p.pin('gold',i*.39,-.411,j*.39,.09,.016,10);
    }
  }
}

function globalBus(p) {
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    p.box('copper',(i-7.5)*.7,-.337,(j-7.5)*.7,.183,.053,.275,.01);
  }
  // Copper lower rails and orthogonal, nickel-plated upper ribbons.
  for(let i=0;i<32;i++){
    const t=(i-15.5)*.35;
    p.box('bronze',0,-.288,t,11.84,.125,.244,.018);
    p.box('copper',0,-.235,t,11.94,.112,.203,.023);
    p.box('brass',0,-.175,t,11.8,.019,.102,.006);
    p.box('black',t,-.056,0,.287,.13,11.81,.02);
    p.box(i%4===0?'silver':'blue',t,.024,0,.258,.099,11.874,.019);
    p.box(i%4===0?'gun':'steel',t-.051,.074,0,.084,.009,11.739);
    p.box('chrome',t+.08,.074,0,.024,.01,11.724);
    for(const s of [-1,1]){
      p.box('steel',t,.011,s*5.787,.286,.153,.307,.024);
      p.box('gun',t,.089,s*5.787,.203,.019,.218,.006);
      p.pin('black',t,.105,s*5.787,.062,.024);
      p.pin(i%5===0?'light':'brass',t,.121,s*5.787,.043,.011);
      p.box('copper',s*5.911,-.25,t,.177,.116,.241,.013);
      p.box('gold',s*5.997,-.248,t,.035,.073,.144);
    }
    for(let j=0;j<32;j++) {
      const u=(j-15.5)*.35;
      if((i+j)%2===0) p.pin(i%3?'brass':'silver',t,-.14,u,.048,.122,8);
      if((i+j)%4===1){
        p.box('carbon',t,.083,u,.206,.029,.149,.006);
        p.box('silver',t,.103,u,.121,.014,.088);
      }
    }
  }
  for(const s of [-1,1]){
    p.box('gun',s*5.79,-.014,0,.349,.094,11.7,.016);
    p.box('silver',s*5.79,.028,0,.259,.042,11.64,.014);
    for(let i=-15;i<=15;i++) {
      p.box('black',s*5.783,.057,i*.353,.203,.027,.198,.008);
      p.box(i%6===0?'light':'steel',s*5.783,.075,i*.353,.124,.018,.103);
    }
    for(const t of [-1,1])p.slab('steel',s*5.781,-.14,t*5.78,.41,.433,.41,.104,.023);
  }
}

function vias(k){
  const p=new Parts('Via '+k,k+51);
  const rng=random(9846+k);
  let n=k===0?32:k===1?16:32;
  const count=[0,0,0];
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const edge=i===0||j===0||i===n-1||j===n-1;
    if(k===2 && (i%2===0||j%2===0)&&!(edge&&(i+j)%3===0)) continue;
    if(!edge&&rng()<(k===0?.34:k===1?.11:.32))continue;
    if(k===0&&edge&&(i+j)%7===3)continue;
    const pitch=11.2/n;
    const x=(i-(n-1)*.5)*pitch;
    const z=(j-(n-1)*.5)*pitch;
    const r=[.032,.049,.043][k]*(edge?1.14:1);
    const f=rng();
    const color=f<.17?'silver':(f<.33?'copper':f<.74?'gold':'brass');
    p.pin(color,x,.5,z,r,1.001,10);
    for(const s of [0,1]){
      p.pin(s?'gun':'silver',x,s? .982:.018,z,r*1.84,.042,10);
      p.pin(f<.4?'copper':'brass',x,s?.939:.061,z,r*1.32,.051,10);
      if(edge||k===1) p.pin('chrome',x,s?.902:.098,z,r*1.15,.021,10);
    }
    count[k]++;
  }
  const mesh=p.finish();
  mesh.userData.vias=count[k];
  return mesh;
}

export function makeChip(scene){
  const sheets=layers.map(({id},k)=>{
    const p=new Parts(id,92+k);
    surround(p,k);
    [buildSilicon,buildLocal,globalBus,buildTop][k](p);
    const mesh=p.finish();
    scene.add(mesh);
    return mesh;
  });
  const posts=[0,1,2].map(k=>{
    const mesh=vias(k);
    scene.add(mesh);
    return mesh;
  });
  function setStack(gap,focus=-1) {
    const spacing=.57+.0178*gap;
    for(const [k,sheet] of sheets.entries()){
      sheet.visible=focus<0||focus===k;
      sheet.position.y=focus<0?(k-1.5)*spacing:0;
    }
    for(const [k,mesh] of posts.entries()){
      mesh.visible=focus<0;
      mesh.position.y=sheets[k].position.y+layers[k].pad;
      mesh.scale.y=spacing-layers[k].pad-layers[k+1].depth;
      // Allow the upper ferules to intersect the lower face of the next slab.
      if(k===1)mesh.scale.y+=.002;
    }
    surface.uniforms.planes.value.fromArray(sheets.map(s=>s.position.y));
    surface.uniforms.isolated.value=+(focus>=0);
  }
  return {sheets,posts,setStack};
}
