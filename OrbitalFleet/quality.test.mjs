import test from 'node:test'
import assert from 'node:assert/strict'
import { renderQuality } from './src/quality.mjs'

test('manual quality presets preserve original high quality and apply fixed caps',()=>{
  assert.deepEqual(renderQuality('high',2,1920,1080),{pixelRatio:1.5,multisample:true})
  assert.deepEqual(renderQuality('balanced',2,1920,1080),{pixelRatio:.75,multisample:true})
  assert.deepEqual(renderQuality('low',2,1920,1080),{pixelRatio:800/1920,multisample:false})
  assert.deepEqual(renderQuality('invalid',2,1920,1080),renderQuality('high',2,1920,1080))
})

test('4K preset supports native and Retina 4K viewports without exceeding 4K',()=>{
  assert.deepEqual(renderQuality('ultra',1,3840,2160),{pixelRatio:1,multisample:true})
  assert.deepEqual(renderQuality('ultra',2,1920,1080),{pixelRatio:2,multisample:true})
  assert.deepEqual(renderQuality('ultra',2,2560,1440),{pixelRatio:1.5,multisample:true})
})
