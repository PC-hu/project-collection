export const W=60,H=42, CELL=.2, RADIUS=.27;
export const start={x:30.5,y:35.5};
export const targets=[['充电桩',30,35],['客厅',30,10],['卧室',14,9],['书房',12,32],['厨房',49,11],['卫生间',48,33]];
export const rooms=[['卧室',3,3,19,17],['书房',3,23,19,17],['客厅 / 走廊',24,3,12,37],['厨房',40,3,17,17],['卫生间',40,23,17,17]];
export const furniture=[['床',3,3,8,10],['衣柜',16,3,4,8],['书桌',3,24,7,3],['书柜',3,33,3,6],['沙发',25,3,4,8],['茶几',30,5,4,4],['餐桌',43,4,7,5],['橱柜',55,3,3,13],['浴缸',53,24,5,8],['洗手台',41,25,5,3]];
export const idx=(x,y)=>x+y*W, valid=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const rect=(a,x,y,w,h)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(valid(i,j))a[idx(i,j)]=1};
export function house(){const a=new Int8Array(W*H);rect(a,0,0,W,1);rect(a,0,H-1,W,1);rect(a,0,0,1,H);rect(a,W-1,0,1,H);
for(let y=1;y<H-1;y++){if(!((y>=12&&y<=17)||(y>=29&&y<=34)))a[idx(22,y)]=1;if(!((y>=12&&y<=17)||(y>=29&&y<=34)))a[idx(38,y)]=1}
rect(a,1,21,22,1);rect(a,38,21,21,1);for(const [,x,y,w,h]of furniture)rect(a,x,y,w,h);return a}
export const blank=()=>new Int8Array(W*H).fill(-1);
export function clear(a,x,y,unknown=false){if(!valid(x,y)||a[idx(x,y)]!==0)return false;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!valid(x+dx,y+dy))return false;const v=a[idx(x+dx,y+dy)];if(v===1||(!unknown&&v===-1))return false;}return true;}
export function bodyClear(a,x,y){const r=RADIUS/CELL;for(let j=Math.floor(y-r);j<=Math.floor(y+r);j++)for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++){if(!valid(i,j))return false;if(a[idx(i,j)]===1){const dx=Math.max(i-x,0,x-i-1),dy=Math.max(j-y,0,y-j-1);if(dx*dx+dy*dy<r*r)return false}}return true}
export const angleDiff=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
export function scan(truth,map,pose,kind,rangeM){const fov=kind==='lidar'?Math.PI*2:Math.PI*80/180, count=kind==='lidar'?180:81, range=rangeM/CELL;const rays=[];
for(let n=0;n<count;n++){const a=pose.a-fov/2+fov*n/(count-1);let end=0,hit=false;for(let d=0;d<=range;d+=.25){let x=Math.floor(pose.x+Math.cos(a)*d),y=Math.floor(pose.y+Math.sin(a)*d);if(!valid(x,y)){end=d;break}const i=idx(x,y);end=d;map[i]=truth[i];if(truth[i]===1){hit=true;break}}rays.push({a,d:end,hit})}return rays;}
export function distances(map,sx,sy){const parent=new Int32Array(W*H).fill(-1),dist=new Int32Array(W*H).fill(-1),q=[];if(!valid(sx,sy))return{q,parent,dist};const root=idx(sx,sy);dist[root]=0;q.push(root);
for(let k=0;k<q.length;k++){const p=q[k],x=p%W,y=Math.floor(p/W);for(const[dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const u=x+dx,v=y+dy;if(!valid(u,v))continue;const i=idx(u,v);if(dist[i]!==-1||!clear(map,u,v,true))continue;dist[i]=dist[p]+1;parent[i]=p;q.push(i)}}return{q,parent,dist}}
export function route(tree,tx,ty){if(!valid(tx,ty))return null;let i=idx(tx,ty);if(tree.dist[i]===-1)return null;const out=[];while(tree.parent[i]!==-1){out.push({x:i%W+.5,y:Math.floor(i/W)+.5});i=tree.parent[i]}return out.reverse()}
export function frontier(map,tree,goal){let best=-Infinity,choice=null;for(const i of tree.q){let x=i%W,y=Math.floor(i/W);if(tree.dist[i]<2)continue;let gain=0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(valid(x+dx,y+dy)&&map[idx(x+dx,y+dy)]===-1)gain++;if(!gain)continue;const score=gain*1.8-tree.dist[i]*.26-(goal?Math.hypot(x-goal.x,y-goal.y)*.55:0);if(score>best){best=score;choice={x,y}}}return choice}
export function coverage(truth,map){let all=0,known=0;for(let i=0;i<truth.length;i++)if(truth[i]===0){all++;if(map[i]===0)known++}return known/all;}
function visibleUnknown(map,x,y,u,v){const n=Math.ceil(Math.hypot(u-x,v-y)*3);for(let k=1;k<n;k++){const a=Math.floor(x+.5+(u-x)*k/n),b=Math.floor(y+.5+(v-y)*k/n);if(map[idx(a,b)]===1)return false;}return true;}
export class Sim{
 constructor(){this.kind='lidar';this.range=5;this.reset()}
 reset(){this.truth=house();this.map=blank();this.pose={...start,a:-Math.PI/2};this.goal=null;this.goalName='无目标';this.mode='idle';this.paused=false;this.path=[];this.trail=[{...start}];this.elapsed=0;this.distance=0;this.blocked=0;this.visits=new Map;this.spin=0;this.stalePlans=0;this.lastKnown=0;this.cycle=0;this.status='准备探索';this.rays=[];this.rescan()}
 rescan(){this.rays=scan(this.truth,this.map,this.pose,this.kind,this.range)}
 sensor(kind,range){this.kind=kind;this.range=range;this.rescan();this.path=[]}
 explore(){this.goal=null;this.goalName='全屋探索';this.mode='explore';this.paused=false;this.path=[];this.visits.clear();this.spin=0;this.stalePlans=0;this.lastKnown=0;this.status='正在探索'}
 go(x,y,name='自选位置'){if(!valid(x,y)||this.map[idx(x,y)]===1){this.status='目标是已知障碍，另选位置';return false}this.goal={x,y};this.goalName=name;this.mode='go';this.paused=false;this.path=[];this.visits.clear();this.spin=0;this.stalePlans=0;this.lastKnown=0;this.status='正在寻找路线';return true}
 obstacle(x,y){if(!valid(x,y)||x===0||y===0||x===W-1||y===H-1||this.truth[idx(x,y)]===1)return false;if(Math.hypot(x+.5-this.pose.x,y+.5-this.pose.y)<4)return false;rect(this.truth,x,y,2,2);this.status='新增障碍，等待下一次扫描';this.rescan();return true}
 plan(){let x=Math.floor(this.pose.x),y=Math.floor(this.pose.y);if(this.goal&&x===this.goal.x&&y===this.goal.y){this.mode='idle';this.status='已到达 '+this.goalName;this.path=[];return}
 const tree=distances(this.map,x,y);
 const known=this.map.reduce((n,b)=>n+(b!==-1),0);if(known>this.lastKnown){this.stalePlans=0;this.lastKnown=known}else this.stalePlans++;
 if(this.goal){const r=route(tree,this.goal.x,this.goal.y);if(r?.length){this.path=r;this.status='前往 '+this.goalName;return}}
 let best=-Infinity,pick=null;
 for(const i of tree.q){let u=i%W,v=Math.floor(i/W);if(tree.dist[i]<2||(this.visits.get(i)||0)>=2)continue;let gain=0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(valid(u+dx,v+dy)&&this.map[idx(u+dx,v+dy)]===-1&&visibleUnknown(this.map,u,v,u+dx,v+dy))gain++;if(!gain)continue;const s=gain*1.8-tree.dist[i]*.26-(this.goal?Math.hypot(u-this.goal.x,v-this.goal.y)*.65:0)-(this.visits.get(i)||0)*45;if(s>best&&s>-65){best=s;pick={x:u,y:v}}}
 if(pick&&this.stalePlans<9){const i=idx(pick.x,pick.y);this.visits.set(i,(this.visits.get(i)||0)+1);this.path=route(tree,pick.x,pick.y)||[];this.status=this.goal?'探索通往 '+this.goalName+' 的路径':'探索未知区域';this.spin=0;return}
 if(this.kind==='camera'&&this.spin<Math.PI*2){this.spin+=.2;this.pose.a+=.2;this.rescan();this.status='转动扫描未知区域';return}
 this.mode='idle';this.status=this.goal?'未找到通路，请检查障碍物':'探索结束：持续扫描未发现新的可达区域';
 }
 move(dt,heading,forward=true){const p=this.pose,d=angleDiff(heading,p.a),rot=Math.max(-2*dt,Math.min(2*dt,d));p.a+=rot;
 if(forward&&Math.abs(d)<.12){const step=(.65/CELL)*dt;const nx=p.x+Math.cos(p.a)*step,ny=p.y+Math.sin(p.a)*step;if(!bodyClear(this.truth,nx,ny)){this.blocked++;this.path=[];this.status='安全停止，重新规划';this.rescan();return false}p.x=nx;p.y=ny;this.distance+=step*CELL;if(this.trail.length===0||Math.hypot(nx-this.trail.at(-1).x,ny-this.trail.at(-1).y)>.28)this.trail.push({x:nx,y:ny});}return true;
 }
 tick(dt=.08,manual=null){if(this.paused)return;this.elapsed+=dt;this.cycle++;if(this.cycle%3===0){this.rescan();if(this.path.some(p=>!clear(this.map,Math.floor(p.x),Math.floor(p.y),true)))this.path=[]}
 if(manual!==null){this.mode='idle';this.goal=null;this.goalName='手动控制';this.path=[];this.status='手动控制';this.move(dt,manual);return}
 if(this.mode==='idle')return;
 if(!this.path.length){this.plan();return}
 const p=this.path[0],dx=p.x-this.pose.x,dy=p.y-this.pose.y,dist=Math.hypot(dx,dy);
 if(dist<.24){this.path.shift();return}
 this.move(Math.min(dt,dist*CELL/.65),Math.atan2(dy,dx));
 }
}
