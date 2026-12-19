import { bindViewport, type Viewport } from './camera'
import type { Point, Rect } from './computer-layout'
import type { ComputerSnapshot } from './computer'
import { center, contacts, envelope, inside, type Contact, type DieLayout } from './die-layout'
import { createDiePainter, layers, overlap, voltage } from './die-art'
import { element } from './lab-controls'

export type DieScene = {
  layout: DieLayout
  state: ComputerSnapshot
  visible: boolean[]
  tags: boolean
  live: boolean
  region: number
  block?: string
  device?: string
  net?: string
}

export type DieHit =
  | {kind:'region'; index:number}
  | {kind:'device'; id:string; pin?: Contact}
  | {kind:'net'; id:string}

const angles = {
  iso: { rotation: -.33, tilt: .71, split: 0, size: 1 },
  plan: { rotation: 0, tilt: 1, split: 0, size: 1 },
  split: { rotation: -.33, tilt: .44, split: 120, size: .78 },
}
export type Angle = keyof typeof angles
const board={width:1400,height:826}
const anchors=[[-.407,-.32],[-.415,.22],[-.08,-.43],[.41,-.33],[.41,.29],[-.05,.43]]

function visibleBox(m:DOMMatrix,width:number,height:number){
  const inv=m.inverse()
  return envelope([{x:0,y:0},{x:width,y:0},{x:0,y:height},{x:width,y:height}].map(p=>inv.transformPoint(p)),12)
}

export function mountDieView(scene:DieScene, select:(hit:DieHit)=>void){
  const canvas=element<HTMLCanvasElement>('#die-map')
  const ctx=canvas.getContext('2d')!
  const labels=element<HTMLElement>('#die-labels')
  const tip=element<HTMLElement>('#die-tip')
  let layout=scene.layout
  let painter=createDiePainter(layout)
  let view:Viewport
  let angle=angles.iso
  let animation=0
  let hover=-1
  let matrices:DOMMatrix[]=[]
  let density=0
  let scale=0
  const tags=layout.regions.map((_,index)=>{
    const tag=document.createElement('button')
    tag.className='die-label'
    tag.type='button'
    tag.dataset.region=String(index)
    tag.addEventListener('click',()=>select({kind:'region',index}))
    labels.append(tag)
    return tag
  })

  function tagAt(i:number,p:Point,at:Point,text:string,color:string,interactive:boolean) {
    const tag=tags[i]
    const compact=view.width<560
    const margin=compact ? 34:52
    const x=Math.max(margin,Math.min(view.width-margin,at.x))
    const y=Math.max(18,Math.min(view.height-18,at.y))
    tag.hidden=false
    tag.style.left=x+'px'
    tag.style.top=y+'px'
    tag.textContent=text
    tag.title=interactive?layout.regions[i].name:text
    tag.disabled=!interactive
    tag.style.color=color
    tag.setAttribute('aria-pressed',String(interactive&&i===scene.region))
    ctx.beginPath()
    ctx.moveTo(p.x,p.y)
    ctx.lineTo(x+(p.x-x)*.35,y)
    ctx.lineTo(x,y)
    ctx.strokeStyle=color
    ctx.lineWidth=1.15
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(p.x,p.y,compact?3:4.5,0,Math.PI*2)
    ctx.fillStyle=color
    ctx.fill()
    ctx.lineWidth=1.7
    ctx.strokeStyle='#141e2a'
    ctx.stroke()
  }

  function label(p:Point,name:string,color:string,size=11) {
    ctx.font='600 '+size+'px Consolas,monospace'
    ctx.textAlign='center'
    const w=ctx.measureText(name).width+10
    ctx.fillStyle='#081522eb'
    ctx.beginPath()
    ctx.roundRect(p.x-w/2,p.y-10,w,20,4)
    ctx.fill()
    ctx.fillStyle=color
    ctx.fillText(name,p.x,p.y+4)
  }

  function draw(v:Viewport=view) {
    if(!v)return
    if(layout!==scene.layout){
      layout=scene.layout
      painter=createDiePainter(layout)
      tip.hidden=true
    }
    view=v
    const {width,height}=v
    const dpr=Math.min(2,window.devicePixelRatio||1)
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr)
      canvas.height=Math.round(height*dpr)
    }
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,width,height)
    for(const tag of tags)tag.hidden=true
    const cx=v.x+board.width*v.scale/2,cy=v.y+board.height*v.scale/2
    const {rotation,tilt,size,split}=angle
    scale=v.scale*size
    const a=Math.cos(rotation)*scale,b=Math.sin(rotation)*scale
    const z=split*scale
    const sx=1000/layout.width,sy=740/layout.height
    density=sx*scale
    const top=cy-2*z-(1-tilt)*23*scale
    matrices=layers.map((_,i)=>new DOMMatrix([a*sx,b*tilt*sx,-b*sy,a*tilt*sy,
      cx-a*500+b*370,top-(b*500+a*370)*tilt+(4-i)*z]))
    const last=scene.visible.lastIndexOf(true)
    if(last<0)return
    const selected=scene.net ? layout.routes.get(scene.net):undefined
    const chosen=scene.device ? layout.devices.get(scene.device):undefined
    const block=scene.block ? layout.blocks.get(scene.block):undefined
    const transform=(m:DOMMatrix)=>ctx.setTransform(m.a*dpr,m.b*dpr,m.c*dpr,m.d*dpr,m.e*dpr,m.f*dpr)
    if(scene.visible[0]){
      const m=matrices[0]
      const depth=(1-tilt)*138*scale
      const {width:w,height:h}=layout
      const [tl,bl,br,tr]=[{x:0,y:0},{x:0,y:h},{x:w,y:h},{x:w,y:0}].map(p=>m.transformPoint(p))
      if(scale<3){
        ctx.save()
        ctx.shadowColor='#000c'
        ctx.shadowBlur=36*dpr
        ctx.shadowOffsetY=(depth+10)*dpr
        ctx.beginPath()
        for(const p of [tl,bl,br,tr])ctx.lineTo(p.x,p.y)
        ctx.fillStyle='#091421'
        ctx.fill()
        ctx.restore()
      }
      for(const [p,q] of [[tl,bl],[bl,br]]){
        const tone=ctx.createLinearGradient(p.x,p.y,q.x,q.y)
        ;['#41536d','#162838','#35465a','#142433','#44546b'].forEach((color,i)=>tone.addColorStop(i/4,color))
        ctx.beginPath()
        ctx.moveTo(p.x,p.y)
        ctx.lineTo(q.x,q.y)
        ctx.lineTo(q.x,q.y+depth)
        ctx.lineTo(p.x,p.y+depth)
        ctx.closePath()
        ctx.fillStyle=tone
        ctx.fill()
        ctx.strokeStyle='#617387'
        ctx.lineWidth=1
        ctx.stroke()
      }
    }
    for(const [i,m] of matrices.entries()){
      if(!scene.visible[i])continue
      const box=visibleBox(m,width,height)
      ctx.save()
      transform(m)
      if(i>0 && split>0) {
        ctx.fillStyle=layers[i][2]+'11'
        ctx.strokeStyle=layers[i][2]+'b0'
        ctx.lineWidth=1.5
        ctx.fillRect(0,0,layout.width,layout.height)
        ctx.strokeRect(0,0,layout.width,layout.height)
      }
      painter.drawLayer(ctx,i,box,density,scene.state,scene.live)
      ctx.restore()
    }

    // Draw both halves last so that a selected M1 run stays visible under M2.
    if(selected) {
      for(const i of [3,4])if(scene.visible[i]){
        ctx.save()
        transform(matrices[i])
        painter.trace(ctx,selected,i,visibleBox(matrices[i],width,height),density)
        ctx.restore()
      }
      if(z && scene.visible[3] && scene.visible[4]){
        ctx.beginPath()
        for(const via of selected.vias){
          const p=matrices[4].transformPoint(via)
          ctx.moveTo(p.x,p.y)
          ctx.lineTo(p.x,p.y+z)
        }
        ctx.strokeStyle='#ffef73ac'
        ctx.lineWidth=1.5
        ctx.stroke()
      }
    }
    function outline(r:Rect,color:string,layer=last){
      const m=matrices[layer]
      ctx.beginPath()
      for(const dx of [0,1])for(const dy of dx?[1,0]:[0,1]){
        const p=m.transformPoint({x:r.x+dx*r.width,y:r.y+dy*r.height})
        ctx.lineTo(p.x,p.y)
      }
      ctx.closePath()
      ctx.lineWidth=2
      ctx.strokeStyle=color
      ctx.fillStyle=color+'10'
      ctx.fill()
      ctx.stroke()
    }
    if(split<65){
      if(!selected&&!chosen)outline(block?.bounds ?? layout.regions[scene.region].bounds,'#75ffd8')
      if(hover>=0 && hover!==scene.region)outline(layout.regions[hover].bounds,'#d9e8ff')
    }
    if(chosen)outline(envelope([chosen],9,8),'#ffef73',scene.visible[2]?2:last)
    if(!scene.tags)return

    const compact=width<560
    const fit=Math.min((width-36)/board.width,(height-36)/board.height)
    const ratio=v.scale/fit
    if(split>65 && ratio<1.65){
      for(const [i,layer] of layers.entries()){
        if(!scene.visible[i])continue
        const p=matrices[i].transformPoint({x:0,y:0})
        tagAt(i,p,{x:p.x-87,y:p.y+(2-i)*Math.max(0,(compact?27:37)-z)},layer[1],layer[2],false)
      }
    } else if(ratio<1.6 && split<=65){
      for(const [i,r] of layout.regions.entries()){
        const [tx,ty]=anchors[i]
        const p=matrices[last].transformPoint(center(r.bounds))
        if(p.x<0||p.x>width||p.y<0||p.y>height)continue
        tagAt(i,p,{x:cx+tx*board.width*v.scale,y:cy+ty*board.height*v.scale},
          r.label,scene.region===i?'#79ffd8':'#dae8f6',true)
      }
    }
    if(split>65)return
    if(scene.visible[3] && density>1.25) {
      for (const pad of layout.pads) {
        const p=matrices[3].transformPoint(pad)
        const value=scene.state.signals[pad.net].level
        if(p.x>-30&&p.x<width+30&&p.y>-25&&p.y<height+25)label(p,pad.net+' '+value,voltage(value))
      }
    }
    if(scene.visible[2]&&density>=5){
      const visible=visibleBox(matrices[2],width,height)
      for(const r of layout.regions) {
        if(!overlap(visible,r.bounds))continue
        for(const mos of r.devices){
          if(!inside(visible,mos))continue
          const state=scene.state.mos[mos.device.id]
          const on=state==='on'
          const name=mos.device.id
          const suffix=name.split('.').at(-1)!
          const txt=density>13 ? name : density>8 ? suffix.slice(-13) : mos.device.type[0]
          const where=matrices[2].transformPoint({x:mos.x,y:mos.y+6})
          label(where,txt+' '+(state==='unknown'?'?':state.toUpperCase()),on?'#7affcf':'#d7ddec')
        }
      }
    }
    if(chosen && density>6 && scene.visible[3]){
      for(const pin of contacts) {
        const value=scene.state.signals[chosen.device[pin]].level
        const p=matrices[3].transformPoint(chosen.pins[pin])
        label(p,(pin==='gate'?'G':pin.toUpperCase())+' '+value,voltage(value))
      }
    }
  }

  const camera=bindViewport(canvas,{
    minus:element('#die-minus'), plus:element('#die-plus'),readout:element('#die-zoom'), home:element('#die-home')
  },board,draw,{animate:true,maxZoom:360,magnification:true})

  function focus(r:Rect) {
    const mid=matrices[4].transformPoint(center(r))
    const sx=1000/layout.width,sy=740/layout.height
    const cw=Math.abs(Math.cos(angle.rotation)),sw=Math.abs(Math.sin(angle.rotation))
    const w=Math.max(r.width,27)*sx,h=Math.max(r.height,25)*sy
    const fit=Math.min(view.width/(cw*w+sw*h),view.height/((sw*w+cw*h)*angle.tilt+angle.split))
    camera.focus((mid.x-view.x)/view.scale,(mid.y-view.y+angle.split*scale/2)/view.scale,.8*fit/angle.size)
  }
  function hit(e:MouseEvent):DieHit|undefined{
    const pointer={x:e.offsetX,y:e.offsetY}
    const {regions,devices}=layout
    const pos=(i:number)=>matrices[i].inverse().transformPoint(pointer)
    const last=scene.visible.lastIndexOf(true)
    if(last<0)return
    if(scene.visible[3]){
      const pad=layout.pads.find(p=>Math.abs(pos(3).x-p.x)<24&&Math.abs(pos(3).y-p.y)<24)
      if(pad)return {kind:'net',id:pad.net}
    }
    if(density>1.55) {
      const d=scene.visible[2]?2:scene.visible[1]?1:3
      const at=pos(d)
      if(scene.visible[d]) {
        const p=pos(3)
        for (const m of devices.values()){
          if(scene.visible[3]&&Math.abs(p.x-m.x)<=9&&Math.abs(p.y-m.y)<=10){
            for(const pin of contacts) {
              const j=m.pins[pin]
              if(Math.abs(p.x-j.x)<2.2&&Math.abs(p.y-j.y)<2.8)return {kind:'device',id:m.device.id,pin}
            }
          }
          if(Math.abs(at.x-m.x)<8 && Math.abs(at.y-m.y)<7) return {kind:'device',id:m.device.id}
        }
      }
      for(const i of [4,3]){
        if(!scene.visible[i]) continue
        const p=pos(i)
        let best=Math.max(.8,4/density),net:string|undefined
        for(const r of layout.routes.values()){
          if(!inside(r.bounds,p,3))continue
          for(const t of r.tracks){
            if(t.layer!==i)continue
            const distance=i===4 ? Math.hypot(p.y-t.y,Math.max(t.x-p.x,0,p.x-t.end)) :
              Math.hypot(p.x-t.x,Math.max(Math.min(t.y,t.end)-p.y,0,p.y-Math.max(t.y,t.end)))
            if(distance<best){net=r.net;best=distance}
          }
        }
        if(net)return {kind:'net',id:net}
      }
    }
    const p=pos(last)
    const index=regions.findIndex(r=>inside(r.bounds,p))
    if(index>=0)return {kind:'region',index}
  }

  canvas.addEventListener('click',event=>{
    const at=hit(event)
    if(at)select(at)
    tip.hidden=true
  })
  canvas.addEventListener('mousemove',event=>{
    const at=event.buttons ? undefined:hit(event)
    const next=at?.kind==='region'?at.index:-1
    if(next!==hover){hover=next;draw()}
    canvas.style.cursor=at?.kind==='region'?'zoom-in':at?'crosshair':''
    tip.hidden=!at||at.kind==='region'
    if(!at||at.kind==='region')return
    if(at.kind==='device'){
      const m=layout.devices.get(at.id)!
      const net=at.pin && m.device[at.pin]
      tip.textContent=at.id+(net?' · '+net+' = '+scene.state.signals[net].level:' · '+m.device.type)
    }else tip.textContent=at.id+' · '+scene.state.signals[at.id].level
    tip.style.left=Math.max(4,Math.min(event.offsetX+12,view.width-tip.offsetWidth-4))+'px'
    tip.style.top=Math.max(4,event.offsetY-36)+'px'
  })
  canvas.addEventListener('mouseleave',()=>{
    tip.hidden=true
    if(hover>=0){hover=-1;draw()}
  })
  function setAngle(next:Angle,immediate=false) {
    cancelAnimationFrame(animation)
    if(immediate) {
      angle=angles[next]
      draw()
      return
    }
    const before=angle,after=angles[next],start=performance.now()
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    function frame(now:number){
      const t=reduced ? 1:Math.min(1,Math.max(0,(now-start)/440))
      const mix=(key:keyof typeof angle)=>before[key]+(after[key]-before[key])*t*t*(3-2*t)
      angle={rotation:mix('rotation'),tilt:mix('tilt'),split:mix('split'),size:mix('size')}
      draw()
      if(t<1)animation=requestAnimationFrame(frame)
    }
    camera.home()
    frame(start)
  }
  return { draw, focus, setAngle, home:camera.home }
}
