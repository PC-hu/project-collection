import { Assembly, add, along, lerp, lift, series, tau } from './yard.mjs'

// Hull stations: x, half-beam, crown, deck edge, underside.
const stations = [
  [-10.74,5.7,1.02,.63,-1.42],[-9.68,7.39,1.22,.86,-1.61],
  [-6.19,9.83,1.42,.97,-1.65],[-3.21,11.13,1.61,1.04,-1.68],
  [.43,11.22,1.65,1.06,-1.7],[3.58,10.53,1.68,1.11,-1.61],
  [4.86,9.97,1.72,1.13,-1.59],[5.49,8.83,1.75,1.1,-1.37],
  [5.76,7.86,1.76,.99,-1.21],[7.7,7.55,1.79,1,-1.14],
  [12.1,6.03,1.75,.97,-1.07],[16.84,4.43,1.63,.89,-.99],
  [20.2,3.21,1.46,.79,-.93],[23.24,2.13,1.18,.67,-.81],
  [25.73,1.11,.92,.52,-.67],[26.77,.72,.72,.46,-.54],[27.14,.54,.5,.36,-.43]
]

function section(x) {
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1],b=stations[i]
    if(x<=b[0]) return along(a,b,(x-a[0])/(b[0]-a[0]))
  }
  return stations.at(-1)
}

const deck = (x,f,dh=0)=>{
  const [,w,h,e]=section(x)
  return [x,lerp(h,e,Math.abs(f))+dh,w*f]
}

function deckPlates(k,random) {
  // A shell below the holes, then overlapping courses of inset deck armour.
  for(const sign of [-1,1]){
    for(let j=1;j<stations.length;j++){
      const x0=stations[j-1][0], x1=stations[j][0]
      k.quad(deck(x0,0),deck(x1,0),deck(x1,sign),deck(x0,sign),.51)
      const bands=[0,.13,.174,.312,.55,.59,.75,.938,1]
      for(let i=1;i<bands.length;i++) {
        const a=bands[i-1], b=bands[i], w=section(x0)[1]
        const channel=i===2 || i===5
        let x=x0
        while(x<x1){
          let next=x+random(.53,2.38)
          if(next>x1-.34 || i===1 || i===8) next=x1
          if(x1<7 && w*b<Math.sqrt(78-x1*x1)-.7) { x=next; continue }
          const h=(channel ? .017 : i===1 ? .098 : random(.038,.066))
          const y0=x+.007, y1=next-.007, z0=sign*(a+.005/w), z1=sign*(b-.006/w)
          const edge=Math.min(.078,(b-a)*w*.26)
          const cut=random()>.32 ? edge:0
          const points=[deck(y0+cut,z0,h),deck(y1,z0,h),deck(y1,z1-sign*edge/w,h),
            deck(y1-edge,z1,h),deck(y0,z1,h)]
          if(cut) points.push(deck(y0,z0+sign*cut/w,h))
          k.panel(points,h+.014,channel ? random(.47,.69) : random(.86,1.13))
          if((channel && random()>.22) || (i===1 && sign===1)) {
            const t1=deck(x,sign*(a+b)*.5,h+.021), t2=deck(next,sign*(a+b)*.5,h+.021)
            k.shaft(t1,t2,.026,.026,random(.84,1.32),5)
          }
          if(!channel && w*(b-a)>.65 && random()<.48) {
            const f=(a+(b-a)*random(.24,.73))*sign
            const l=(next-x)*random(.25,.69)
            const p=deck((next+x)/2,f,h+.012)
            const slope=(deck(next,f)[1]-deck(x,f)[1])/(next-x)
            const yaw=Math.atan((deck(next,f)[2]-deck(x,f)[2])/(next-x))
            const across=(section(p[0])[3]-section(p[0])[2])/w*sign
            const width=random(.08,.31)
            k.box(p,[l,.031,width],.38,yaw,slope,across)
            const m=Math.floor(l/.088)
            for(let m1=0;m1<m;m1++) {
              const d=(m1-(m-1)*.5)*.088
              k.box(add(p,[Math.cos(yaw)*d,slope*d+.018,Math.sin(yaw)*d]),
                [.042,.024,width*.85],random(.58,1.08),yaw,slope,across)
            }
          }
          x=next
        }
      }
    }
    // Shoulders follow the central ridge from the island to the prow.
    const path=[8.37,10.27,13.24,13.63,16.77,19.22,21.16,23.57,25.74,26.5]
    for(let i=1;i<path.length;i++){
      const a=path[i-1], b=path[i]
      const height=x=>lerp(.27,.055,(x-8)/18)
      const raised=(x,z)=>deck(x,sign*z,height(x))
      k.panel([raised(a+.01,0),raised(b-.01,0),raised(b-.01,.13),raised(a+.01,.13)],.27,random(.76,1.12))
      k.quad(raised(a,.13),raised(b,.13),deck(b,sign*.179,.041),deck(a,sign*.179,.041),.67)
      k.shaft(raised(a,.092),raised(b,.092),.033,.029,1.16,6)
      if(i<7){
        k.shaft(deck(a,sign*.212,.085),deck(b,sign*.212,.085),.043,.032,.71,6)
        for(let j=0;j<4;j++){
          const x=lerp(a,b,random())
          k.box(deck(x,sign*.213,.115),[random(.083,.46),random(.064,.111),.102],random(.76,1.07),-.085*sign,-.035)
        }
      }
    }
    // Low switchbacks and access covers on the long outer slopes.
    for(let j=0;j<120;j++) {
      const x=random(8,25.77), f=sign*random(.19,.95)
      const [,w,h,e]=section(x)
      const span=random(.088,.773)
      const p=deck(x,f,random(.057,.071))
      const yaw=Math.atan((deck(x+.1,f)[2]-p[2])*10), pitch=(deck(x+.1,f)[1]-deck(x,f)[1])*10
      const slope=sign*(e-h)/w
      k.box(p,[span,.037,random(.018,.083)],random(.54,1.53),yaw,pitch,slope)
      if(j%4===1) {
        k.box(lift(p,.026),[span*.28,.038,.094],random(.79,1.31),yaw,pitch,slope)
        k.box(lift(p,.044),[span*.14,.026,.059],1.22,yaw,pitch,slope)
      }
    }
    // Shielded floodlights recessed in the foredeck.
    for(const [x,f,s] of [[11.48,.54,1],[15.68,.311,.76],[9.12,.71,.38],[20.31,.74,.33]]){
      if(sign===-1 && s>.5) continue
      const p=deck(x,f*sign,.078)
      const yaw=-.34*f*sign
      k.box(p,[.54*s,.115*s,.39*s],.42,yaw,-.032,-.13*sign)
      k.box(lift(p,s*.066),[.409*s,.102*s,.37*s],1.09,yaw,-.032,-.13*sign)
      const light=lift(p,.123*s)
      k.box(light,[.325*s,.08*s,.24*s],-1.59,yaw,-.032,-.13*sign)
      for(let i=-1;i<2;i++) k.box(add(light,[i*s*.103,s*.037,0]),[.014*s,.032*s,.23*s],.62,yaw)
      k.halo(lift(light,.093),1.49*s,[1,.8,.46])
    }
  }
}

function broadside(k,random) {
  for(let j=1;j<stations.length;j++) {
    const a=stations[j-1], b=stations[j]
    const [x0,w0]=a,[x1,w1]=b
    const angle=Math.atan2(w1-w0,x1-x0)
    const length=Math.hypot(x1-x0,w1-w0)
    // A series of projecting lips, deep recesses and an armoured belly.
    const profile=(row,s)=>{
      const [x,w,,e,f]=row
      const edge=(t,d)=>[x,lerp(e,f,t),s*(w+d*Math.min(1,w*.92))]
      return [[...edge(0,0)],[...edge(.042,.025),1],[...edge(.094,.014),.9],
        [...edge(.114,-.16),.69],[...edge(.28,-.16),.28],[...edge(.297,.029),.52],
        [...edge(.348,.04),.82],[...edge(.365,-.08),.72],[...edge(.396,-.08),.42],
        [...edge(.42,.07),1],[...edge(.46,.068),.88],[...edge(.487,-.16),.62],
        [...edge(.716,-.16),.32],[...edge(.73,.02),.59],[...edge(.81,.005),.91],
        [...edge(.844,-.094),.59],[...edge(.87,-.13),.38],[...edge(.885,-.087),.64],
        [...edge(.935,-.23),.81],[...edge(1,-.33),.56],[x,f-.051,s*w*.69,.68],
        [x,f-.14,s*w*.37,.84],[x,f-.19,0,.59]]
    }
    for(const s of [-1,1]) {
      const u=profile(a,s), v=profile(b,s)
      for(let l=1;l<u.length;l++) k.quad(u[l-1].slice(0,3),u[l].slice(0,3),
        v[l].slice(0,3),v[l-1].slice(0,3),u[l][3])
      if(j===1 || j===stations.length-1) {
        const row=j===1?a:b
        k.face([[row[0],row[2],0],...profile(row,s).map(p=>p.slice(0,3))],.58)
      }
      const pt=(d,t,offset)=>{
        const [x,w,,e,f]=along(a,b,d/length)
        return [x-Math.sin(angle)*offset,lerp(e,f,t),s*(w+Math.cos(angle)*offset)]
      }
      const put=(d,t,offset,l,h,w,shade)=>{
        const p=pt(d,t,offset)
        k.box(p,[l,h,w],shade,angle*s,(lerp(b[3],b[4],t)-lerp(a[3],a[4],t))/length)
      }
      for(const [from,to] of [[.116,.283],[.488,.715]]) {
        const bandH=(to-from)*(a[3]-a[4])
        for(let d=.01;d<length;) {
          const span=Math.min(random(.16,.72),length-d)
          const center=d+span*.5
          const c=(from+to)*.5
          put(center,c,-.115,span*.97,bandH*random(.5,.95),.096,random(.24,.71))
          if(random()>.41) put(center,from+.028,-.037,span,.026,.052,random(.43,1.28))
          if(random()>.54) put(d,c,-.034,.04,bandH,.126,random(.67,1.2))
          if(random()>.35) {
            const n=Math.floor(random(3,11)), t=random(from+.027,to-.02)
            const lit=random()>.39
            for(let i=0;i<n;i++){
              if(random()<.28) continue
              const bright=lit && random()>.91
              const pos=d+span*(i+.5)/n
              put(pos,t,-.047,span/n*.6,bright?.041:.023,.034,lit ? -random(.27,bright?1.84:.91) : random(.64,1.25))
              if(bright) k.halo(pt(pos,t,.012),.55)
            }
          }
          d+=span+.013
        }
      }
      for (const y of [.03,.401,.773,.91]){
        let d=0
        while(d<length-.024){
          const span=Math.min(length-d,random(.32,1.82))
          put(d+span*.5,y,y===.91?-.128:.043,span-.022,random(.045,.113),.07,random(.68,1.14))
          if(y===.401 && random()>.5) put(d+span*.5,y,.08,span*.74,.022,.021,1.37)
          d+=span
        }
      }
      // Cable trays and broken plating over the equipment decks.
      for (let q=0;q<length*4;q++){
        const d=random(.07,length-.09)
        const t=random()<.5?.24:.68, span=random(.06,.34)
        const tone=random(.62,1.36)
        put(d,t,.012,span,random(.063,.137),.087,tone)
        put(d,t+.013,.061,.8*span,.015,.024,random()>.92?-1.26:.54)
        if(q%5===2){
          const start=pt(d-.15,t,.037), end=pt(d+.15,t+.027,.051)
          k.shaft(start,end,.022,.022,1.31,5)
        }
      }
      for(let d=.14;d<length;d+=random(.62,1.71)){
        const size=random(.11,.32)
        put(d,.897,-.218,size*1.29,.165,.286,.84)
        put(d,.909,-.272,size*.8,random(.102,.223),.25,.74)
        if(random()<.31) put(d,.944,-.157,size*.68,.043,.036,-random(.53,1.73))
      }
      if(j===6 || j===3){
        for(const d of [length*.17,length*.92]){
          put(d,.362,.041,.42,.826,.169,.81)
          put(d,.39,.132,.35,.654,.081,.34)
          put(d,.39,.18,.23,.53,.029,-1.01)
          for(let l=0;l<5;l++) put(d,.308+l*.036,.203,.28,.023,.045,.92)
          k.halo(pt(d,.38,.233),1.56)
        }
      }
      // Underside equipment and keel ribs.
      for(let i=0;i<length*(x0>25 ? 0:4);i++) {
        const t=random(.05,.95)
        const [x,w,,,f]=along(a,b,t), u=random(.11,.78)
        k.box([x,f-.08+u*.13,w*u*s],[random(.12,.89),random(.117,.243),random(.11,.44)],random(.47,1.02),angle*s*.42)
      }
    }
    if(x0<25) k.box([(x0+x1)*.5,(a[4]+b[4])*.5-.188,0],[x1-x0,.205,Math.min(w0*.67,1.3)],.77,0,(b[4]-a[4])/(x1-x0))
  }
}

// Lower docking drum, radiator fins and recessed navigation lamps.
function underside(k,random) {
  k.lathe([[7.7,-1.03],[7.45,-2.04,.81],[7.23,-2.15,1.16],[7.2,-2.23,.77],
    [6.92,-2.26,.94],[6.83,-2.21,.54],[5.93,-2.29,.83],[5.84,-2.32,1.11],
    [5.81,-2.55,.39],[5.69,-2.61,1.18],[4.32,-2.71,.86],[4.16,-2.66,.41],
    [4.11,-2.74,1.02],[2.13,-2.95,.74],[1.99,-3.07,1.08],[1.82,-3.09,.57],
    [1.65,-3.04,.5],[1.52,-3.02,1.21],[1.32,-2.88,.42],[0,-2.88,.49]])
  for(let i=0;i<72;i++) {
    const a=tau*i/72
    const box=(r,y,l,w,v)=>k.box([Math.cos(a)*r,y,Math.sin(a)*r],[l,.085,w],v,a)
    box(5.86,-2.46,.18,.29,random()>.68 ? -1.3 : .68)
    if(i%3) box(4.79,-2.73,random(.41,.84),.107,.94)
    if(i%6===0){
      box(6.61,-2.29,1.43,.31,.61)
      box(6.81,-2.36,.87,.13,1.25)
      box(3.15,-2.9,1.31,.26,.72)
    }
    box(1.38,-2.968,.071,.085,i%4===0 ? -1.38 : .43)
  }
  for(const s of [-1,1]){
    for(let x=7.15;x<23.5;x+=.79) {
      const [,w,,,f]=section(x), z=s*w*.42
      k.box([x,f-.173,z],[.732,.2,.37],.74,-s*.14,.031)
      k.box([x,f-.274,z],[.661,.031,.25],.36,-s*.14,.031)
      for(let i=-2;i<=2;i++) k.box([x+i*.126,f-.31,z-s*i*.017],
        [.072,.098,.208],random(.8,1.24),-s*.14)
      if(random()<.37) k.box([x,f-.34,z+s*.1],[.338,.067,.046],-1.31,-s*.14)
    }
  }
}

// Radial machinery around the bow aperture and aft engine bells.
function aperture(k,x,y,z,r,sign,random) {
  const local=(u,v,a)=>[x+sign*u*r,y+v*Math.cos(a)*r,z+v*Math.sin(a)*r]
  const shell=(x0,r0,x1,r1,finish,n=56)=>{
    for(let i=0;i<n;i++){
      const a=tau*i/n,b=tau*(i+1)/n
      k.quad(local(x0,r0,a),local(x0,r0,b),local(x1,r1,b),local(x1,r1,a),finish)
    }
  }
  const profile=[[-1.41,.94],[-.72,1,.92],[-.67,.91,.71],[-.61,.91,.39],[-.53,1,1.15],[-.33,1,.81],
    [-.31,.88,.73],[-.14,.89,.4],[-.11,.95,.83],[0,.92,.96],[.038,.85,1.21],
    [.038,.79,.79],[-.036,.755,.38],[-.03,.65,.59],[.013,.63,1.19],[.013,.581,.97],
    [-.35,.54,.33],[-.39,.42,.65],[-.4,.35,sign>0?.9:-2.22],[-.36,.28,.57],[-.104,.19,.75],[-.117,.139,1.2],[-.129,0,sign>0?-1.53:-2.68]]
  for(let j=1;j<profile.length;j++) shell(...profile[j-1].slice(0,2),...profile[j])
  for(let i=0;i<24;i++) {
    const a=i*tau/24
    const thick=i%3===0
    k.shaft(local(-1.45,.97,a),local(thick?-.14:-.44,.97,a),thick?.091*r:.039*r,.051*r,random(.71,1.51),6)
    k.shaft(local(-.57,.934,a),local(-.13,.933,a),.074*r,.049*r,.64,6)
    if(thick || random()>.7) k.shaft(local(.038,.81,a),local(.084,.81,a),.059*r,.051*r,random()<.45?-1.26:1.43,6)
  }
  if(sign>0){
    for(let i=0;i<32;i++) {
      const a=i*tau/32
      const offset=i%4===0 ? .128 : .051
      k.shaft(local(.013,.71,a),local(offset,.71,a),.041,.029,random(.51,1.42),6)
      k.shaft(local(-.42,.37,a),local(-.22,.41,a),.029,.016,random()>.925?-1.18:1.11,6)
      if(i%4!==1) continue
      k.shaft(local(-.57,.96,a),local(-.49,1.053,a),.093,.053,1.17,6)
      k.shaft(local(-.56,1.037,a),local(-.43,1.03,a),.053,.031,i%8===1 ? -1.12:1.36,5)
      k.shaft(local(.037,.855,a),local(.119,.84,a),.037,.029,i%8===1 ? .89:-1.26,5)
    }
  }
  const p=local(-.07,0,0)
  k.halo(p,1.63*r,sign<0?[.2,.61,1]:[1,.71,.31])
}

export function makeHull() {
  const k=new Assembly(), random=series(183039)
  deckPlates(k,random)
  broadside(k,random)
  underside(k,random)
  aperture(k,27.72,0,0,.732,1,random)
  for(let i=-3;i<=3;i++){
    const z=i*1.563
    k.box([-10.89,-.26,z],[.87,1.79,1.49],.57)
    aperture(k,-12,-.24,z,i%2===0?.734:.61,-1,random)
    for(let j=-1;j<2;j++) k.box([-10.51,.61,z+j*.31],[1.48,.35,.22],.84,0,.22)
  }
  return k
}

// Conservative collision volumes in world units for the orbit controller.
export function hullBounds(){
  const boxes=stations.slice(1).map(([x,w,h,,bottom],i)=>{
    const [x0,w0,h0,,b0]=stations[i]
    const width=Math.max(w,w0)
    return [[x0,Math.min(b0,bottom)-.42,-width],[x,Math.max(h,h0)+.2,width]]
  })
  return [...boxes,
    [[-12,-1.24,-5.55],[-10.6,.91,5.55]],
    [[26,-.82,-.87],[27.81,.82,.87]],
    [[-7,-3.12,-7],[7,-1.3,7]],
    [[-9.3,1,-9.3],[9.3,3.24,9.3]],
    [[-5.32,3,-5.32],[5.32,4.31,5.32]],
    [[-2.78,4,-2.78],[2.78,6.24,2.78]],
    [[-1.04,6,-1.21],[1.55,7.49,1.31]]
  ]
}
