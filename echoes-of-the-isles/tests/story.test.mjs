import test from 'node:test'
import assert from 'node:assert/strict'
import { people, places, strands, before, after, feathers, ends } from '../story.js'

test('each story route has a companion, destination and two dialogue sequences', () => {
  assert.equal(new Set(strands).size, 3)
  for (const id of strands) {
    assert.equal(people[id].id, id)
    assert.ok(places[id].name)
    for (const lines of [before[id], after[id]]) {
      assert.ok(lines.length)
      for (const [speaker, text] of lines) {
        assert.ok(speaker === -1 || people[speaker])
        assert.ok(text.trim())
      }
    }
  }
})

test('collection and ending counts match the journal', () => {
  assert.equal(new Set(feathers.map(([x, z]) => [x, z].join(','))).size, 24)
  assert.equal(new Set(ends.map(([title]) => title)).size, 3)
  assert.equal(people.length, 6)
})
