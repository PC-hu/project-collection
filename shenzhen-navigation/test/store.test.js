import test from 'node:test'
import assert from 'node:assert/strict'
import { readEdits } from '../src/store.js'

const from = [113.964, 22.528], to = [114.23, 22.539]
const snapshot = edits => ({ format: 1, graph: 'v1', edits })

test('backup references use the exact same graph and never trust display names or geometry', () => {
  const record = snapshot([
    { type: 'road', id: 1, coordinates: [1, 2] },
    { type: 'node', id: 1, name: 'old label' },
    { type: 'virtual', from, to, distance: -10 },
  ])
  assert.deepEqual(readEdits(record, 'v1'), [
    { type: 'road', id: 1 }, { type: 'node', id: 1 }, { type: 'virtual', from, to },
  ])
  assert.throws(() => readEdits(record, 'v2'), /版本不匹配/)
})

test('reject the entire import on invalid points, IDs, or a duplicated bidirectional edit', () => {
  const valid = { type: 'virtual', from, to }
  for (const item of [
    null, { type: 'road', id: -1 }, { type: 'node', id: 3.14 },
    { type: 'virtual', from: to, to: from }, { ...valid, from: to },
    { ...valid, to: [0, 0] }, { ...valid, to: [113.9, NaN] },
  ]) {
    assert.throws(() => readEdits(snapshot([valid, item]), 'v1'))
  }
  assert.throws(() => readEdits(snapshot(Array(1001).fill(valid)), 'v1'), /1000/)
})
