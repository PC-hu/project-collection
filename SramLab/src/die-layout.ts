import type { CircuitPart, Wire } from './circuit-parts'
import type { ComputerCircuit } from './computer-netlist'
import type { Point, Rect } from './computer-layout'
import type { Mos } from './netlist'

// Integer drawing grid. M1 runs north/south, M2 east/west. The coordinates
// are educational units, not dimensions from a fabrication process.
export const contacts = ['gate', 'a', 'b'] as const
export type Contact = typeof contacts[number]
export type PlacedMos = Point & {
  device: Mos<Wire>
  block: DieBlock
  pins: Record<Contact, Point>
}
export type DieBlock = {
  part: CircuitPart
  parent?: DieBlock
  devices: PlacedMos[]
  bounds: Rect
}
export type DieRegion = {
  name: string
  label: string
  color: string
  blocks: DieBlock[]
  bounds: Rect
  devices: PlacedMos[]
}
export type Landing = Point & { net: Wire }
export type End = Landing & { mos: PlacedMos; pin: Contact }
export type Track = Landing & { end: number; layer: 3 | 4 }
export type Route = {
  net: Wire
  ends: End[]
  pads: Landing[]
  tracks: Track[]
  vias: Landing[]
  bounds: Rect
}
export type DieLayout = ReturnType<typeof buildDieLayout>

const pitch = 20
const memoryColumns = 36, cpuColumns = 56
const columns = memoryColumns + cpuColumns
const pinX = { a: -5, gate: 0, b: 5 }
const empty = (): Rect => ({ x: 0, y: 0, width: 0, height: 0 })

export function envelope(points: Point[], padX = 0, padY = padX): Rect {
  if (!points.length) return empty()
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const {x,y} of points) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  return {x:left-padX, y:top-padY, width:right-left+2*padX, height:bottom-top+2*padY}
}

export function center(r: Rect): Point {
  return { x: r.x + r.width/2, y: r.y + r.height/2 }
}

export function inside(r: Rect, p: Point, margin=0) {
  return p.x>=r.x-margin && p.x<=r.x+r.width+margin && p.y>=r.y-margin && p.y<=r.y+r.height+margin
}

type Tap = { route: Route; points: Landing[]; lo: number; hi: number; lane: number; y: number }
type Stripe = { taps: Map<Wire,Tap>; devices: PlacedMos[]; top: number; bottom: number; gap: number }
type Trunk = { route: Route; rows: number[]; x: number }

export function buildDieLayout(circuit: ComputerCircuit) {
  const devices = new Map<string, PlacedMos>()
  const blocks = new Map<string, DieBlock>()
  const routes = new Map<Wire,Route>()
  const pads: Landing[] = []
  const stripes: Stripe[] = []
  const trunks = new Map<Wire,Trunk>()

  function collect(part: CircuitPart, parent?: DieBlock): DieBlock {
    const block: DieBlock = { part, parent, devices: [], bounds: empty() }
    blocks.set(part.id, block)
    for (const device of part.devices) {
      const mos: PlacedMos = { device, block, x:0, y:0,
        pins:{gate:{x:0,y:0},a:{x:0,y:0},b:{x:0,y:0}} }
      devices.set(device.id, mos)
      block.devices.push(mos)
    }
    for (const child of part.children) block.devices.push(...collect(child,block).devices)
    return block
  }
  collect(circuit.map)
  for (const net of circuit.nets) {
    routes.set(net, { net, ends:[], pads:[], tracks:[], vias:[], bounds:empty() })
  }

  function stripe(index:number) {
    return stripes[index] ??= {taps:new Map<Wire,Tap>(), devices:[], top:0, bottom:0, gap:0} as Stripe
  }
  function attach(row:number, point:Landing) {
    const route = routes.get(point.net)!
    const taps = stripe(row).taps
    let tap = taps.get(point.net)
    if (!tap) {
      tap = { route, points:[], lo:Infinity, hi:-Infinity, lane:0, y:0 }
      taps.set(point.net, tap)
      let trunk = trunks.get(point.net)
      if (!trunk) {
        trunk = {route,rows:[],x:0}
        trunks.set(point.net, trunk)
      }
      trunk.rows.push(row)
    }
    tap.points.push(point)
    tap.lo = Math.min(tap.lo, point.x)
    tap.hi = Math.max(tap.hi, point.x)
  }
  function place(mos:PlacedMos, col:number, row:number) {
    stripe(row).devices.push(mos)
    mos.x = 30 + col*pitch + (col>=memoryColumns ? 22:0)
    for (const pin of contacts) {
      const end:End = {mos,pin,x:mos.x+pinX[pin],y:0,net:mos.device[pin]}
      mos.pins[pin]=end
      routes.get(end.net)!.ends.push(end)
      attach(row,end)
    }
  }

  // Reserve regular footprints for repeated structures. Other devices retain
  // hierarchy order, including the peripheral gates and the word decoders.
  const regions:DieRegion[]=[]
  const regionRows: { start:number; end:number; left:boolean }[]=[]
  const nextRow=[1,1]
  function pack(name:string,label:string,color:string,ids:string[],left=false) {
    const members = ids.map(id=>blocks.get(id)!)
    const list = members.flatMap(block=>block.devices)
    const region = {name,label,color,blocks:members,devices:list,bounds:empty()}
    const width = left ? memoryColumns : cpuColumns
    const start = nextRow[left?0:1]
    const fixed = new Map<number,PlacedMos>()
    const used = new Set<PlacedMos>()
    const reserve = (m:PlacedMos, row:number,col:number)=>{
      fixed.set(row*width+col,m)
      used.add(m)
    }
    if (ids.includes('ram')) {
      circuit.memory.ram.cells.forEach((row,r)=>row.forEach((cell,c)=>{
        const {A_Q,N_Q,P_Q,A_QB,N_QB,P_QB} = cell.mos
        ;[A_Q,N_Q,P_Q,A_QB,N_QB,P_QB].forEach((id,j)=>reserve(devices.get(id)!,r*2+Math.floor(j/3),c*3+j%3))
      }))
    } else if (ids.includes('rom')) {
      circuit.memory.rom.taps.forEach((row,r)=>row.forEach((id,c)=>
        reserve(devices.get(id)!,r%16,Math.floor(r/16)*8+c)))
    } else if (ids.includes('alu')) {
      const slice = width/8
      for(let bit=0;bit<8;bit++) blocks.get('alu.b'+bit)!.devices.forEach((m,i)=>
        reserve(m,Math.floor(i/slice),bit*slice+i%slice))
    }
    const loose=list.filter(m=>!used.has(m))
    const slots=Math.max(list.length, ...Array.from(fixed.keys(),n=>n+1))
    let cursor=0
    for(let i=0;i<slots;i++){
      const m=fixed.get(i) ?? loose[cursor++]
      if(m) place(m,(left?0:memoryColumns)+i%width,start+Math.floor(i/width))
    }
    const end=start+Math.ceil(slots/width)-1
    stripe(start).gap=10
    nextRow[left?0:1]=end+1
    regions.push(region)
    regionRows.push({start,end,left})
  }

  pack('程序存储器','ROM','#e8b464',['rom','memory-decode'],true)
  pack('静态存储器','SRAM','#48dfbb',['ram'],true)
  pack('控制与数据通路','控制器','#b29ee6',['control','datapath'])
  pack('算术逻辑单元','ALU','#f7966a',['alu'])
  pack('寄存器组','寄存器','#78b8e8',['pc','ir','op','acc','regb','sc','zero','carry','halt'])
  pack('时钟与输入输出','I/O','#e5c287',['clock','switches','led'])
  const last=Math.max(...nextRow)
  const {switches,...clock}=circuit.pins
  const chipWidth=columns*pitch+62
  function padRow(row:number,nets:readonly Wire[]){
    nets.forEach((net,i)=>{
      const pad={x:Math.round(chipWidth*(i+.5)/nets.length),y:0,net}
      pads.push(pad)
      routes.get(net)!.pads.push(pad)
      attach(row,pad)
    })
  }
  padRow(0,[circuit.memory.pins.vdd,...Object.values(clock),...switches.slice(0,4)])
  padRow(last,[circuit.memory.pins.gnd,...circuit.registers.LED,...switches.slice(4)])

  // A trunk occupies one free vertical lane from its first to its last row.
  // Slots never coincide with the gate or diffusion contact columns.
  const lanes: {x:number; through:number}[]=[]
  for(let col=0;col<columns;col++){
    const x=30+col*pitch+(col>=memoryColumns?22:0)
    for(const offset of [-10,-8,-3,3,8])lanes.push({x:x+offset,through:-1})
  }
  const multi=[...trunks.values()].filter(t=>t.rows.length>1)
  for(const trunk of multi) trunk.rows.sort((a,b)=>a-b)
  multi.sort((a,b)=>a.rows[0]-b.rows[0] || b.rows.length-a.rows.length)
  let width=chipWidth
  for(const {route,rows} of multi) {
    const taps=rows.map(i=>stripes[i].taps.get(route.net)!)
    const ideal=taps.map(t=>(t.lo+t.hi)/2).sort((a,b)=>a-b)[Math.floor(taps.length/2)]
    let chosen:typeof lanes[number] | undefined
    for(const lane of lanes) {
      if(lane.through>=rows[0])continue
      // Edge pads have their own M1 lead at arbitrary x, outside the core.
      if (rows[0]===0 && [...stripes[0].taps.values()].some(t=>Math.abs(t.lo-lane.x)<2)) continue
      if (rows.at(-1)===last && [...stripes[last].taps.values()].some(t=>Math.abs(t.lo-lane.x)<2)) continue
      if(!chosen || Math.abs(lane.x-ideal)<Math.abs(chosen.x-ideal))chosen=lane
    }
    if (!chosen) {
      chosen={x:width-10,through:-1}
      width+=3
      lanes.push(chosen)
    }
    chosen.through=rows.at(-1)!
    trunks.get(route.net)!.x=chosen.x
    for(const t of taps){
      t.lo=Math.min(t.lo,chosen.x)
      t.hi=Math.max(t.hi,chosen.x)
    }
  }

  // Each row has an expandable M2 channel. Non-overlapping horizontal
  // intervals can share a track. Every contact reaches its track on M1.
  let y=64
  for (const [index,row] of stripes.entries()){
    y+=row.gap
    row.top=y
    const lanes:number[]=[]
    const taps=[...row.taps.values()].sort((a,b)=>a.lo-b.lo || a.hi-b.hi)
    for(const t of taps){
      let slot=lanes.findIndex(end=>end+2<=t.lo)
      if(slot===-1)slot=lanes.length
      lanes[slot]=t.hi
      t.lane=slot
      t.y=y+2+slot*2
    }
    y+=lanes.length*2+3
    if(index===0 || index===last){
      for (const t of taps) for(const pad of t.points)pad.y=index===0 ? 33:y+32
    } else {
      for(const mos of row.devices){
        mos.y=y+8
        for(const pin of contacts)mos.pins[pin].y=mos.y+(pin==='gate'?-6:0)
      }
      y+=16
    }
    row.bottom=y
    for(const t of taps){
      if(t.lo===t.hi)continue // A single isolated contact.
      const {route}=t
      route.tracks.push({net:route.net,layer:4,x:t.lo,y:t.y,end:t.hi})
      for(const p of t.points){
        route.tracks.push({net:p.net,layer:3,x:p.x,y:p.y,end:t.y})
        route.vias.push({x:p.x,y:t.y,net:p.net})
      }
    }
  }
  for (const {route,rows,x} of multi){
    const ys=rows.map(i=>stripes[i].taps.get(route.net)!.y)
    route.tracks.push({net:route.net,layer:3,x,y:ys[0],end:ys.at(-1)!})
    for(const yy of ys)route.vias.push({x,y:yy,net:route.net})
  }
  for (const route of routes.values()) route.bounds=envelope([...route.ends,...route.pads,...route.vias],3)
  for (const b of blocks.values()) b.bounds=envelope(b.devices,9,8)
  regions.forEach((r,i)=>{
    const {start,end,left}=regionRows[i]
    const top=stripes[start].top
    r.bounds={x:left?17:memoryColumns*pitch+39,y:top,width:(left?memoryColumns:cpuColumns)*pitch+6,
      height:stripes[end].bottom-top}
  })
  return {circuit, devices, blocks, regions, pads, routes, width, height:y+64}
}
