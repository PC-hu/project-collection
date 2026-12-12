import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3 } from 'three'
import { unzipSync } from 'fflate'
import { createModel } from './model.js'

const { object } = createModel()
const box = new Box3().setFromObject(object)
assert(!box.isEmpty() && [...box.min, ...box.max].every(Number.isFinite))
for (const page of ['index', '{{slug}}']) {
  const html = readFileSync('dist/' + page + '.html', 'utf8')
  assert(html.includes('three.js authors') && !html.includes('<!-- THREE_KIT -->'))
  assert.equal(html.includes('id="offline"'), page === 'index')
}
const files = unzipSync(readFileSync('dist/{{slug}}-source.zip'))
assert(files['three-kit/viewer.js'] && files['three-kit/build.mjs'])
assert(readFileSync('model.js').equals(files['model.js']))
console.log('模型包围盒、网页、离线版和源码包已通过检查')
