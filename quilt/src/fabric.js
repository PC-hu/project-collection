import { dimensions, turn } from './pieces.js'

export const fabrics = {
  A:['#ac634a','check'], B:['#3f9884','sprig'], C:['#f5bf4c','check'],
  D:['#e88442','daisy'], E:['#c75052','dot'], F:['#78aa83','check'],
  G:['#e36051','flower'], H:['#e37589','dot'], I:['#f6dcb0','rose'],
  J:['#ffe7c9','rose'], K:['#efa047','stripe'], L:['#58ab97','flower'],
  M:['#9264a0','check'], N:['#487baf','stripe'], O:['#589569','stripe'],
  P:['#337f74','dot'],
  a:['#88b571','flower'], b:['#ed7154','dot'], c:['#9465a6','sprig'],
  d:['#45a99e','dot'], e:['#c4444a','flower'], f:['#f09b45','check'],
  g:['#aa81b1','stripe'], h:['#50a3cc','check'], i:['#548f69','sprig'],
  j:['#df564e','check'], k:['#516899','dot'], l:['#ffe6bf','stripeRed'],
  m:['#f38970','check'], n:['#f3bf64','daisy'], o:['#ffe1bf','rose'],
  p:['#418977','stripe'], q:['#8966a2','flower'],
}
export const swatches = ['G','K','C','a','L','h','N','M','H','J']
const cream = '#fff9dc'

function bloom(x, y, size, color, center) {
  const petals = [0,72,144,216,288].map(angle =>
    `<ellipse cy="-6" rx="3.6" ry="5.2" transform="rotate(${angle})"/>`).join('')
  return `<g transform="translate(${x} ${y}) scale(${size})" fill="${color}">${petals}<circle r="3.6" fill="${center}"/></g>`
}

const motifs = {
  check: [40, '<path d="M0 10H40M10 0V40" stroke="#fff5dd" stroke-width="20" stroke-opacity=".24"/>'],
  dot: [42, '<g fill="#fff9e4" opacity=".72"><circle cx="10" cy="10" r="5.5"/><circle cx="31" cy="31" r="5.5"/></g>'],
  stripe: [36, '<path d="M-9 9L9 -9 M-9 45L45 -9 M27 45L45 27" stroke="#fff5df" opacity=".34" stroke-width="10"/>'],
  flower: [62, bloom(16,16,1,cream,'#f2b236') + bloom(47,47,.74,cream,'#ffc457') +
    '<path d="M45 17h6m-3 -3v6M14 48h6m-3 -3v6" fill="none" stroke="#fff2d1" stroke-width="2.5"/>'],
  daisy: [56, bloom(14,14,.78,cream,'#df7446') + bloom(42,42,.78,cream,'#df7446')],
  rose: [67, bloom(18,18,.94,'#e0796a','#ffefb0')+bloom(51,51,.78,'#ea8c78','#fff2ae')+
    '<path d="M24 30q16 0 15-10-12 0-15 10M58 39q8-2 6-11-10 5-6 11" fill="#7da477"/>'],
  sprig: [54, '<path d="M22 40Q11 22 36 10M22 37Q40 36 39 24M20 30Q9 29 8 17" stroke="#fff8d4" fill="none" stroke-width="3" stroke-linecap="round"/><g fill="#fff8d4"><circle cx="35" cy="11" r="4"/><circle cx="8" cy="17" r="4"/><circle cx="39" cy="24" r="4"/></g>'],
  gift: [100, bloom(50,50,2.95,'#ffda73','#b76a33')],
}
motifs.stripeRed = [36,motifs.stripe[1].replace('#fff5df','#df5543').replace('.34','.61')]

export function definitions() {
  return `<defs>
    ${Object.entries(motifs).map(([name,[size,path]]) =>
      `<pattern id="${name}" patternUnits="userSpaceOnUse" width="${size}" height="${size}">${path}</pattern>`).join('')}
    <pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse">
      <path d="M0 100V0H100" stroke="#5a3526" opacity=".32" fill="none" stroke-width="3"/>
      <path d="M2 100V2H100" stroke="#fff" opacity=".28" fill="none" stroke-width="2"/>
    </pattern>
    <linearGradient id="puff" x2="0.25" y2="1"><stop stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#381a0c" stop-opacity=".09"/></linearGradient>
    <radialGradient id="shell"><stop stop-color="#efc888"/><stop offset=".76" stop-color="#f8d9a3"/><stop offset=".84" stop-color="#fff3cc"/><stop offset="1" stop-color="#e5ae67"/></radialGradient>
    <g id="button">
      <circle cy="3" r="20" fill="#452113" opacity=".44"/>
      <circle r="19" fill="url(#shell)" stroke="#844824" stroke-width="1.5"/>
      <circle r="13" fill="none" stroke="#b98450" stroke-width="1.5"/>
      <path d="M-6 -5L5 5M-6 5L5 -5" stroke="#70442d" stroke-width="6" stroke-dasharray=".1 15" stroke-linecap="round"/>
      <path d="M-6 -5L5 5M-6 5L5 -5" stroke="#fff8dd" stroke-width="2.8" stroke-linecap="round"/>
    </g>
  </defs>`
}

// Follow exposed cell edges clockwise. Keeping the fabric to the right
// also traces holes correctly. Offset every corner for the stitched inset.
function outline(cells, inset) {
  const edges = []
  const occupied = new Set(cells.map(String))
  for (const [x,y] of cells) {
    if (!occupied.has([x,y-1].join())) edges.push([x,y,1,0])
    if (!occupied.has([x+1,y].join())) edges.push([x+1,y,0,1])
    if (!occupied.has([x,y+1].join())) edges.push([x+1,y+1,-1,0])
    if (!occupied.has([x-1,y].join())) edges.push([x,y+1,0,-1])
  }
  let path = ''
  while (edges.length) {
    let edge = edges[0]
    const start = edge, corners = []
    do {
      const [x,y,u,v] = edge
      const options = edges.filter(([a,b]) => a===x+u && b===y+v)
      const next = options.find(([, ,a,b]) => a===-v && b===u) || options[0]
      if (next !== start) edges.splice(edges.indexOf(next), 1)
      const [a,b,s,t] = next
      if (u!==s || v!==t) corners.push([a*100-(v+t)*inset,b*100+(s+u)*inset,u,v,s,t])
      edge = next
    } while (edge !== start)
    edges.shift()
    const r = 9
    path += corners.map(([x,y,u,v,s,t],i) =>
      `${i?'L':'M'}${x-u*r},${y-v*r}Q${x},${y} ${x+s*r},${y+t*r}`).join('') + 'Z'
  }
  return path
}

export function serial(id) {
  const index = 'ABCDEFGHIJKLMNOPabcdefghijklmnopq12345'.indexOf(id)
  return index === -1 ? id : String(index + 1).padStart(2, '0')
}

export function mirrored(piece, original) {
  let face = original
  for (let n = 0; n < 4; n++) {
    if (String(face) === String(piece.cells)) return false
    face = turn(face)
  }
  return true
}

export function patch(p, numbered = false, selected = false) {
  const [color, pattern] = fabrics[p.fabric || p.id] || ['#598dc2','gift']
  const path = outline(p.cells, 3)
  const [w,h] = dimensions(p.cells)
  const distance = ([x,y]) => (x+.5-w/2)**2 + (y+.5-h/2)**2
  const [cx,cy] = p.cells.reduce((a,b) => distance(a) <= distance(b) ? a : b)
  const button = p.cells.length >= 4 && !'DJKmibk'.includes(p.id)
  const label = numbered ? `<rect x="-38" y="-28" width="76" height="56" rx="18" fill="#fff9ec" stroke="#553421" stroke-width="3"/><text fill="#49322b" text-anchor="middle" y="15" font-size="${p.id.length>2?28:42}" font-family="sans-serif" font-weight="700">${serial(p.id)}</text>`
    : button ? '<use href="#button"/>' : ''
  return `<g data-id="${p.id}" transform="translate(${(p.x||0)*100},${(p.y||0)*100})">
    <path d="${path}" stroke="#593829" stroke-width="6" fill="${color}"/>
    <path d="${path}" fill="url(#${pattern})" opacity=".88"/>
    <path d="${path}" fill="url(#puff)" stroke="#44200c" stroke-opacity=".17" stroke-width="7"/>
    <path d="${path}" fill="url(#grid)"/>
    <path d="${outline(p.cells,11)}" stroke="#fffbea" stroke-width="3" stroke-linecap="round" stroke-dasharray="8 7" stroke-opacity=".88" fill="none"/>
    <g transform="translate(${cx*100+50},${cy*100+50})">${label}</g>
    ${selected ? `<path d="${path}" fill="#fff" fill-opacity=".12" stroke="#372214" stroke-width="13"/><path d="${path}" fill="none" stroke="#fff" stroke-width="7"/>` : ''}
  </g>`
}
