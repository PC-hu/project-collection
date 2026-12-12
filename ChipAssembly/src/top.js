// Top redistribution plane. All hard-surface detail is modelled, including
// the tiny interposer contacts, pad arrays, split rails and inset corner keys.
function screw(p,x,y,z,r){
  p.pin('black',x,y+.005,z,r*1.22,.013,16);
  p.pin('chrome',x,y+.019,z,r,.026,16);
  p.pin('gun',x,y+.034,z,r*.84,.012,16);
  p.pin('black',x,y+.042,z,r*.48,.008,6);
}

function arrayBank(p,x,z,key) {
  const swapped=key%2===1;
  const pad=swapped?'steel':'blue';
  p.slab('black',x,.057,z,3.51,.112,3.51,.125,.022);
  p.slab('gun',x,.113,z,3.39,.025,3.38,.088,.01);
  for(let j=-4;j<=4;j++) {
    let k=0;
    for(let i=-4;i<=4;i++) {
      const a=x+(swapped?j*.36:i*.36),b=z+(swapped?i*.36:j*.36);
      p.box('black',a,.143,b,.338,.056,.338,.018);
      p.box(pad,a,.184,b,swapped?.25:.3,.082,swapped?.30:.25,.023);
      p.box(k%3===0?'silver':'steel',a,.227,b,swapped?.113:.214,.01,swapped?.214:.113);
      const t=(key<=1?'copper':'brass');
      for (const s of [-1,1]) {
        p.box(t,a+(swapped?s*.134:0),.185,b+(swapped?0:s*.134),swapped?.048:.16,.058,swapped?.16:.048);
      }
      k++;
    }
    for(const s of [-1,1]){
      p.box('chrome',x+j*.36,.132,z+s*1.662,.20,.024,.042);
      p.box('brass',x+s*1.66,.132,z+j*.36,.042,.024,.21);
    }
  }
}

function blocks(p,x,z,dir) {
  p.slab('carbon',x,.045,z,3.45,.089,3.52,.16,.019);
  for(const s of [-1,1]){
    for(let i=-2;i<=2;i++) {
      const a=x+s*.792,b=z+i*.658;
      p.slab('black',a,.117,b,1.32,.09,.604,.081,.018);
      p.slab(i===0?'blue':'gun',a,.2,b,1.22,.12,.535,.065,.032);
      for(let j=0;j<5;j++) p.box('steel',a+(j-2)*.104+s*.202,.262,b,.041,.012,.398);
      p.box('silver',a-s*.435,.263,b,.124,.014,.411,.005);
      p.box('black',a-s*.296,.263,b,.026,.013,.42);
      for(const e of [-1,1]){
        for(let j=-3;j<=3;j++) p.box(e>0?'brass':'silver',a+j*.148,.155,b+e*.289,.075,.045,.064);
      }
    }
    for(let j=0;j<3;j++){
      p.box(j===0?'gold':'copper',x+s*(1.51+j*.072),.133,z,.045,.068,3.16,.008);
    }
  }
  p.box('black',x,.136,z,.203,.099,3.34,.021);
  for(let i=-4;i<=4;i++){
    p.box('silver',x,.18,z+i*.346,.146,.057,.223,.014);
    p.box(i===dir*3?'light':'gun',x,.213,z+i*.346,.095,.014,.112);
  }
}
function runners(p,z){
  p.slab('black',0,.05,z,3.54,.1,3.5,.12,.029);
  for(let i=-10;i<=10;i++){
    const x=i*.156;
    const wide=i%5===0;
    p.box(wide?'silver':'copper',x,.14,z,wide?.139:.093,wide?.1:.072,3.16,.014);
    if(!wide)p.box('brass',x,.178,z,.032,.01,3.12);
    for(const s of [-1,1]){
      p.box('gun',x,.127,z+s*1.601,.119,.095,.17,.012);
      p.box('chrome',x,.184,z+s*1.601,.067,.024,.089);
    }
  }
  for(let i=-1;i<=1;i++){
    const b=z+i*.984;
    p.box('black',0,.198,b,3.34,.057,.194,.018);
    for(let j=-2;j<=2;j++) {
      const x=j*.643;
      p.box(i?'gun':'steel',x,.25,b,.608,.061,.166,.014);
      p.box('carbon',x,.283,b,.384,.009,.052);
      if(i===0&&j===0)p.box('light',x,.291,b,.23,.009,.025);
      for(const s of [-1,1])p.pin('silver',x+s*.252,.286,b,.029,.023);
    }
  }
}

function center(p) {
  p.slab('black',0,.076,0,3.55,.152,3.55,.24,.045);
  p.slab('silver',0,.16,0,3.43,.093,3.43,.22,.033);
  p.slab('gun',0,.216,0,3.27,.105,3.27,.24,.025);
  p.slab('black',0,.275,0,2.93,.044,2.93,.18,.012);
  p.slab('brass',0,.29,0,2.807,.044,2.807,.164,.008);
  p.slab('carbon',0,.312,0,2.73,.052,2.73,.16,.017);
  for(const s of [-1,1])for(const t of [-1,1]){
    screw(p,s*1.412,.268,t*1.412,.09);
    const x=s*.65,z=t*.65;
    p.slab(s===t?'blue':'gun',x,.353,z,1.24,.054,1.24,.08,.014);
    for(let i=-5;i<=5;i++){
      p.box(i%3===0?'steel':'carbon',x+s*i*.095,.381,z,.045,.004,1.104);
      for(const j of [-1,1])p.box('silver',x+s*i*.095,.386,z+j*.499,.028,.009,.096);
    }
    for(let i=-1;i<=1;i++){
      p.box('gun',x,.387,z+i*.246,.98,.012,.126);
      p.box('steel',x,.395,z+i*.246,.968,.009,.036);
    }
  }
  for(const t of [-1,1])for(const turn of [false,true]){
    const led=(mat,u,v,w,d,y,h)=>p.box(mat,turn?v*t:u,y,turn?u:v*t,turn?d:w,h,turn?w:d);
    led('black',0,1.546,2.16,.076,.268,.014);
    for(let i=-2;i<=2;i++)led(i===0?'light':'chrome',i*.409,1.546,.348,.04,.278,.011);
    for(let i=-10;i<=10;i++)led('copper',i*.141,1.787,.068,.116,.066,.07);
  }
}

export function buildTop(p){
  for(const s of [-1,1])for(const t of [-1,1]){
    arrayBank(p,s*3.786,t*3.786,(s===t?0:1)+(s>0?2:0));
  }
  for(const s of [-1,1]){
    blocks(p,s*3.786,0,s);
    runners(p,s*3.786);
  }
  center(p);
  for(const s of [-1,1])for(const turn of [false,true]){
    const stripe=(mat,u,v,w,d,y,h,b=0)=>p.box(mat,turn?v*s:u,y,turn?u:v*s,turn?d:w,h,turn?w:d,b);
    for(let j=0;j<3;j++){
      stripe(j===0?'silver':j===1?'copper':'brass',0,1.84+j*.062,11.33,.038,.041,.063,.008);
    }
    for(let j=-4;j<=4;j++){
      stripe('gun',j*1.251,1.9,.132,.256,.093,.094,.016);
      stripe('silver',j*1.251,1.9,.067,.212,.143,.018);
    }
    for(let i=0;i<3;i++)stripe(i===2?'chrome':'gun',0,5.585+i*.052,10.74,.031,.065,.068);
    for(let i=-16;i<=16;i++){
      stripe(i%4===0?'steel':'carbon',i*.311,5.628,.178,.139,.102,.061,.011);
      stripe(i%8===0?'ice':'brass',i*.311,5.628,.075,.063,.137,.011);
    }
    stripe('steel',0,5.814,10.97,.164,.062,.112,.017);
    stripe('black',0,5.822,10.14,.067,.117,.012);
    for(let i=-5;i<=5;i++)stripe(i%4===0?'light':'gun',i*.893,5.822,.646,.037,.125,.006);
    for(const t of [-1,1]){
      stripe('gun',t*4.81,5.804,1.04,.202,.098,.136,.023);
      for(let j=0;j<6;j++)stripe('black',t*(4.51+.101*j),5.803,.046,.149,.169,.008);
    }
  }
  for(const s of [-1,1])for(const t of [-1,1]){
    p.slab('silver',s*5.676,.069,t*5.676,.597,.15,.597,.119,.037);
    p.slab('gun',s*5.676,.154,t*5.676,.521,.074,.521,.108,.022);
    screw(p,s*5.676,.191,t*5.676,.155);
  }
}
