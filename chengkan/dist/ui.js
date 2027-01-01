'use strict';
const $=id=>document.getElementById(id), world=$('world'), ctx=world.getContext('2d',{alpha:false});
const fmt=n=>n.toLocaleString('en-US'),clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
let worker,meta,current,index=0,quality=0,fps=0,showStats=false,ready=false,busy=false,dirty=true,serial=0;
let ticks=[],qualityNames=['自适应','高精度','轻量'],keys=new Set(),mouse=null,motionAt=-99999,drawAt=0,now=performance.now(),then=now;
let command=reset(),joy=[0,0],notice;
function reset(){return {jump:null,toggle:false,f:0,s:0,r:0,dx:0,dy:0,zoom:0}}
function inform(text,delay=1600){$('status').textContent=text;clearTimeout(notice);notice=setTimeout(()=>$('status').textContent='',delay)}
function wake(){dirty=true}
function error(msg){$('loader').hidden=false;$('loading').textContent='载入失败 · '+msg;console.error(msg)}
function choose(i){
 index=i;serial++;command=reset();command.jump=i;keys.clear();motionAt=-9999;wake();
 if($('guide').open)$('guide').close();
}
function mode(flag){
 if(!current||current.camera.fly===flag)return;
 command.toggle=true;serial++;wake();
}
function updateButtons(c){
 $('siteName').textContent=place(c);
 $('walking').setAttribute('aria-pressed',!c.fly);$('flying').setAttribute('aria-pressed',c.fly);
 $('up').hidden=$('down').hidden=$('elevate').hidden=!c.fly;
 for(const b of $('nav').children)b.classList.toggle('active',b.textContent===place(c));
}
function place({x,z,y}){
 if(y>=61)return '呈坎全景';
 if(y>18&&x<-6&&x>-80&&z>8&&z<79)return '祠堂鸟瞰';
 if(x<-26&&x>-68&&z>-11&&z<78){
  if(y>18)return '祠堂鸟瞰';
  return z>51?'宝纶阁':z>33?'享堂':z>17?'桂花庭':'罗东舒祠'
 }
 if(x>57&&x<78&&z< -59)return '长春社';
 if(x>=78&&x<94&&z< -63)return '晒秋场';
 if(x>47&&z< -9&&z> -62)return Math.abs(x-72)<1.6?'石拱桥':'永兴湖';
 if(Math.abs(x-10)<6.5&&z>-17&&z< -6.7)return '环秀桥';
 if(z>80)return '河畔';
 if(z>7&&z<17)return '钟英街';
 if(z> -18&&z< -6)return '水圳';
 return '呈坎村巷';
}
function goQuality(){
 quality=(quality+1)%3;serial++;ticks=[];fps=0;wake();
 $('quality').querySelector('b').textContent=qualityNames[quality];
 inform(['自适应 · 移动时简化，静止后恢复','高精度 · 保留完整瓦面','轻量 · 简化瓦面与远景'][quality]);
}
function hud(){
 showStats=!showStats;$('metrics').hidden=!showStats;
 $('hud').setAttribute('aria-pressed',showStats);
 if(showStats){ticks=[];fps=0;updateMetrics()}
 wake();
}
function rows(d){
 const [all,b,t,groups,hits,owners,visibleB]=d.stats,c=d.camera,l=meta.inventory;
 return [
  ['主画面提交',fmt(all)],['其中宝纶阁',fmt(b)],['最终有像素的面',fmt(owners)],
  ['宝纶阁独立网格',fmt(l[1][0])],['祠堂合计',fmt(l[1][0]+l[2][0])],['全场景网格',fmt(l[0][0])],
  ['倒影另计',fmt(d.reflection)],['静态阴影另计',fmt(meta.shadow)],
  ['相机 X / Y / Z',[c.x,c.y,c.z].map(u=>u.toFixed(1)).join(' / ')],['朝向 / 俯仰',[c.yaw,c.pitch].map(a=>Math.round(a*180/Math.PI)+'°').join(' / ')]
 ];
}
function updateMetrics(){
 if(!current||!showStats)return;
 let s=current;const lines=rows(s);
 $('metrics').innerHTML='<strong>三角面统计<span>'+(fps?fps.toFixed(1):'…')+' FPS</span></strong>'+
 lines.map(([name,v],i)=>([3,6,8].includes(i)?'<hr>':'')+'<div>'+name+'<b>'+v+'</b></div>').join('')+
 '<small>'+[s.full?'高精度':'轻量',s.w+' × '+s.h,'CPU · WASM'].join('　')+'</small>';
}
function photo(){
 if(!current)return;
 const out=document.createElement('canvas');out.width=world.width;out.height=world.height;
 const g=out.getContext('2d');g.drawImage(world,0,0);
 if(showStats){
  g.save();const k=Math.min(1.35,out.height/506,out.width/720);g.scale(k,k);
  const x=out.width/k-320;
  g.fillStyle='rgba(9,26,23,.91)';g.beginPath();g.roundRect(x,20,300,344,15);g.fill();
  g.fillStyle='#ffe0ae';g.font='bold 17px sans-serif';g.fillText('呈坎 · '+place(current.camera),x+17,53);
  g.textAlign='right';g.fillText((fps?fps.toFixed(1):'…')+' FPS',x+281,53);
  g.font='15px sans-serif';g.fillStyle='#fff';
  rows(current).forEach(([name,v],i)=>{g.textAlign='left';g.fillText(name,x+17,84+25*i);g.textAlign='right';g.fillText(v,x+281,84+25*i)});
  g.fillStyle='#ceded4';g.font='14px sans-serif';g.fillText((current.full?'高精度':'轻量')+'　'+out.width+' × '+out.height+'　CPU · WASM',x+281,343);g.restore();
 }
 out.toBlob(b=>{if(!b)return inform('无法保存画面');const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='呈坎-'+place(current.camera)+(showStats?'-统计':'')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);inform('已导出当前画面')});
}
function map(){
 if(!meta||!current)return;
 const a=$('map').getContext('2d');a.fillStyle='#eae3ca';a.fillRect(0,0,870,445);
 const x=z=>430+3.49*z,y=x=>224+1.765*x;
 a.lineWidth=15;a.strokeStyle='#729b92';
 for(const river of [-12,93]){
  a.beginPath();for(let i=-130;i<=130;i++)a.lineTo(x(river+Math.sin(i*.074+.72)*1.7),y(i));a.stroke();
 }
 a.fillStyle=a.strokeStyle;a.beginPath();a.ellipse(x(-36),y(78),83,61,.06,0,7);a.fill();
 const b=meta.geography;a.fillStyle='#898773';
 for(let i=0;i<b.length;i+=6){
  if(b[i+2]+b[i+3]<.83)continue;
  a.save();a.translate(x(b[i+1]),y(b[i]));a.rotate(-Math.atan2(b[i+5],b[i+4]));
  a.fillRect(-3.49*b[i+3],-1.765*b[i+2],b[i+3]*6.98,b[i+2]*3.53);a.restore();
 }
 a.fillStyle='#514c3c';a.font='bold 21px serif';a.fillText('北',30,42);
 for(const [i,label] of [[2,'钟英街'],[5,'罗东舒祠'],[0,'永兴湖'],[7,'长春社']]){
  let px=x(views[i][3]),py=y(views[i][1]);a.fillStyle='#f5f0dc';a.fillRect(px-55,py-17,110,33);a.textAlign='center';a.fillStyle='#423d30';a.fillText(label,px,py+7);
 }
 const c=current.camera;a.fillStyle='#be3727';a.strokeStyle='#fff';a.lineWidth=3;
 a.beginPath();a.arc(x(c.z),y(c.x),10,0,7);a.fill();a.stroke();a.textAlign='start';
}
function modal(id){
 const box=$(id);if(box.open){box.close();return}
 if(document.pointerLockElement)document.exitPointerLock();
 if(id==='guide')map();keys.clear();box.showModal();
}
for(let i=0;i<views.length;i++){
 const b=document.createElement('button');b.innerHTML='<small>'+(i+1)+'</small>'+views[i][0];b.onclick=()=>choose(i);$('stops').appendChild(b);
 if(i<=5){const v=document.createElement('button');v.textContent=views[i][0];v.onclick=()=>choose(i);$('nav').appendChild(v)}
}
$('walking').onclick=()=>mode(false);$('flying').onclick=()=>mode(true);$('hud').onclick=hud;
$('more').onclick=()=>modal('guide');$('help').onclick=()=>modal('about');$('photo').onclick=photo;$('quality').onclick=goQuality;
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{inform('当前浏览器不支持全屏')}};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.parentElement.close());
function closed(){return !$('guide').open&&!$('about').open}
function gather(time){
 const dt=clamp((time-then)*.001,0,.088);then=time;
 if(!closed())return;
 const held=(a,b)=>+(keys.has(a)||keys.has(b));
 let f=held('w','arrowup')-held('s','arrowdown')-joy[1],s=held('d','arrowright')-held('a','arrowleft')+joy[0],r=held('e',' ')-held('q','control');
 if(!f&&!s&&!r)return;
 const step=dt*(keys.has('shift')?2.58:1)/Math.max(1,Math.hypot(f,s));
 command.f+=step*f;command.s+=step*s;command.r+=step*r;motionAt=time;wake();
}
const shortcuts={h:hud,p:photo,g:goQuality,f:()=>mode(!current?.camera.fly),v:()=>document.body.classList.toggle('clean'),m:()=>modal('guide'),i:()=>modal('about'),'?':()=>modal('about')};
addEventListener('keydown',ev=>{
 if(ev.ctrlKey||ev.metaKey||ev.altKey||!ready)return;
 const k=ev.key.toLowerCase();
 if(!closed()){if(!ev.repeat&&['m','i','?'].includes(k))document.querySelector('dialog[open]')?.close();return}
 if(ev.repeat)return;
 if(shortcuts[k]){ev.preventDefault();shortcuts[k]();return}
 if(/^[1-9]$/.test(k)){choose(+k-1);return}
 if(['w','s','a','d','q','e','arrowup','arrowdown','arrowleft','arrowright','shift',' '].includes(k)){
  ev.preventDefault();gather(performance.now());keys.add(k);
 }
});
addEventListener('keyup',ev=>{gather(performance.now());keys.delete(ev.key.toLowerCase())});
addEventListener('blur',()=>{keys.clear();joy=[0,0];mouse=null});
addEventListener('resize',()=>{serial++;wake()});
world.onpointerdown=e=>{world.focus();world.setPointerCapture(e.pointerId);mouse=[e.clientX,e.clientY]};
world.onpointerup=world.onpointercancel=()=>mouse=null;
world.onpointermove=e=>{
 if(document.pointerLockElement===world){command.dx+=e.movementX*.0025;command.dy-=e.movementY*.0025}
 else if(mouse){command.dx+=(e.clientX-mouse[0])*.0032;command.dy-=(e.clientY-mouse[1])*.0032;mouse=[e.clientX,e.clientY]}
 else return;
 motionAt=performance.now();wake();
};
world.ondblclick=async()=>{try{await world.requestPointerLock()}catch{inform('可按住鼠标拖动转向')}};
world.onwheel=e=>{e.preventDefault();command.zoom+=Math.sign(e.deltaY)*.064;motionAt=performance.now();wake()};
let touch=null;
$('stick').onpointerdown=e=>{touch=e.pointerId;e.currentTarget.setPointerCapture(touch);$('stick').onpointermove(e)};
$('stick').onpointermove=e=>{
 if(touch!==e.pointerId)return;
 const p=$('stick').getBoundingClientRect(),a=e.clientX-p.left-p.width/2,b=e.clientY-p.top-p.height/2,r=Math.max(39,Math.hypot(a,b));joy=[a/r,b/r];
 $('stick').firstElementChild.style.transform='translate('+joy[0]*34+'px,'+joy[1]*34+'px)';
};
$('stick').onlostpointercapture=()=>{touch=null;joy=[0,0];$('stick').firstElementChild.style.transform=''};
for(const [id,k] of [['up','e'],['down','q']]){
 $(id).onpointerdown=e=>{keys.add(k);e.currentTarget.setPointerCapture(e.pointerId)};
 $(id).onlostpointercapture=()=>keys.delete(k);
}
function loop(t){
 requestAnimationFrame(loop);gather(t);if(!ready||busy||document.hidden||!closed())return;
 const moving=t-motionAt<245;
 const full=quality===1||(quality===0&&!moving);
 if(!dirty&&current&&current.full===full&&!showStats&&(!current.reflection||t-drawAt<165))return;
 const max=full?1232:quality===2?654:554;
 const factor=Math.min(max/Math.max(innerWidth,innerHeight),devicePixelRatio,1.35);
 const w=Math.max(96,Math.round(innerWidth*factor)),h=Math.max(96,Math.round(innerHeight*factor));
 busy=true;dirty=false;drawAt=t;
 worker.postMessage({...command,w,h,full,time:t/1000,serial});command=reset();
}
function receive({data:d}){
 if(d.error)return error(d.error);
 if(d.ready){meta=d;ready=true;$('loading').textContent='正在绘制永兴湖';return}
 busy=false;
 if(d.serial!==serial)return;
 const t=performance.now();
 if(!current||current.full!==d.full||current.serial!==d.serial||t-ticks.at(-1)>1900){ticks=[];fps=0}
 ticks.push(t);while(ticks.length>2&&ticks[1]<t-3500)ticks.shift();
 if(ticks.length>=2)fps=(ticks.length-1)*1000/(t-ticks[0]);
 current=d;
 if(world.width!==d.w||world.height!==d.h){world.width=d.w;world.height=d.h}
 ctx.putImageData(new ImageData(d.frame,d.w,d.h),0,0);
 $('loader').hidden=true;updateButtons(d.camera);updateMetrics();
 if(d.moved>.6)inform('已在附近通路落地');
}
try{
 const binary=Uint8Array.from(atob(WASM),c=>c.charCodeAt(0)),art=atlas();
 const url=URL.createObjectURL(new Blob(['('+runThread.toString()+')()'],{type:'text/javascript'}));
 worker=new Worker(url);worker.onmessage=receive;worker.onerror=e=>error(e.message);
 worker.postMessage({initialize:true,marks:views,binary,atlas:art},[binary.buffer,art.buffer]);requestAnimationFrame(loop);
}catch(e){error(e.message)}
