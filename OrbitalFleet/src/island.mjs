import { Assembly, polar, series, tau, lift, add } from './yard.mjs'

function terraces(k, random) {
  // Two shallow saucers, separated by deep, ribbed habitation galleries.
  k.lathe([
    [8.55,1.18],[8.75,1.47,.56],[9.16,1.53,.6],[9.16,1.62,1.18],
    [8.98,1.65,.83],[8.98,1.74,.43],[9.11,1.76,.93],[9.11,1.8,.82],
    [8.91,1.8,.46],[8.97,2.49,.32],[9.15,2.52,.84],[9.15,2.57,1.12],
    [9,2.57,.4],[9,2.6,.39],[9.24,2.62,.51],[9.29,2.69,1.03],
    [9.28,2.74,1.06],[9.19,2.78,.95],[8.49,2.87,.88],[8.42,2.89,.69],
    [8.4,2.92,1.08],[8.29,2.94,1.14],[8.24,2.87,.33],[8.13,2.88,.49],
    [8.08,2.96,.97],[6.88,3.12,.86],[6.86,3.16,1.04],[6.78,3.17,1.21],
    [6.74,3.14,.43],[5.77,3.26,.83],[5.7,3.31,1],[5.58,3.33,.9],
    [5.54,3.38,.44],[5.09,3.39,.55],[5.07,3.64,.32],[5.28,3.66,.71],
    [5.32,3.71,1.14],[5.31,3.75,1],[5.22,3.78,1.22],[4.92,3.81,.98],
    [4.89,3.84,.71],[4.76,3.86,1.03],[4.73,3.82,.53],[4.67,3.83,.54],
    [4.62,3.89,1.02],[3.11,4.13,.87],[3.09,4.19,1.06],[2.97,4.19,1.06],
    [2.94,4.17,.43],[2.79,4.19,.52],[2.72,4.24,.78],[2.42,4.31,1.04],[0,4.31,.78]
  ],144)

  // Curved armour plates with staggered breaks and narrow service gaps.
  for (const [r0,y0,r1,y1,count] of [
    [9.18,2.78,8.53,2.871,72],[8.06,2.96,6.93,3.12,48],[6.73,3.15,5.8,3.263,48],
    [5.2,3.78,4.94,3.81,60],[4.59,3.9,3.15,4.131,40]
  ]) {
    for(let i=0;i<count;i++){
      const a=(i+.013)*tau/count, b=(i+.987)*tau/count
      const h=random(.014,.046)
      const finish=random(.84,1.17)
      k.lathe([[r0,y0-.02],[r0,y0+h,.7],[r1,y1+h,finish],[r1,y1-.02,.64]],4,a,b)
      for(const sign of [a,b]) k.quad(polar(r0,sign,y0-.03),polar(r0,sign,y0+h),
        polar(r1,sign,y1+h),polar(r1,sign,y1-.03),.54)
      const angle=(a+b)/2
      if(i%6===0 || random()<.1) {
        const radius=(r0+r1)*.5, y=(y0+y1)*.5+h
        const span=(r0-r1)*.6, w=random(.23,.48), slope=(y1-y0)/(r1-r0)
        k.box(polar(radius,angle,y+.011),[span,.026,w],.32,angle,slope)
        for(let j=-2;j<=2;j++) {
          const p=polar(radius+j*span/5,angle,y+.027+j*span/5*slope)
          k.box(p,[span*.105,.028,w*.83],random(.74,1),angle,slope)
        }
      }
      if(i%8===2) {
        const p=polar(r0-.11,a+.007,y0+h+.04)
        k.box(p,[.26,.066,.11],.77,a,-.11)
        k.box(lift(p,.04),[.13,.032,.05],1.52,a,-.11)
      }
    }
  }

  // Recesses around the two decks are full of lit compartments and machinery.
  for(const [radius,base,height,count] of [[9,1.84,.64,108],[5.11,3.41,.21,80]]) {
    const step=tau/count
    for(let j=0;j<count;j++) {
      const a=j*step
      const pillar=j%3===0
      if(pillar) {
        k.box(polar(radius+.056,a,base+height*.5),[.175,height,.081],.97,a)
        k.box(polar(radius+.11,a,base+height*.72),[.103,height*.36,.13],.81,a)
      }
      const layers=height>.4 ? 3 : 1
      for(let t=0;t<layers;t++){
        const y=base+(t+.5)*height/layers
        const r=radius+random(.01,.066)
        k.box(polar(r,a+step*.5,y),[.126,height/layers*.89,radius*step*.89],random(.26,.71),a+step*.5)
        if(random()>.34) k.box(polar(r+.053,a+step*.5,y+.077),[.074,.031,step*radius*.95],random(.64,1.08),a+step*.5)
        if(random()>.53) continue
        const n=Math.floor(random(2,10)), offset=random(.12,.29)
        for(let u=0;u<n;u++) {
          if(random()<.27) continue
          const angle=a+step*(offset+u*.65/n)
          const bright=random()>.958
          const p=polar(r+.068,angle,y+height*.046)
          k.box(p,[.01,bright ? .052 : .022,step*radius*.42/n],bright ? -1.31 : -random(.14,.73),angle)
          if(bright) k.halo(polar(r+.13,angle,p[1]),.7)
        }
      }
      if(j%12===1) {
        const p=polar(radius+.18,a,base+height*.5)
        k.box(p,[.28,height*.87,.41],.75,a)
        k.box(polar(radius+.33,a,p[1]),[.05,height*.38,.28],.27,a)
        k.box(polar(radius+.36,a,p[1]),[.012,.038,.24],-random(.45,1.2),a)
      }
    }
  }
}

function citadel(k,random) {
  const tower=(x,z,h,w,signal=false)=>{
    const at=(y,dx=0,dz=0)=>[x+dx,4.24+y,z+dz]
    const steel=random(.62,1.18), scale=signal ? .69 : .83
    const top=h*scale
    const yaw=random(-.09,.09)
    k.box(at(top*.18),[w,.45*top,w*.93],steel*.8,yaw)
    k.box(at(top*.5),[.73*w,.48*top,w*.65],steel,yaw)
    k.shaft(at(top*.72),at(top),w*.375,w*.21,steel,6)
    for(let i=0;i<2;i++){
      const p=at(top*random(.34,.68),0,w*(i===0 ? -.37 : .37))
      k.box(p,[w*.47,top*.49,w*.21],steel*random(.64,1.26),yaw)
      if(random()<.51) k.box(lift(p,top*.18),[w*.56,.03,w*.26],-random(.2,1.1),yaw)
    }
    k.box(at(top*.701),[.83*w,.063,.75*w],.44,yaw)
    k.box(at(top*.706+.05),[.87*w,.046,.78*w],1.12,yaw)
    if(random()<.5) k.box(at(top*.71+.036),[.89*w,.022,.77*w],-random(.38,.83),yaw)
    k.shaft(at(top),at(h),w*.106,w*.016,steel*1.13,5)
    if(signal){
      k.shaft(at(.85*h),at(.88*h),.037,.032,1.34)
      k.box(at(top),[w*.51,.11,w*.51],.64)
      k.shaft(at(top*.72,0,w*.43),at(h*.84,0,w*.43),.024,.013,1.32,5)
      const p=at(.71*top+.04,w*.45)
      k.box(p,[.018,.047,.073],-1.37)
      k.halo(p,.72)
    }
  }
  for(let i=0;i<118;i++){
    const a=random(0,tau), r=Math.sqrt(random())*2.48
    const [x,,z]=polar(r,a,0)
    const h=random(.19,.75)*(1.9-r*.49)
    const w=random(.13,.44)
    k.box([x,4.24+h*.5,z],[w,h,w*random(.4,2)],random(.56,1.06),a)
    if(random()<.58) k.box([x,4.24+h,z],[w*.44,.08,w*.56],.82,a)
    if(random()<.28) k.box([x,4.19+h,z],[w*1.02,.031,w*.51],-random(.45,1),a)
  }
  for(let i=0;i<39;i++){
    const a=random(0,tau), r=random(.32,2.81)
    const [x,,z]=polar(r,a,0)
    tower(x,z,random(.37,1.2)*(1.76-r*.38),random(.068,.26))
  }
  for(const t of [[-.9,.47,2.65,.3],[.34,.72,3.22,.27],[.26,-.08,2.92,.31],
    [1.2,-.69,2.45,.24],[1.26,.63,2.07,.24],[1.36,1.44,1.52,.16],
    [.62,-1.61,1.78,.15],[-1.85,-.93,1.8,.21],[-.68,1.91,1.74,.16],
    [-.93,-.48,2.36,.3],[-.17,1.27,2.42,.19],[.41,-1.11,2.44,.19]]) tower(...t,true)
  for(let j=0;j<19;j++) {
    const a=random(0,tau),r=random(2.84,4.62)
    const p=polar(r,a,4.17-.16*(r-3))
    k.box(p,[.37,.165,.154],.86,a)
    k.shaft(p,lift(p,random(.17,.82)),.029,.009,1.04,5)
    if(j%3===0){
      const light=add(lift(p,.077),polar(.19,a,0))
      k.box(light,[.05,.057,.098],-1.6,a)
      k.halo(light,.84)
    }
  }
}

export function makeIsland() {
  const k=new Assembly(), random=series(3841)
  terraces(k,random)
  citadel(k,random)
  fittings(k)
  return k
}

// Radially aligned pairs of service ducts, antenna brackets and hatch bays.
function fittings(k) {
  const random=series(8105)
  for(const [radius,y,slope,count] of [[8.51,2.93,-.13,99],[6.93,3.17,-.13,75],[4.13,4.043,-.15,64]]) {
    for(let i=0;i<count;i++){
      const a=tau*(i+random())/count
      const u=random(-.45,.64)
      const r=radius+u
      const p=polar(r,a,y+slope*u)
      const len=random(.061,.31)
      k.box(p,[len,.049,random(.023,.087)],random(.62,1.28),a,slope)
      if(i%7) continue
      k.box(p,[.39,.078,.221],.67,a,slope)
      k.box(lift(p,.054),[.317,.036,.169],random(.94,1.23),a,slope)
      for(let j=-1;j<=1;j++){
        const p1=add(p,polar(j*.077,a,.079+slope*j*.077))
        k.box(p1,[.045,.04,.152],random(.68,1.26),a,slope)
      }
    }
  }
  for(let i=0;i<90;i++){
    const a=tau*i/90, y=random(1.89,2.43)
    const p=polar(9.126,a,y)
    k.box(p,[.109,.116,.319],random(.68,1.12),a)
    k.box(polar(9.188,a,y),[.026,.073,.249],random(.29,.67),a)
    if(i%4===0) k.box(polar(9.207,a,y+.018),[.02,.021,.21],-random(.69,1.17),a)
    if(i%8===3){
      k.box(polar(9.12,a,2.43),[.31,.17,.65],.79,a)
      k.box(polar(9.13,a,2.273),[.24,.38,.39],.86,a)
      k.box(polar(9.211,a,2.1),[.14,.19,.23],.71,a)
    }
  }
  for(let i=0;i<55;i++){
    const a=random(0,tau),r=random(.65,2.91),h=random(.13,.92)
    const p=polar(r,a,4.29)
    const q=lift(p,h)
    k.shaft(p,q,.056,.018,.97,6)
    if(i%3===1) k.box(lift(q,-.073),[.078,.038,.084],-random(.62,1.27),a)
    if(i%4) continue
    k.shaft(add(p,polar(.16,a,0)),lift(q,-h*.49),.042,.016,1.12,5)
  }
}
