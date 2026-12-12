// All drawings are centred at (0, 0) with a labelled span of 2 units.
// Background stars, glows and instrument marks are decorative.
function random(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}
function disc(c, x, y, r, fill, ry = r) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x,y,r,ry,0,0,2*Math.PI)
  c.fill()
}
function line(c, color, width, ...coords) {
  c.beginPath()
  c.strokeStyle = color
  c.lineWidth = width
  for (let i=0;i<coords.length;i+=2) c.lineTo(coords[i],coords[i+1])
  c.stroke()
}
function ring(c, radius, color, width, y = radius) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.ellipse(0,0,radius,y,0,0,Math.PI*2)
  c.stroke()
}
function gradient(c,x,y,r,stops) {
  const g = c.createRadialGradient(x,y,0,x,y,r)
  stops.forEach(([t,col])=>g.addColorStop(t,col))
  return g
}
function glow(c,x,y,r,color) {
  disc(c,x,y,r,gradient(c,x,y,r,[[0,color],[1,color.slice(0,7)+'00']]))
}
function surface(w,h=w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')
}

export function sky(canvas) {
  const {width:w,height:h} = canvas, c = canvas.getContext('2d')
  const rand = random(293)
  c.fillStyle = '#040810'
  c.fillRect(0,0,w,h)
  c.globalCompositeOperation = 'screen'
  const size = Math.max(w,h)
  glow(c,w*.63,h*.42,size*.57,'#0c326060')
  for (let i=0;i<1200;i++) {
    const x = rand(), spread = rand()+rand()+rand()-1.5
    const y = .8 - x*.52 + spread*.23 + .08*Math.sin(8*x)
    glow(c,x*w,y*h,size*(.008+rand()**3*.12),i%3 ? '#13468605':'#5865ad06')
  }
  for (let i=0;i<w*h/320;i++) {
    const x = rand()*w, y = rand()*h, v = rand()**6
    c.globalAlpha = .12+.77*v
    const r = (.22+rand()*.55+v*.48)*Math.min(devicePixelRatio,1.6)
    if (v>.93) {
      glow(c,x,y,r*5,'#559bff66')
      if (v>.988) {
        line(c,'#82baff90',.55,x-r*5,y,x+r*5,y)
        line(c,'#82baff90',.55,x,y-r*5,x,y+r*5)
      }
    }
    disc(c,x,y,r, i%5 ? '#c4ddff' : '#ffeacf')
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
}

export const globe = new Image()
globe.src = new URL('./earth.jpg',import.meta.url).href

// Orthographic projection of NASA Blue Marble with a tilted light source.
function earth(c) {
  const n = 1024
  const map = surface(globe.naturalWidth,globe.naturalHeight)
  map.drawImage(globe,0,0)
  const {width:w,height:h} = map.canvas
  const tex = map.getImageData(0,0,w,h).data
  const ctx = surface(n), frame = ctx.createImageData(n,n)
  for (let i=0;i<n*n;i++) {
    const x = (i%n+.5)*2/n-1, y = (Math.floor(i/n)+.5)*2/n-1
    if (x*x+y*y>=1) continue
    const z = Math.sqrt(1-x*x-y*y)
    const lon = Math.atan2(x,z*.96+y*.28) + 1.32
    const lat = Math.asin(y*.96-z*.28)
    const j = 4*(Math.floor((.5+lat/Math.PI)*h)*w + Math.floor((.5+lon/(2*Math.PI))*w)%w)
    const sun = .4*z-.76*x-.54*y
    const light = .022+.95*Math.max(0,sun+.08)**.58
    const edge = (1-z)**3 * Math.max(.12,sun+.34)
    const air = (1-z)**1.6 * Math.max(.08,sun+.38)
    frame.data[4*i]   = tex[j]*light*.88 + 95*edge + 1
    frame.data[4*i+1] = tex[j+1]*light*1.01 + 130*air + 4
    frame.data[4*i+2] = tex[j+2]*light*1.24 + 270*air + 12 + 19*light
    frame.data[4*i+3] = 255
  }
  ctx.putImageData(frame,0,0)
  disc(c,0,0,1.47,gradient(c,0,0,1.47,[[0,'#00000000'],[.678,'#62caffde'],[.69,'#398dff88'],[.73,'#1167dd36'],[1,'#105ad000']]))
  c.drawImage(ctx.canvas,-1,-1,2,2)
  ring(c,1,'#aadfff65',.003)
}

function cosmos(c,universe,rand) {
  c.rotate(-.36)
  c.scale(1,universe ? 1 : .58)
  disc(c,0,0,1,gradient(c,0,0,1,[[0,'#5070bb77'],[.85,'#45368622'],[1,'#74aaff55']]))
  c.globalCompositeOperation = 'lighter'
  for (let i=0;i< (universe?650:320);i++) {
    const r = rand()**.75 * .95
    const a = universe ? rand()*Math.PI*2 : (i%4)*Math.PI/2 + 5*r + rand()*.53
    const x = r*Math.cos(a), y = r*Math.sin(a)
    const color = i%3===0 ? '#f69574':'#6292ff'
    glow(c,x,y,.03+.13*rand(),color+'24')
    for (let j=0;j<60;j++) {
      const t = rand()*Math.PI*2, d=rand()**2*.095
      const u=x+Math.cos(t)*d,v=y+Math.sin(t)*d
      if (u*u+v*v<1) disc(c,u,v,.0005+rand()**6*.005,j%3 ? color+'bb':'#ffefcebb')
    }
  }
  if (!universe) {
    glow(c,0,0,.5,'#ffc388cb')
    glow(c,0,0,.23,'#fffeddff')
  } else ring(c,1,'#9bcdffcc',.004)
}

function ball(c,id,rand) {
  const colors = {
    gold:['#ffffdf','#f4ad45','#712009'], proton:['#fffafa','#c04e97','#340d5e'],
    moon:['#f8f5ee','#908e92','#121622'], sun:['#fffbb3','#ffb528','#f05210'],
    coin:['#f1f6fe','#808fa7','#323e56'], cell:['#6c0b2e','#ff4d57','#8b102d']
  }[id]
  if (id==='sun') glow(c,0,0,1.5,'#ff9320ff')
  const offset = ['sun','cell'].includes(id) ? 0 : -.42
  disc(c,0,0,1,gradient(c,offset,offset,offset ? 1.51 : 1,[[0,colors[0]],[.68,colors[1]],[1,colors[2]]]))
  c.clip()
  for (let i=0;i<12000;i++) {
    const x=rand()*2-1,y=rand()*2-1
    if (id==='moon' && i%65===0) {
      const r = .08*rand()**3
      disc(c,x,y,r,'#ffffff32')
      disc(c,x-.18*r,y-.2*r,r,'#13132555')
    }
    disc(c,x,y,.001+rand()*.013,i%2?'#070a260c':'#ffffff19')
  }
  if (id==='coin') {
    ring(c,.95,'#e8f0ff',.024)
    ring(c,.87,'#59677a',.008)
    c.textAlign='center'
    c.fillStyle='#394462'
    c.font='bold .79px serif'
    c.fillText('10¢',0,.25)
  }
}

function symbol(c,id,rand) {
  if (id==='planck' || id==='quark') {
    for (let i=0;i<19;i++) {
      c.rotate(Math.PI/19)
      ring(c,.94,'#83dfff77',.004,.36)
    }
    glow(c,0,0,.85,'#41c4ff99')
    if (id==='quark') c.setLineDash([.04,.03])
    line(c,'#e4ffff',.01,-1,0,1,0)
    for (const x of [-1,1]) line(c,'#e4ffff',.01,x,-.08,x,.08)
  } else if (id==='dna') {
    for (let i=-15;i<=15;i++) {
      const y=i*.061, x=Math.sin(y*4)*.956
      line(c,'#75cdde',.016,-x,y,x,y)
      disc(c,x,y,.044,'#44d9bf')
      disc(c,-x,y,.044,'#869bff')
    }
  } else if (id==='hair') {
    for (let i=0;i<540;i++) {
      const x=rand()*2-1
      line(c,i%3?'#d39a63':'#633626',.009,x,-.91,x,.91)
    }
  } else if (id==='ant') {
    for (const s of [-1,1]) {
      for (let i=-1;i<=1;i++) line(c,'#f9ab5d',.024,.12,0,i*.41,.42*s,i*.68,.69*s)
      line(c,'#ffb755',.014,.84,.1*s,1.04,.27*s,1.22,.24*s)
    }
    for(const [x,r] of [[-.59,.41],[.12,.29],[.72,.28]])
      disc(c,x,0,r,gradient(c,x,-.15,r*1.3,[[0,'#ffcd89'],[1,'#934427']]),r*.82)
  } else if (id==='metre') {
    c.fillStyle='#efcc82'
    c.fillRect(-1,-.13,2,.26)
    for(let i=0;i<=100;i++) {
      const x=i*.02-1
      line(c,'#28251d',.005,x,-.13,x,i%10?-.063:.038)
    }
  } else if (id==='iss') {
    line(c,'#9caabf',.055,-1,0,1,0)
    for(const s of [-1,1]) {
      for(let i=0;i<4;i++) {
        const x=s*(.38+.175*i)
        line(c,'#687cb0',.14,x,-.46,x,.46)
        for(let j=-12;j<=12;j++) line(c,'#eab060',.007,x-.07,j*.036,x+.07,j*.036)
      }
      line(c,'#e2ecfb',.11,0,0,0,s*.34)
      line(c,'#8f9ab0',.094,0,0,s*.24,0)
    }
  } else {
    const color=id==='race'?'#ffab72':'#95ecff'
    line(c,color,.007,-1,0,1,0)
    for (const x of [-1,1]) {
      glow(c,x,0,.25,color+'aa')
      disc(c,x,0,.022,'#ffffff')
    }
    for (let i=1;i<10;i++) {
      const x=i*.2-1
      line(c,color,.006,x,-.028,x,.028)
    }
  }
}

// Bound memory on mobile. Only nearby illustrations need full resolution.
const cache = new Map()
export function illustration(id) {
  if (cache.has(id)) return cache.get(id)
  if (id==='earth' && !globe.naturalWidth) return null
  const c = surface(id==='earth'?1536:900)
  const rand = random(33)
  c.translate(c.canvas.width/2,c.canvas.height/2)
  c.scale(c.canvas.width/3,c.canvas.height/3)
  if (id==='earth') earth(c)
  else if (id==='galaxy' || id==='universe') cosmos(c,id==='universe',rand)
  else if (['gold','proton','moon','sun','coin','cell'].includes(id)) ball(c,id,rand)
  else symbol(c,id,rand)
  if (cache.size>=5) cache.delete([...cache.keys()].find(key => key!=='earth'))
  cache.set(id,c.canvas)
  return c.canvas
}
