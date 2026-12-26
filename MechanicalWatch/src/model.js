import { dialPrint } from './dial.js'
import * as T from 'three'
import { group, mesh, cut, bar, ring, gear, each, bearing, screw, batch,
  brass, gold, bronze, gun, base, shadow, steel, polished, blue, ruby, ink, enamel } from './metal.js'
import { axis, TAU, going, motion, winding, corrector } from './calibre.js'

export const names = {
  drum:'发条盒', ratchet:'大钢轮', winding:'上链轮', crown:'表冠与柄轴', center:'中心轮', third:'三轮',
  fourth:'四轮 · 秒轮', escape:'擒纵轮', lever:'擒纵叉', balance:'摆轮与游丝', minute:'跨轮',
  setter:'拨针轮', cannon:'分轮与分针', hour:'时轮与时针', seconds:'小秒针', bridge:'夹板与宝石轴承', plate:'主夹板', case:'表壳与刻度圈'
}

function spiral(g,z,inside,outside,width,turns,mat) {
  const n=turns*64, geometry=new T.BufferGeometry()
  const positions=new T.BufferAttribute(new Float32Array(6*(n+1)),3)
  const normals=new T.BufferAttribute(new Float32Array(6*(n+1)),3)
  const indices=[]
  for(let i=0;i<=n;i++) {
    const j=i*2
    normals.setXYZ(j,0,0,1)
    normals.setXYZ(j+1,0,0,1)
    if(i<n) indices.push(j,j+2,j+1,j+2,j+3,j+1)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position',positions)
  geometry.setAttribute('normal',normals)
  const strip=mat.clone()
  strip.side=T.DoubleSide
  strip.onBeforeCompile=mat.onBeforeCompile
  geometry.setAttribute("uv",new T.BufferAttribute(new Float32Array(4*(n+1)),2))
  mesh(g,geometry,strip).userData.dynamic=true
  return (inner,outer)=>{
    for(let i=0;i<=n;i++){
      const t=i/n, a=(1-t)*inner+t*outer-TAU*turns*t
      const r=inside+(outside-inside)*t
      const c=Math.cos(a),s=Math.sin(a)
      positions.setXYZ(2*i,c*r,s*r,z)
      positions.setXYZ(2*i+1,c*(r+width),s*(r+width),z)
    }
    positions.needsUpdate=true
  }
}

export function movement(scene) {
  const root=group(scene), parts={}, layers=[]
  function part(id,xy,zLevel) {
    const g=group(root,...xy)
    g.userData.part=id
    layers.push([g,zLevel])
    return g
  }
  const height = { center:-1.85, third:-1.27, fourth:-.64, escape:0, drum:0,
    balance:.68, ratchet:.94, winding:.94, crown:.94, cannon:1.43,
    minute:1.43, setter:1.43, hour:1.92 }
  for(const [id,xy] of Object.entries(axis)) parts[id]=part(id,xy,height[id])
  const plate=part('plate',[0,0],-3)
  ring(plate,15.4,0,-2.15,.75,base)
  for(const [id,r] of [['third',5.98],['escape',2.55],['balance',3.98],['fourth',5.75],['drum',6.12],['winding',4.6]]) {
    const [x,y]=axis[id]
    ring(plate,r,r-.19,-1.74,.05,gun,x,y)
    ring(plate,r-.24,r-.29,-1.73,.05,steel,x,y)
    ring(plate,.89,0,-1.72,.09,gun,x,y)
    bearing(plate,x,y,-1.68,.49)
  }
  ring(plate,14.65,13.9,-1.63,.28,gun)
  each(12,(a,c,s,i)=>{
    ring(plate,.73,0,-1.766,.04,shadow,c*13.1,s*13.1)
    if(i%3===1) screw(plate,c*13.1,s*13.1,-1.72,.49)
    else bearing(plate,c*13.1,s*13.1,-1.73,.39)
  },Math.PI/12)
  const body=part('case',[0,0],-2.45)
  ring(body,16.12,14.68,-.21,4.55,steel,0,0,.55)
  ring(body,16.21,16.04,.89,.47,polished)
  ring(body,16.18,16.04,.57,.11,gun)
  ring(body,16.18,16,-.94,.4,polished)
  ring(body,16,14.55,1.92,.54,polished,0,0,.18)
  ring(body,15.66,14.13,2.19,.19,ink)
  ring(body,15.98,15.7,2.19,.17,steel)
  ring(body,14.52,14.45,2.295,.02,brass)
  ring(body,15.5,15.45,2.295,.02,steel)
  ring(body,15.76,15.6,2.26,.16,polished)
  ring(body,14.26,14.02,2.23,.19,gold)
  each(60,(a,c,s,i)=>{
    const big=i%5===0
    bar(body,c*14.92,s*14.92,2.32,big?1.03:.52,big?.27:.075,big?.16:.06,big?gold:enamel,a)
  })

  for(const [driver,pinion] of going) {
    gear(parts[driver.id],driver,brass,5)
    gear(parts[pinion.id],pinion,steel)
  }
  const {drum,ratchet,balance,escape,fourth,crown}=parts
  ring(drum,5.33,0,-.47,.3,bronze)
  ring(drum,5.19,0,-.28,.11,shadow)
  ring(drum,5.39,5.13,-.12,.6,brass)
  const spring=spiral(drum,.05,.8,5.04,.124,12,steel)
  gear(ratchet,winding[0][0],steel,6)
  ring(ratchet,4.42,4.35,.67,.055,gun)
  ring(ratchet,4.66,4.61,.68,.04,polished)
  ring(parts.winding,3.59,3.52,.68,.05,polished)
  ring(ratchet,1.24,0,.77,.21,gun)
  screw(ratchet,0,0,.91,.71)
  gear(parts.winding,winding[0][1],steel,6)
  gear(crown,winding[1][1],steel)
  gear(parts.setter,corrector[1],steel,5)
  ring(parts.setter,.45,0,1.11,.14,gun)
  screw(parts.setter,0,0,1.19,.34)
  const knob=part('crown',[0,0],.94)
  knob.position.z=.55
  knob.rotation.y=Math.PI/2
  ring(knob,.37,0,13,8.55,steel)
  ring(knob,.74,0,10.12,1.05,gun)
  each(12,(a,c,s)=>bar(knob,c*.795,s*.795,10.12,.24,.21,1.04,polished,a))
  ring(knob,.58,0,12.25,1.7,brass)
  each(10,(a,c,s)=>bar(knob,c*.6,s*.6,12.25,.12,.12,1.45,gold,a))
  ring(knob,.76,0,14.99,1.12,gun)
  for(const z of [10.8,11.25,13.24,14.37]) ring(knob,.67,0,z,.15,steel)
  ring(knob,1.32,0,16.46,.65,gold)
  ring(knob,1.98,0,17.68,1.97,steel,0,0,.37)
  each(44,(a,c,s)=>bar(knob,c*1.95,s*1.95,17.68,.24,.18,1.59,polished,a))
  ring(knob,1.54,0,18.61,.28,polished)
  ring(knob,1.17,0,18.75,.2,blue)
  for(const [a,b] of motion) {
    gear(parts[a.id],a,a.id==='minute'?steel:brass)
    gear(parts[b.id],b,brass)
  }
  const [ex,ey]=axis.escape, [bx,by]=axis.balance
  const line=Math.atan2(by-ey,bx-ex), alpha=42*Math.PI/180
  gear(escape,{n:15,z:.04,r:2.48,angle:line+alpha},steel,4,true)
  const armLength=3.12
  const pivot=[ex+armLength*Math.cos(line),ey+armLength*Math.sin(line)]
  const lever=parts.lever=part('lever',pivot,.25)
  for(const sign of [-1,1]){
    const end=new T.Vector2(2.48*Math.cos(alpha)-armLength,sign*2.48*Math.sin(alpha))
    end.rotateAround(new T.Vector2(),-sign*Math.PI/30)
    const {x,y}=end
    bar(lever,x/2,y/2,.31,end.length(),.33,.18,polished,end.angle())
    bar(lever,x,y,.09,.52,.31,.34,ruby,sign*alpha)
    bar(lever,1.4,sign*.32,.12,.88,.17,.2,steel,.14*sign)
  }
  bar(lever,.6,0,.12,1.32,.37,.27,steel)
  bearing(lever,0,0,.39,.33)
  ring(balance,.88,0,.32,.18,gun)
  ring(balance,.16,0,.15,.3,ruby,-.64,0)
  ring(balance,3.86,3.39,.65,.52,gold)
  ring(balance,3.61,3.48,.92,.04,bronze)
  each(4,a=>cut(balance,[[0,-.34],[2.65,-.16],[3.5,-.41],[3.5,.41],[2.65,.16],[0,.34]],.64,.29,brass,.05,a))
  each(16,(a,c,s,i)=> {
    ring(balance,.172,0,.92,.11,i%4?bronze:polished,c*3.66,s*3.66)
    bar(balance,c*3.66,s*3.66,.98,.23,.049,.02,shadow,a)
  })
  ring(balance,.62,0,.84,.78,brass)
  const hair=spiral(balance,1.15,.56,2.84,.09,10,blue)
  const bridge=part('bridge',[0,0],2.4)
  const supports = {balance: [1.52,3.25], third:[.14,-.43], fourth:[.25,-1.77],
    escape:[.58,-2.26],winding:[1.02,.69],crown:[1.05,.25],minute:[1.61,0]}
  for(const [id,[z,direction]] of Object.entries(supports)) {
    const [x,y]=axis[id]
    const seat=id==='minute'?.7:-1.8
    ring(parts[id],.25,0,(z+seat)/2,z-seat,steel)
    if(id!=='minute') {
      const c=Math.cos(direction),s=Math.sin(direction)
      const l=Math.sqrt(13.12**2-(x*s-y*c)**2)-(x*c+y*s)
      const w=id==='balance'?1.25:.81
      const b=group(bridge,x,y,z)
      b.rotation.z=direction
      ring(b,w,0,0,.38,steel)
      cut(b,[[0,-w+.05],[l*.46,-w*.59],[l,-w*1.21],[l,w*1.21],[l*.46,w*.59],[0,w-.05]],0,.38,steel,.055)
      ring(b,w*1.25,0,0,.38,steel,l,0)
      ring(b,.58,0,-(z+1.8)/2,z+1.8,gun,l,0)
      if(l>3.8) {
        cut(b,[[1,-.29],[l-1,-.36],[l-1,.36],[1,.29]],.19,.06,gun,.015)
        cut(b,[[1.08,-.19],[l-1.1,-.27],[l-1.1,.27],[1.08,.19]],.226,.04,steel,.012)
      }
      ring(b,w*1.03,w*.96,.183,.06,polished,l,0)
      screw(b,l,0,.195,.48)
      batch(b)
    }
    if(id!=='fourth') bearing(bridge,x,y,z+.2,id==='balance'?.78:.52)
  }
  // Pawl at the rim of the ratchet, and the fixed outer stud of the hairspring.
  const pawl=group(bridge,-10.32,5.6,.54)
  cut(pawl,[[-.35,.48],[.84,.64],[1.52,.31],[1.24,-.19],[.93,.06],[.51,-.27],[-.33,-.47]],0,.26,steel,.046)
  bar(pawl,-.38,-1.06,.05,.15,2.8,.18,gold,-.21)
  screw(pawl,0,0,.15,.36)
  batch(pawl)
  ring(bridge,.23,0,1.2,.46,polished,bx+2.89*Math.cos(line),by+2.89*Math.sin(line))
  ring(parts.center,.46,0,.4,3.66,steel)
  ring(parts.hour,.62,.45,1.78,.89,brass)
  ring(fourth,.28,0,.68,2.97,steel)
  const face=part('case',[0,0],1.6)
  ring(face,14.19,.8,2.05,.14,enamel)
  each(60,(a,c,s,i)=>bar(face,13.04*c,13.04*s,2.15,i%5?.39:1.67,i%5?.07:.29,.05,ink,a))
  const seconds=part('seconds',axis.fourth,2.86)
  ring(seconds,2.99,2.43,2.16,.17,ink)
  ring(seconds,3.07,2.96,2.18,.15,gold)
  each(60,(a,c,s,i)=>bar(seconds,2.7*c,2.7*s,2.27,i%5?.16:.39,.05,.02,enamel,a))
  parts.seconds=part('seconds',axis.fourth,3)
  bar(parts.seconds,0,.92,2.39,.107,3.65,.09,gold)
  ring(parts.seconds,.3,0,2.44,.17,polished)
  const hands=part('hour',[0,0],3.25)
  const needles={}
  for(const [id,len,w,z] of [['hour',9,.61,2.73],['cannon',13.9,.42,3.02]]) {
    const g=needles[id]=group(hands)
    g.userData.part=id
    cut(g,[[-w*.47,-1.63],[-w,2.36],[0,len],[w,2.36],[w*.47,-1.63]],z,.18,blue,.052)
    cut(g,[[-w*.54,2.37],[0,len*.84],[w*.54,2.37]],z+.11,.05,enamel,.012)
    ring(g,.76,0,z,.22,blue)
    batch(g)
  }
  ring(hands,.57,0,3.19,.18,gold)
  ring(hands,.31,0,3.29,.16,polished)
  for(const [g] of layers) batch(g)
  dialPrint(face)
  root.traverse(g=>{ if(g.isMesh && !g.material.transparent) g.castShadow=g.receiveShadow=true })
  return { root, face, bridge, hands, layers, update({angles:a}, spread, setting, crownOffset) {
    for(const [id,g] of Object.entries(parts)) g.rotation.z=a[id]
    balance.rotation.z+=line
    lever.rotation.z+=line
    knob.rotation.z=a.crown+crownOffset
    knob.position.x=setting?.71:0
    needles.hour.rotation.z=a.hour
    needles.cannon.rotation.z=a.cannon
    spring(a.ratchet-a.drum,0)
    hair(0,-a.balance)
    for(const [g,level] of layers) g.position.z=level*spread+(g===knob?.55:0)
  }}
}
