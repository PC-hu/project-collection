import {W,H,CELL,RADIUS,rooms,furniture,targets,idx,valid,coverage,Sim} from './nav.mjs';
const $=s=>document.querySelector(s), world=$('#world'),mapCanvas=$('#map'),sim=new Sim();
let obstacleMode=false,manual=null,last=0,carry=0;
const ctxs=[world.getContext('2d'),mapCanvas.getContext('2d')],sx=world.width/W,sy=world.height/H;
function square(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x*sx,y*sy,w*sx,h*sy)}
function line(c,points,col,width=2,dash=[]){if(points.length<2)return;c.beginPath();c.strokeStyle=col;c.lineWidth=width;c.setLineDash(dash);points.forEach((p,i)=>i?c.lineTo(p.x*sx,p.y*sy):c.moveTo(p.x*sx,p.y*sy));c.stroke();c.setLineDash([])}
function label(c,t,x,y,col='#607e81',size=14){c.fillStyle=col;c.font=size+'px system-ui';c.textAlign='center';c.fillText(t,x*sx,y*sy)}
function renderMap(c,truth){c.clearRect(0,0,c.canvas.width,c.canvas.height);const data=truth?sim.truth:sim.map;
 square(c,0,0,W,H,'#101b26');
 if(truth){for(const [t,x,y,w,h]of rooms)square(c,x,y,w,h,'#243845');}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=data[idx(x,y)];
 if(v===1)square(c,x,y,1,1,truth?'#56616b':'#405265');
 else if(v===0&&!truth)square(c,x,y,1,1,'#b0ccc9');
 }
 if(truth){for(const [t,x,y,w,h]of furniture){square(c,x+.08,y+.08,w-.16,h-.16,'#786d5a');label(c,t,x+w/2,y+h/2+.24,'#f2e6ca',13)}for(const[t,x,y,w,h]of rooms)label(c,t,x+w/2,y+h-1,'#9cbabd',16)}
 else for(let i=0;i<sim.rays.length;i+=3){const r=sim.rays[i];if(r.hit){const x=sim.pose.x+Math.cos(r.a)*r.d,y=sim.pose.y+Math.sin(r.a)*r.d;square(c,x-.11,y-.11,.22,.22,'#ffa181')}}
 const p=sim.pose;
 if($('#rays').checked){for(let i=0;i<sim.rays.length;i+=truth?3:8){const r=sim.rays[i];const q={x:p.x+Math.cos(r.a)*r.d,y:p.y+Math.sin(r.a)*r.d};line(c,[p,q],truth?'#6ec9ac60':'#367f7555',1);if(r.hit&&truth)square(c,q.x-.08,q.y-.08,.16,.16,'#f4a06c')}}
 line(c,sim.trail,'#479f9d',3);line(c,[p,...sim.path],'#f7d97a',3,[8,5]);
 if(sim.goal){const x=sim.goal.x+.5,y=sim.goal.y+.5;c.strokeStyle='#f7d97a';c.lineWidth=3;c.beginPath();c.arc(x*sx,y*sy,8,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo((x-.7)*sx,y*sy);c.lineTo((x+.7)*sx,y*sy);c.moveTo(x*sx,(y-.7)*sy);c.lineTo(x*sx,(y+.7)*sy);c.stroke()}
 const radius=RADIUS/CELL*sx;c.save();c.translate(p.x*sx,p.y*sy);c.rotate(p.a);c.fillStyle='#8ff1ce';c.strokeStyle='#0d413c';c.lineWidth=3;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();c.stroke();c.fillStyle='#163e3b';c.fillRect(-radius*.55,-radius-.2,radius*.9,4);c.fillRect(-radius*.55,radius-3,radius*.9,4);c.beginPath();c.moveTo(radius*.7,0);c.lineTo(-radius*.15,-radius*.36);c.lineTo(-radius*.15,radius*.36);c.closePath();c.fill();c.restore();
}
function draw(){renderMap(ctxs[0],$('#truth').checked);renderMap(ctxs[1],false);$('#coverage').textContent=Math.round(100*coverage(sim.truth,sim.map))+'%';$('#distance').textContent=sim.distance.toFixed(1)+' m';$('#elapsed').textContent=Math.floor(sim.elapsed)+' s';$('#blocked').textContent=sim.blocked;$('#status').textContent=sim.paused?'已暂停 · '+sim.status:sim.status;$('#goal').textContent=sim.goalName;}
function loop(t){if(!last)last=t;const delta=Math.min(.15,(t-last)/1000);last=t;if(!sim.paused){carry+=delta*Number($('#speed').value);let steps=0;while(carry>=.08&&steps++<45){sim.tick(.08,manual);carry-=.08}}draw();requestAnimationFrame(loop)}
function reset(){sim.reset();sim.sensor(sim.kind,Number($('#range').value));$('#pause').textContent='暂停';manual=null;carry=0;draw()}
document.querySelectorAll('[data-sensor]').forEach(b=>b.onclick=()=>{const kind=b.dataset.sensor;document.querySelectorAll('[data-sensor]').forEach(v=>v.classList.toggle('active',v===b));$('#range').value=kind==='lidar'?5:3;$('#range-value').textContent=Number($('#range').value).toFixed(1)+' m';$('#sensor-tag').textContent=kind==='lidar'?'LIDAR 360°':'DEPTH 80°';sim.sensor(kind,Number($('#range').value));reset()});
$('#explore').onclick=()=>{sim.explore();$('#pause').textContent='暂停'};$('#pause').onclick=()=>{sim.paused=!sim.paused;$('#pause').textContent=sim.paused?'继续':'暂停'};$('#reset').onclick=reset;
$('#speed').oninput=()=>$('#speed-value').textContent=$('#speed').value+'×';
$('#range').oninput=()=>{$('#range-value').textContent=Number($('#range').value).toFixed(1)+' m';sim.sensor(sim.kind,Number($('#range').value))};
$('#obstacle').onclick=()=>{obstacleMode=!obstacleMode;$('#obstacle').classList.toggle('active',obstacleMode);$('#hint').textContent=obstacleMode?'点击空地放置 0.4 × 0.4 m 障碍物。再次点击按钮退出。':'点击地面指定目的地；开启障碍模式后可摆放障碍物。'};
$('#targets').innerHTML=targets.map(([n,x,y])=>'<button data-x="'+x+'" data-y="'+y+'">'+n+'</button>').join('');
$('#targets').onclick=e=>{const b=e.target.closest('button');if(!b)return;sim.go(Number(b.dataset.x),Number(b.dataset.y),b.textContent);$('#pause').textContent='暂停'};
world.onclick=e=>{const r=world.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*W),y=Math.floor((e.clientY-r.top)/r.height*H);if(obstacleMode)sim.obstacle(x,y);else{sim.go(x,y);$('#pause').textContent='暂停'}world.focus()};
const keys={'ArrowUp':-Math.PI/2,'w':-Math.PI/2,'ArrowRight':0,'d':0,'ArrowDown':Math.PI/2,'s':Math.PI/2,'ArrowLeft':Math.PI,'a':Math.PI};world.onkeydown=e=>{if(e.key in keys){e.preventDefault();manual=keys[e.key];sim.paused=false;$('#pause').textContent='暂停'}};world.onkeyup=e=>{if(e.key in keys){manual=null}};world.onblur=()=>manual=null;
requestAnimationFrame(loop);
