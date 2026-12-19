import { contacts, inside, type DieLayout, type DieRegion, type Landing, type PlacedMos, type Route, type Track } from './die-layout'
import type { Rect } from './computer-layout'
import type { ComputerSnapshot } from './computer'
import type { Level } from './netlist'

export const layers = [
  ['硅衬底', 'SUB', '#9388ed'],
  ['有源区', 'DIFF', '#53dba9'],
  ['多晶硅栅', 'POLY', '#f57f69'],
  ['金属层 1', 'M1', '#f3c076'],
  ['金属层 2', 'M2', '#72bfff'],
] as const

export const voltage = (v:Level) => v===1 ? '#67ffcd' : v===0 ? '#72baff' : v==='X' ? '#ff9455' : '#bd9beb'
export type Pen = CanvasRenderingContext2D
export type Highlight = { region: DieRegion; block?: Rect; device?: PlacedMos; net?: string }

function fill(c:Pen,color:string,x:number,y:number,w:number,h:number) {
  c.fillStyle=color
  c.fillRect(x,y,w,h)
}
function gradient(c:Pen, x:number,y:number,w:number,h:number,colors:string[]){
  const g=c.createLinearGradient(x,y,x+w,y+h)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  c.fillStyle=g
  c.fillRect(x,y,w,h)
}

export function strokeTrack(c:Pen,t:Track) {
  c.moveTo(t.x,t.y)
  if(t.layer===3)c.lineTo(t.x,t.end)
  else c.lineTo(t.end,t.y)
}
function inView(t:Track, box:Rect) {
  return t.layer===3
    ? t.x>=box.x && t.x<=box.x+box.width && Math.max(t.y,t.end)>=box.y && Math.min(t.y,t.end)<=box.y+box.height
    : t.y>=box.y && t.y<=box.y+box.height && t.end>=box.x && t.x<=box.x+box.width
}
export function overlap(a:Rect,b:Rect) {
  return a.x<=b.x+b.width && a.x+a.width>=b.x && a.y<=b.y+b.height && a.y+a.height>=b.y
}

function pad(c:Pen,p:Landing){
  const {x,y}=p
  fill(c,'#372b27',x-25,y-25,50,50)
  gradient(c,x-23,y-23,46,46,['#ba7742','#ffdf91','#e09951','#fff3b7','#bc7740'])
  c.strokeStyle='#936537'
  c.lineWidth=1.6
  c.strokeRect(x-18,y-18,36,36)
}

function transistor(c:Pen,m:PlacedMos,layer:number,detail:boolean){
  const {x,y}=m, p=m.device.type==='PMOS'
  if(layer===0 && p) fill(c,'#897bec49',x-9.2,y-7.3,18.4,14.6)
  if(layer===1) {
    const tint=p?'#ffc174':'#53dfab'
    fill(c,tint,x-8,y-3.9,16,7.8)
    if(detail) {
      fill(c,p?'#bf793c':'#258472',x-7.5,y-3.4,15,6.8)
      fill(c,tint,x-6.9,y-2.9,13.8,5.8)
    }
  }
  if(layer===2) {
    fill(c,'#d94c4f',x-1.65,y-7.4,3.3,14)
    fill(c,'#ff9773',x-.95,y-7.4,1.9,13.6)
  }
  if(layer===3){
    for(const key of contacts){
      const {x:px,y:py}=m.pins[key]
      const lifted=m.device[key].startsWith('OPEN.')
      if(detail) fill(c,'#152838',px-1.28,py-1.28,2.56,2.56)
      if(lifted){
        fill(c,'#ff755d',px-1,py-1,2,2)
        fill(c,'#211426',px-.7,py-.7,1.4,1.4)
      }else{
        fill(c,'#ffe8a1',px-.99,py-.99,1.98,1.98)
        if(detail)fill(c,'#86512e',px-.53,py-.53,1.06,1.06)
      }
    }
  }
}

// Rasterize the actual geometry at overview scale. The same coordinates are
// drawn directly as vectors once individual contacts are large enough to see.
export function createDiePainter(layout:DieLayout) {
  const {width,height,routes,regions,pads}=layout
  const bounds={x:0,y:0,width,height}
  const groups = [3,4].map(layer=>{
    const signal: Track[]=[], rails:Track[]=[]
    for(const route of routes.values()){
      const list=route.net==='VDD'||route.net==='GND' ? rails:signal
      for(const track of route.tracks)if(track.layer===layer)list.push(track)
    }
    return {signal,rails}
  })
  const vias=[...routes.values()].flatMap(route=>route.vias)
  function mask(c:Pen,i:number,box:Rect,detail:boolean){
    if(i===0) {
      gradient(c,0,0,width,height,['#44526b','#172839','#232338','#12212f','#3b4659'])
      c.lineWidth=4
      c.strokeStyle='#708197'
      c.strokeRect(3,3,width-6,height-6)
      for(const r of regions){
        const {x,y,width:w,height:h}=r.bounds
        gradient(c,x,y,w,h,['#0b1722',r.color+'65','#101924',r.color+'55'])
        c.strokeStyle=r.color+'ad'
        c.lineWidth=1.5
        c.strokeRect(x,y,w,h)
      }
    }
    if(i>=3) {
      const {signal,rails}=groups[i-3]
      for(const batch of [rails,signal]){
        c.beginPath()
        for(const t of batch)if(!detail||inView(t,box))strokeTrack(c,t)
        c.lineCap='round'
        if(detail){
          c.strokeStyle='#040c1db0'
          c.lineWidth=1.68
          c.stroke()
        }
        c.strokeStyle=batch===rails ? (i===3?'#ba8556':'#8399b8') : (i===3?'#f4bc72':'#83c0ef')
        c.lineWidth=detail ? 1.18 : 1.42
        c.stroke()
        if(detail){
          c.strokeStyle='#fff8e060'
          c.lineWidth=.34
          c.stroke()
        }
      }
      if(i===3)for(const p of pads)if(inside(box,p,26)) pad(c,p)
      if(i===4)for(const p of vias)if(!detail||inside(box,p,2)){
        if(detail)fill(c,'#142b45',p.x-.94,p.y-.94,1.88,1.88)
        fill(c,'#fff0c5',p.x-.68,p.y-.68,1.36,1.36)
        if(detail)fill(c,'#825632',p.x-.34,p.y-.34,.68,.68)
      }
    }
    if(i<=3)for(const r of regions) {
      if(detail&&!overlap(box,r.bounds))continue
      for(const m of r.devices)if(!detail||inside(box,m,12))transistor(c,m,i,detail)
    }
  }

  const masks=layers.map((_,i)=>{
    const tile=document.createElement('canvas')
    tile.width=2300
    tile.height=1702
    const pen=tile.getContext('2d')!
    pen.scale(tile.width/width,tile.height/height)
    mask(pen,i,bounds,false)
    return tile
  })

  function liveMetal(c:Pen,layer:number,box:Rect,s:ComputerSnapshot) {
    c.save()
    c.globalAlpha=.83
    c.lineWidth=1.3
    for(const level of [0,1,'Z','X'] as const) {
      c.beginPath()
      for(const r of routes.values()) {
        if(!overlap(box,r.bounds)||s.signals[r.net].level!==level)continue
        for(const t of r.tracks)if(t.layer===layer && inView(t,box))strokeTrack(c,t)
      }
      c.strokeStyle=voltage(level)
      c.stroke()
    }
    c.restore()
  }

  function trace(c:Pen,route:Route,layer:number,box:Rect,pixels:number) {
    c.save()
    c.beginPath()
    for(const t of route.tracks)if(t.layer===layer && inView(t,box))strokeTrack(c,t)
    c.lineCap='round'
    c.lineWidth=Math.max(1.9,5/pixels)
    c.strokeStyle='#180e19cc'
    c.stroke()
    c.strokeStyle='#ffef73'
    c.lineWidth=Math.max(1.3,2.3/pixels)
    c.stroke()
    if(layer===4)for(const via of route.vias)if(inside(box,via,2)){
      fill(c,'#fffbbc',via.x-.8,via.y-.8,1.6,1.6)
    }
    if(layer===3)for(const end of [...route.ends,...route.pads])if(inside(box,end,4)){
      const side=Math.max(2.3,4/pixels)
      fill(c,'#fff69a',end.x-side/2,end.y-side/2,side,side)
    }
    c.restore()
  }

  function drawLayer(c:Pen,i:number,box:Rect,pixels:number,s:ComputerSnapshot,live:boolean){
    c.save()
    if(pixels<1.55)c.drawImage(masks[i],0,0,width,height)
    else mask(c,i,box,true)
    if(live && i>=3)liveMetal(c,i,box,s)
    if(i===2 && (live||pixels>2.5)){
      for(const r of regions)if(overlap(box,r.bounds))for(const m of r.devices){
        if(!inside(box,m,10))continue
        const state=s.mos[m.device.id]
        fill(c,state==='on'?'#65ffca':state==='off'?'#602537':'#ffaf67',m.x-1.3,m.y-3.7,2.6,7.4)
      }
    }
    c.restore()
  }
  return { drawLayer, trace }
}
