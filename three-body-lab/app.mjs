import{H,presets,initial,step,energy,shift}from './physics.mjs';
const $=s=>document.querySelector(s), c=$('canvas'),ctx=c.getContext('2d'),colors=['#84e9ed','#ffb77e','#c2a4ff'],labels=['A','B','C'];
let key='eight',seed=initial(key),b,ghost,t=0,e0=0,n=0,trail,ghostTrail,selected=0,drag=null,running=false,acc=0,last,w=1,h=1,scale=1,center={x:0,y:0},marks=0;
const clone=a=>a.map(p=>({...p}));
const zoom=()=>Number($('#zoom').value),delta=()=>10**Number($('#delta').value);
function status(){ $('#run').textContent=running?'暂停':'播放';$('#status').textContent=drag?'调整初值':running?'运行中':'暂停';}
function restart(){
 b=clone(seed);ghost=$('#compare').checked?clone(seed):null;if(ghost)shift(ghost,delta());
 t=0;acc=0;n=0;e0=energy(b);trail=b.map(p=>[{...p}]);ghostTrail=ghost?.map(p=>[{...p}]);status();metrics();draw();
}
function select(i){
 selected=i;document.querySelectorAll('#selectBody button').forEach((el,j)=>el.setAttribute('aria-pressed',j===i));
 const p=seed[i];document.querySelectorAll('#fields input').forEach(el=>el.value=Number(p[el.name].toFixed(5)));
}
function setPreset(k){key=k;seed=initial(k);drag=null;center={x:0,y:0};$('#zoom').value='1';$('#zoom').oninput();running=false;
 document.querySelectorAll('[data-preset]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.preset===k));$('#hint').textContent=presets[k].hint;$('#editMessage').textContent='';select(0);restart();}
function xy(p){return [w/2+(p.x-center.x)*scale,h/2-(p.y-center.y)*scale];}
function resize(){const r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width||1;h=r.height||1;c.width=Math.round(w*d);c.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);draw();}
function draw(){
 if(!b)return;
 scale=Math.min(w,h)/4.75*zoom();ctx.clearRect(0,0,w,h);
 ctx.fillStyle='#b6ccff40';for(let i=1;i<100;i++){const x=(i*173.17)%w,y=(i*73.73)%h;ctx.fillRect(x,y,i%11?1:2,i%11?1:2);}
 const [ox,oy]=xy({x:0,y:0});ctx.strokeStyle='#293a53';ctx.beginPath();ctx.moveTo(ox,0);ctx.lineTo(ox,h);ctx.moveTo(0,oy);ctx.lineTo(w,oy);ctx.stroke();
 const paths=(tr,g)=>tr.forEach((points,i)=>{ctx.strokeStyle=colors[i];ctx.globalAlpha=g?.62:.84;ctx.lineWidth=g?1:1.6;ctx.setLineDash(g?[5,5]:[]);ctx.beginPath();points.forEach((p,j)=>{const [x,y]=xy(p);if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;});
 paths(trail,false);if(ghost)paths(ghostTrail,true);
 if(!running){b.forEach((p,i)=>{if(!p.vx&&!p.vy)return;const [x,y]=xy(p),dx=p.vx*scale*.30,dy=-p.vy*scale*.30,a=Math.atan2(dy,dx);ctx.strokeStyle=colors[i]+'a0';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);ctx.lineTo(x+dx-6*Math.cos(a-.5),y+dy-6*Math.sin(a-.5));ctx.moveTo(x+dx,y+dy);ctx.lineTo(x+dx-6*Math.cos(a+.5),y+dy-6*Math.sin(a+.5));ctx.stroke();});}
 const dots=(arr,g)=>arr.forEach((p,i)=>{const [x,y]=xy(p),r=6+Math.sqrt(p.m)*2;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.strokeStyle=colors[i];ctx.fillStyle=colors[i];if(g){ctx.setLineDash([2,3]);ctx.stroke();ctx.setLineDash([]);return;}ctx.shadowColor=colors[i];ctx.shadowBlur=14;ctx.fill();ctx.shadowBlur=0;if(i===selected){ctx.beginPath();ctx.arc(x,y,r+4,0,2*Math.PI);ctx.stroke();}ctx.font='bold 11px system-ui';ctx.fillText(labels[i],x+r+5,y+4);});
 if(ghost)dots(ghost,true);dots(b,false);
}
function metrics(){
 $('#time').value=t.toFixed(2);
 const d=100*Math.abs(energy(b)-e0)/Math.max(1e-9,Math.abs(e0));$('#drift').value=(d>1000?d.toExponential(1):d.toFixed(3))+'%';
 $('#gap').value=ghost?Math.max(...b.map((p,i)=>Math.hypot(p.x-ghost[i].x,p.y-ghost[i].y))).toFixed(4):'未开启';
}
function append(a,tr){a.forEach((p,i)=>{tr[i].push({x:p.x,y:p.y});if(tr[i].length>1000)tr[i].shift();});}
function animate(now){
 const elapsed=Math.min(.06,(now-(last??now))/1000);last=now;
 if(running){acc+=elapsed*Number($('#speed').value);while(acc>=H){step(b);if(ghost)step(ghost);acc-=H;n++;t=n*H;if(n%5===0){append(b,trail);if(ghost)append(ghost,ghostTrail);}}
 if(++marks%6===0)metrics();draw();}requestAnimationFrame(animate);
}
for(const [i,label]of labels.entries()){const el=document.createElement('button');el.textContent=label;el.style.color=colors[i];el.onclick=()=>select(i);$('#selectBody').append(el);}
for(const [name,label,min,max]of [['x','位置 X',-20,20],['y','位置 Y',-20,20],['vx','速度 Vx',-10,10],['vy','速度 Vy',-10,10],['m','质量',.1,12]]){const el=document.createElement('label');el.textContent=label;const inp=document.createElement('input');Object.assign(inp,{type:'number',name,min,max,step:'any',required:true});el.append(inp);$('#fields').append(el);}
$('#apply').onclick=()=>{const es=[...document.querySelectorAll('#fields input')],bad=es.find(el=>!el.checkValidity());if(bad){bad.reportValidity();return;}for(const el of es)seed[selected][el.name]=el.valueAsNumber;running=false;restart();$('#editMessage').textContent='已从修改后的初值重启';};
$('#run').onclick=()=>{running=!running;last=performance.now();metrics();status();draw();};
$('#reset').onclick=()=>setPreset(key);
$('#speed').oninput=()=>$('#speedValue').value=Number($('#speed').value)+'×';
$('#zoom').oninput=()=>{$('#zoomValue').value=zoom()+'×';draw();};
$('#home').onclick=()=>{center={x:0,y:0};$('#zoom').value='1';$('#zoom').oninput();};
$('#compare').onchange=()=>{restart();};
$('#delta').oninput=()=>{$('#deltaValue').value=delta().toPrecision(2);if($('#compare').checked)restart();};
document.querySelectorAll('[data-preset]').forEach(el=>el.onclick=()=>setPreset(el.dataset.preset));
function mouse(e){const r=c.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
c.onpointerdown=e=>{if(!e.isPrimary||e.button!==0||drag)return;const [x,y]=mouse(e);const hits=b.map((p,i)=>{const [a,z]=xy(p);return {i,d:Math.hypot(a-x,z-y)};}).sort((a,b)=>a.d-b.d);const hit=hits[0];if(hit.d>24)return;
 const [sx,sy]=xy(b[hit.i]);drag={id:e.pointerId,i:hit.i,x,y,dx:sx-x,dy:sy-y,moved:false};c.setPointerCapture(e.pointerId);running=false;select(hit.i);metrics();status();draw();};
c.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const [x,y]=mouse(e);if(!drag.moved&&Math.hypot(x-drag.x,y-drag.y)<3)return;drag.moved=true;
 b[drag.i].x=Math.max(-20,Math.min(20,(x+drag.dx-w/2)/scale+center.x));b[drag.i].y=Math.max(-20,Math.min(20,(h/2-y-drag.dy)/scale+center.y));draw();};
function end(e){if(drag?.id!==e.pointerId)return;const {moved,i}=drag;drag=null;if(moved){const {x,y}=b[i];seed[i]={...seed[i],x,y};select(i);restart();$('#editMessage').textContent='已从拖动后的位置重启';}else{status();draw();}}
c.onpointerup=end;c.onpointercancel=end;c.onlostpointercapture=end;
setPreset(key);new ResizeObserver(resize).observe(c);resize();requestAnimationFrame(animate);
