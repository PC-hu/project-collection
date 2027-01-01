// Offline exact cover. Columns are squares and piece IDs. Each row places
// one piece, using translations, quarter turns and optional reflections.
import { dimensions, photo, readGrid, shapes, turn } from './src/pieces.js'

const boards = photo.map(rows => rows.slice(-9).map(row => row.slice(0, 9)))
const upper = 'ABCDEFGHIJKLMNOP1234'
function solve(ids, fixed = '', seed = 1, flip = false) {
  const choices = new Map()
  function add(id, cells) {
    const row = [id, ...cells.map(([x, y]) => y * 9 + x)]
    for (const key of row) {
      if (!choices.has(key)) choices.set(key, new Set())
      choices.get(key).add(row)
    }
  }
  const original = readGrid(boards[0])
  for (const id of ids) {
    if (fixed.includes(id)) {
      add(id, original[id])
      continue
    }
    const faces = [shapes[id]]
    if (flip) faces.push(turn(shapes[id], true))
    const seen = new Set()
    for (const face of faces) {
      let cells = face
      while (!seen.has(String(cells))) {
        seen.add(String(cells))
        const [w,h] = dimensions(cells)
        for (let y = 0; y <= 9-h; y++) {
          for (let x = 0; x <= 9-w; x++) {
            add(id, cells.map(([a,b]) => [x+a,y+b]))
          }
        }
        cells = turn(cells)
      }
    }
  }
  const result = Array(81)
  let budget = 60000
  function search() {
    if (!choices.size) return true
    let best
    for (const rows of choices.values()) {
      if (!best || rows.size < best.size) best = rows
    }
    if (!best.size) return false
    const candidates = [...best]
    const offset = (seed = seed * 16807 % 2147483647) % candidates.length
    for (let i = 0; i < candidates.length; i++) {
      if (--budget < 0) return false
      const row = candidates[(i+offset) % candidates.length]
      const removed = []
      for (const key of row) {
        const entries = choices.get(key)
        choices.delete(key)
        removed.push([key, entries])
        for (const entry of entries) {
          for (const k of entry) choices.get(k)?.delete(entry)
        }
      }
      if (search()) {
        for (const cell of row.slice(1)) result[cell] = row[0]
        return true
      }
      for (const [key, entries] of removed.reverse()) {
        choices.set(key, entries)
        for (const entry of entries) {
          for (const k of entry) choices.get(k)?.add(entry)
        }
      }
    }
  }
  return search() && result.join('').match(/.{9}/g)
}

// Chosen partitions and seeds keep generation fast and reproducible.
const presets = [
  [solve(upper.replace(/[AO]/g, ''), 'EN'), boards[1]],
  [solve(upper.replace(/[AO]/g, ''), 'JCDN', 33, true), boards[1]],
  ...[
    ['ki4hHnKpF3BAJ2OmNE', 'jfPdLgcqbeo1C5aDIG', 11],
    ['jL4qDhMfoNK52mdPnO', 'agEAikJ1e3pICBlbGc', 41],
    ['BCelHqINEdDinph4f5', 'boaFKm3OG2jkLJcPMA', 23],
  ].map(([a,b,seed]) => [solve(a, '', seed), solve(b, '', seed)])
]
if (!presets.flat().every(Boolean)) throw new Error('Search budget exhausted')
console.log('export const presets = ' + JSON.stringify(presets, null, 2))
