// The top board starts at row 4 here. Keep the overhang to record whole pieces.
export const photo = [
  [
    '........A..',
    '.....B.AA..',
    '....BB..AA.',
    'CCCBBD.DA..',
    'ECFFFDDDH..',
    'ECFGGDIDHHH',
    'ECJGGIIIH..',
    'EEJKKILIM..',
    'NJJJKLLLM..',
    'NNJOK1LMMM.',
    'NNOOKKP.M..',
    '2N34PPPPM..',
  ],
  [
    'aaabccdef',
    'agabcddef',
    'gggb5deef',
    'gggbhiijj',
    'kgmlhhijj',
    'kmmlhhioj',
    'kmmnhiioj',
    'knnnppqoo',
    'knnppqqqo',
  ],
]

export function readGrid(rows) {
  const groups = {}
  rows.forEach((row, y) => [...row].forEach((id, x) => {
    if (id !== '.') (groups[id] ??= []).push([x, y])
  }))
  return groups
}

export function normalize(cells) {
  const [left, top] = [0, 1].map(k => Math.min(...cells.map(c => c[k])))
  return cells.map(([x, y]) => [x - left, y - top]).sort(([x,y], [a,b]) => y - b || x - a)
}

export function turn(cells, flip = false) {
  return normalize(cells.map(([x, y]) => flip ? [-x, y] : [-y, x]))
}

export const shapes = Object.fromEntries(
  Object.entries(readGrid(photo.flat())).map(([id, cells]) => [id, normalize(cells)])
)

export function dimensions(cells) {
  return [0, 1].map(k => Math.max(...cells.map(c => c[k])) + 1)
}

export function connected(cells) {
  if (!cells.length) return false
  const seen = new Set([cells[0]])
  for (const [x,y] of seen) {
    for (const cell of cells) {
      if (Math.abs(x-cell[0]) + Math.abs(y-cell[1]) === 1) seen.add(cell)
    }
  }
  return seen.size === cells.length
}

export function onGrid(rows, board) {
  return Object.entries(readGrid(rows)).map(([id, cells]) => {
    const [x,y] = [0,1].map(k => Math.min(...cells.map(c => c[k])))
    return { id, cells: normalize(cells), x, y, board }
  })
}

export function arrange(grids, custom = []) {
  const pieces = grids.flatMap(onGrid)
  for (const [id, cells] of Object.entries(shapes)) {
    if (!pieces.some(p => p.id === id)) pieces.push({ id, cells, board: -1 })
  }
  return pieces.concat(custom.map(p => ({ ...p, board: -1 })))
}

export function fits(pieces, candidate) {
  const occupied = new Set()
  for (const p of pieces) {
    if (p.board !== candidate.board || p.id === candidate.id) continue
    for (const [x,y] of p.cells) occupied.add((p.y+y)*9 + p.x+x)
  }
  return candidate.cells.every(([dx,dy]) => {
    const x = candidate.x+dx, y = candidate.y+dy
    return x >= 0 && y >= 0 && x < 9 && y < 9 && !occupied.has(y*9+x)
  })
}
