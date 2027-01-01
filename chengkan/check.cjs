// Direct test of the same WASM used by the static site. No browser automation.
const r=require('./audit.cjs'),assert=require('node:assert/strict'),fs=require('node:fs');
assert(fs.readFileSync('dist/engine.js','utf-8').includes(fs.readFileSync('dist/town.wasm').toString('base64')));
assert.equal(r.info(3),0);
assert(r.count(1,0)>1e6);
console.log('Removed overlapping caps and faces:',r.welded());
// Sample actual paths at 5 cm intervals.
function trace(name,path){
 let length=0;
 for(let k=1;k<path.length;k++){
  let [a,b]=path[k-1],[u,v]=path[k];
  const len=Math.hypot(u-a,v-b),n=Math.ceil(len*20);length+=len;
  for(let j=0;j<=n;j++){
   let x=a+(u-a)*j/n,z=b+(v-b)*j/n;
   assert(r.safe(x,z),'blocked in '+name+' at '+x+', '+z);
  }
 }
 console.log(name,length.toFixed(1)+' m');
}
trace('gate to rear hall',[[-46,-9],[-39.45,-7],[-39.45,8],[-46,10],[-46,39],[-46,48],[-37.55,48],[-37.55,55.5],[-46,55.5],[-46,64]]);
trace('across lake',[[72,-12],[72,-61]]);
trace('covered bridge',[[10,-7],[10,-16]]);
trace('Zhongying street',[[6.87,12.31],[17,13.65],[22.65,14.4],[33,13.01],[42,11.48]]);
assert(!r.safe(77,-33));assert(!r.safe(-46,2.65));assert(r.floorAt(72,-37.1)>2.55);
r.cast();
const cases=[['Bao',-48.7,5.81,51.78,.241,.255,1.24],['roof',-12,42,25,-.695,-.654,1.067],['lake',86,2.79,-23.5,-2.345,-.022,.88],['street',6.87,1.694,12.31,1.522,.158,1.11]];
for(const [name,...args] of cases){
 const n=r.render(1232,846,...args,1.23,1,0,0);
 const [scene,pavilion,temple,batches,depthWins,coverage,pavilionCoverage]=new Int32Array(r.memory.buffer,r.stats(),7);
 assert(n===scene&&n>0&&n<=r.count(0,0)&&coverage>0&&coverage<=depthWins);
 if(name==='roof')assert(n>1e6&&pavilion>1e6);
 console.log(name,{scene,pavilion,temple,batches,depthWins,coverage,pavilionCoverage,reflection:r.extra(0),shadow:r.extra(1)});
}
