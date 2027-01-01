import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, connected, fits, normalize, photo, shapes, turn } from './src/pieces.js'
import { mirrored, patch } from './src/fabric.js'
import { presets } from './src/presets.js'

test('photo area includes all spilled cells and five individual squares', () => {
  assert.deepEqual(photo.map(g => g.join('').replaceAll('.', '').length), [90,81])
  const areas = Object.values(shapes).map(cells => cells.length)
  assert.equal(areas.length,38)
  assert.equal(areas.filter(n => n===1).length,5)
  assert.equal(Math.max(...areas),8)
  assert.ok(Object.values(shapes).every(connected))
})

for (const [index, grids] of presets.entries()) {
  test('preset '+(index+1)+' covers both boards with 36 distinct original pieces', () => {
    const pieces = arrange(grids)
    assert.equal(pieces.length,38)
    assert.equal(new Set(pieces.map(p => p.id)).size,38)
    const left = pieces.filter(p => p.board === -1)
    assert.equal(left.length,2)
    assert.equal(left[0].cells.length + left[1].cells.length,9)
    if (index<2) assert.deepEqual(grids[1],photo[1])
    const flipped = []
    for (const p of pieces) {
      if (mirrored(p,shapes[p.id])) {
        flipped.push(p.id)
        assert.ok(!mirrored(p,turn(shapes[p.id],true)))
      }
      if (p.board!==-1) assert.ok(fits(pieces,p))
    }
    assert.deepEqual(flipped,index===1 ? ['F'] : [])
    for (let board = 0; board < 2; board++) {
      const area = pieces.filter(p => p.board === board).flatMap(p => p.cells)
      assert.equal(area.length,81)
    }
  })
}

test('collision, boundary and movement between boards', () => {
  const [a,b] = [{id:'A',board:0,cells:shapes.A,x:0,y:0}, {id:'B',board:0,cells:shapes.B,x:0,y:0}]
  assert.ok(!fits([a],b))
  assert.ok(fits([a],{...b,board:1}))
  assert.ok(fits([a],{...a,x:6,y:5}))
  for (const [x,y] of [[7,5],[6,6],[-1,0],[0,-1]]) assert.ok(!fits([],{...a,x,y}))
})

test('custom shapes need shared edges and can contain holes', () => {
  assert.ok(!connected([]))
  assert.ok(!connected([[0,0],[1,1]]))
  const ring = normalize([[2,2],[3,2],[4,2],[4,3],[4,4],[3,4],[2,4],[2,3]])
  assert.ok(connected(ring))
  assert.doesNotThrow(() => patch({cells:ring,id:'X1',fabric:'G'}))
  const large = Array.from({length:81},(_,i)=>[i%9,Math.floor(i/9)])
  assert.ok(fits([],{cells:large,board:0,x:0,y:0}))
  assert.ok(connected(large))
  assert.deepEqual(turn(turn(shapes.F,true),true),shapes.F)
  assert.deepEqual(turn(turn(turn(turn(shapes.K)))),shapes.K)
})
