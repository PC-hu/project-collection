import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import validator from 'gltf-validator'
const data = readFileSync('dist/S1.glb')
const { issues } = await validator.validateBytes(data)
assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages))
const zip = unzipSync(readFileSync('dist/S1.zip'))
for (const file of ['S1.glb','S1.blend','S1.html','S1-front.png','S1-side.png','S1-rear.png']) {
  assert(readFileSync('dist/'+file).equals(zip['S1/'+file]), file)
}
assert(readFileSync('dist/S1.html','utf8').includes(data.toString('base64')))
console.log('GLB, offline model and ZIP verified')
