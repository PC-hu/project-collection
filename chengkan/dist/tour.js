// Camera control, physics and raster assembly run on a separate thread.
// The UI samples key-down times on the display thread even during a long frame.
const views=[
 ['永兴湖',86,2.79,-23.5,-2.345,-.022,.88,1],
 ['石拱桥',72,0,-17.2,Math.PI,.087,1.12,0],
 ['钟英街',6.87,0,12.31,1.522,.158,1.11,0],
 ['罗东舒祠',-46.08,0,-9,.001,.268,1.105,0],
 ['桂花庭',-46,0,19.1,0,.194,1.073,0],
 ['宝纶阁',-48.7,5.81,51.78,.241,.255,1.24,1],
 ['祠堂鸟瞰',-12,42,25,-.695,-.654,1.067,1],
 ['长春社',71,0,-61.73,-2.95,.345,1.24,0],
 ['环秀桥',4.8,0,-8.33,2.02,.083,1.065,0],
 ['晒秋场',85,6.9,-65.4,-2.69,-.39,1.152,1],
 ['村落全景',112,81,-72,-1.031,-.587,1.207,1]
];
function runThread(){
 let r,x,y,z,yaw,pitch,fov,fly,marks,drift=0,tag=0;
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), sin=Math.sin,cos=Math.cos;
 function land(){
  let baseX=x,baseZ=z;
  function open(u,v){
   const e=.64;
   return r.safe(u,v)&&r.safe(u+e,v)&&r.safe(u-e,v)&&r.safe(u,v+e)&&r.safe(u,v-e);
  }
  if(!r.safe(x,z)||fly&&!open(x,z)){
   let best=Infinity;
   // Search rings for the nearest walkable spot. At the edge of the world
   // this also handles a return above a mountain or over open water.
   for(let i=1;i<161&&best===Infinity;i++){
    let rad=i*.30;
    for(let j=0;j<i*8;j++){
     const a=2*Math.PI*j/(i*8),u=baseX+rad*cos(a),v=baseZ+rad*sin(a);
     if(open(u,v)){
      let k=1-cos(a+yaw-Math.PI/2);
      if(k<best){x=u;z=v;best=k}
     }
    }
   }
   if(best===Infinity){x=6.87;z=12.31}
  }
  y=r.floorAt(x,z)+1.66;
  if(fly&&!r.safe(x+sin(yaw)*1.52,z+cos(yaw)*1.52)){
   for(let step=1;step<=8;step++){
    let turned=false;
    for(const dir of [-1,1]){
     const a=yaw+step*dir*Math.PI/8;
     if(r.safe(x+sin(a)*1.63,z+cos(a)*1.63)&&r.safe(x+sin(a)*3,z+cos(a)*3)){yaw=a;turned=true;break;}
    }
    if(turned)break;
   }
  }
  fly=false;pitch=clamp(pitch,-.32,.44);
  return Math.hypot(baseX-x,baseZ-z);
 }
 function goto(k){
  [tag,x,y,z,yaw,pitch,fov,fly]=marks[k];
  if(!fly)land();
 }
 function advance(d){
  let moved=0;
  if(d.jump!==null)goto(d.jump);
  if(d.toggle){if(fly)moved=land();else{fly=true;y+=.46}}
  yaw+=d.dx;pitch=clamp(pitch+d.dy,-1.515,1.515);
  fov=clamp(fov+d.zoom,.51,1.39);
  const l=fly?1:0,scale=fly?9.4:3.33;
  const u=scale*(d.f*sin(yaw)*cos(l*pitch)+d.s*cos(yaw));
  const v=scale*(d.f*cos(yaw)*cos(l*pitch)-d.s*sin(yaw));
  const n=Math.max(1,Math.ceil(Math.hypot(u,v)/.092));
  let stopped=false;
  if(fly){
   x=clamp(x+u,-123,123);z=clamp(z+v,-117,116);
   y=clamp(y+scale*(d.r+d.f*sin(pitch)),.65,115);
  }else{
   for(let i=0;i<n;i++){
    if(r.safe(x+u/n,z))x+=u/n;else if(Math.abs(u/n)>.003)stopped=true;
    if(r.safe(x,z+v/n))z+=v/n;else if(Math.abs(v/n)>.003)stopped=true;
   }
   y=r.floorAt(x,z)+1.66;
  }
  return {moved,stopped};
 }
 self.onmessage=async({data:d})=>{
  try{
   if(d.initialize){
    marks=d.marks;
    const {instance}=await WebAssembly.instantiate(d.binary,{env:{sinf:sin,cosf:cos}});
    r=instance.exports;
    if(r.init())throw Error('建模缓冲区不足');
    new Uint8Array(r.memory.buffer,r.signData(),d.atlas.byteLength).set(d.atlas);
    r.cast();goto(0);
    const geography=new Float32Array(r.memory.buffer,r.boxes(),r.totalBoxes()*6).slice();
    self.postMessage({ready:true,inventory:[0,1,2,3,4,5,6].map(i=>[r.count(i,0),r.count(i,1)]),geography,
     rejected:r.info(3),homes:r.homes(),shells:r.info(2),shadow:r.extra(1)});
    return;
   }
   let changes=advance(d);
   const w=d.w,h=d.h;
   let n=r.render(w,h,x,y,z,yaw,pitch,fov,d.time,d.full?1:0,0,0);
   if(n<0)throw Error('画面尺寸超出范围');
   const frame=new Uint8ClampedArray(r.memory.buffer,r.image(),w*h*4).slice();
   const stats=Array.from(new Int32Array(r.memory.buffer,r.stats(),7));
   self.postMessage({frame,w,h,stats,reflection:r.extra(0),camera:{x,y,z,yaw,pitch,fov,fly:!!fly},...changes,full:d.full,serial:d.serial},[frame.buffer]);
  }catch(e){self.postMessage({error:e.message})}
 };
}
function atlas(){
 const sheet=document.createElement('canvas');
 sheet.width=512;sheet.height=192*7;
 const a=sheet.getContext('2d',{willReadFrequently:true});
 let state=324590;
 const rnd=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
 function rect(x,y,w,h,c){a.fillStyle=c;a.fillRect(x,y,w,h)}
 function oval(x,y,w,h,c,angle=0){
  a.beginPath();a.ellipse(x,y,w,h,angle,0,7);a.fillStyle=c;a.fill();
 }
 function path(d,c,s,w=2){
  let p=new Path2D(d);if(c){a.fillStyle=c;a.fill(p)}
  if(s){a.strokeStyle=s;a.lineWidth=w;a.stroke(p)}
 }
 const poems=['閣 綸 寶','敘 攸 倫 彝','祠生先舒東羅靖貞'];
 for(let i=0;i<7;i++){
  a.save();a.translate(0,192*i);a.beginPath();a.rect(0,0,512,192);a.clip();
  if(i<3){
   const fg=['#221e19','#deb773','#231c16'][i],bg=['#ceae82','#534f42','#eee3cd'][i];
   rect(0,0,512,192,bg);a.strokeStyle=fg;a.lineWidth=4;a.strokeRect(4,6,504,180);
   a.textBaseline='middle';a.textAlign='center';
   a.font='700 123px "STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC","Songti SC",serif';
   const chars=[...poems[i].replaceAll(' ','')];
   chars.forEach((c,k)=>{a.save();a.translate(19+(k+.5)*474/chars.length,98);a.scale([1,.81,.38][i],1.06);a.fillStyle=fg;a.fillText(c,0,0);a.restore()});
   rect(17,143,10,23,'#943222');
  }else{
   // Original paired, weathered guardian figures drawn in vector strokes.
   const russet=i%2?'#af4a32':'#507272',gold='#dbac5f',ink='#49382e',jade='#52665a',silk='#e4cfa6';
   rect(0,0,512,192,i<5?'#a59a84':'#a47c4f');a.save();a.scale(2.666,1);a.translate(97,12);
   if(i>4){a.translate(0,21);a.scale(.79,.79)}
   path('M-62 30 L-52 173 M-64 36 L-66 14 L-56 8 L-55 34Z',gold,ink,2);
   path('M-21 110 L-48 160 Q-39 171 -20 162 L-4 135 L15 162 Q35 168 47 158 L23 107Z',jade,ink);
   path('M-24 51 Q-45 58 -49 91 L-37 93 L-52 142 Q-14 136 1 117 Q33 144 53 143 L40 101 Q70 91 50 62 L23 51Z',russet,ink);
   path('M-33 56 L-55 69 L-64 109 Q-33 111 -19 78 M30 55 Q60 60 64 99 L36 112 L14 76',gold,ink);
   path('M-25 57 Q-22 93 31 111 L35 88 Q9 84 -9 50Z',silk,ink);
   for(let j=0;j<7;j++)for(let k=0;k<4;k++)oval(-27+j*8,88+k*6,3.3,2.4,(k+j)%2?gold:jade);
   rect(-33,109,68,6,ink);oval(1,111,9,7,gold);
   oval(0,34,21,25,silk);oval(-13,30,4,1.6,ink);oval(4,30,4,1.6,ink);
   path('M-23 15 Q-16 -5 -6 9 Q0 -12 11 6 Q26 0 26 19 L15 23 L-13 20Z',russet,ink);
   path('M-21 39 Q-7 53 17 38 Q24 62 4 73 L-2 64 L-8 75 Q-24 58 -21 39Z',ink);
   for(let t=0;t<7;t++)oval(-22+t*7,16,2.7,2.8,gold);
   for(let j=0;j<16;j++){
    let x=rnd()*181-89,y=rnd()*162;
    if(Math.abs(x)<48)continue;
    path('M'+x+' '+y+'q-9 -7 -11 2t14 5q12 -8 18 3',null,gold,1.35);
   }
   a.restore();
  }
  for(let t=0;t<(i<3?3100:12900);t++){
   let x=rnd()*512,y=192*rnd();
   a.globalAlpha=rnd()*(i<3?.14:.47);
   rect(x,y,1+rnd()*(i<3?6:8),.6+rnd()*(i<3?1:3),rnd()<.68?'#dcc7a3':'#4c3020');
  }
  a.restore();
 }
 return a.getImageData(0,0,512,7*192).data;
}
