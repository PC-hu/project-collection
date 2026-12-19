export const H=1/360, EPS=.018;
export const presets={
 eight:{label:'经典 8 字',hint:'三颗等质量天体沿近似同一条 8 字轨道追逐。',b:[[-.97000436,.24308753,.466203685,.43236573,1],[.97000436,-.24308753,.466203685,.43236573,1],[0,0,-.93240737,-.86473146,1]]},
 triangle:{label:'拉格朗日三角形',hint:'等边三角形整体旋转；轻微扰动可能破坏这个特殊解。',b:Array.from({length:3},(_,i)=>{const a=i*2*Math.PI/3,w=3**(-.25);return [Math.cos(a),Math.sin(a),-w*Math.sin(a),w*Math.cos(a),1]})},
 fall:{label:'毕达哥拉斯三体',hint:'三个静止天体互相落向对方，近距离相遇可把其中一颗甩出去。',b:[[.65,1.95,0,0,3],[-1.3,-.65,0,0,4],[.65,-.65,0,0,5]]}
};
export function initial(key){return presets[key].b.map(([x,y,vx,vy,m])=>({x,y,vx,vy,m}));}
function accelerations(b){
 const a=b.map(()=>[0,0]);
 for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){
  const x=b[j].x-b[i].x,y=b[j].y-b[i].y,r=(x*x+y*y+EPS*EPS)**-1.5;
  a[i][0]+=b[j].m*x*r;a[i][1]+=b[j].m*y*r;
  a[j][0]-=b[i].m*x*r;a[j][1]-=b[i].m*y*r;
 }return a;
}
export function step(b,h=H){
 const a=accelerations(b);
 b.forEach((p,i)=>{p.vx+=a[i][0]*h/2;p.vy+=a[i][1]*h/2;p.x+=p.vx*h;p.y+=p.vy*h;});
 const z=accelerations(b);
 b.forEach((p,i)=>{p.vx+=z[i][0]*h/2;p.vy+=z[i][1]*h/2;});
}
export function energy(b){
 let e=0; for(let i=0;i<b.length;i++){
  const p=b[i];e+=p.m*(p.vx*p.vx+p.vy*p.vy)/2;
  for(let j=i+1;j<b.length;j++)e-=p.m*b[j].m/Math.hypot(p.x-b[j].x,p.y-b[j].y,EPS);
 }return e;
}
export function shift(b,d){
 // Balance the extra momentum so the comparison does not just show center-of-mass drift.
 b[0].vx+=d;b[1].vx-=d*b[0].m/b[1].m;
}
