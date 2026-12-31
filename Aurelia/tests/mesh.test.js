import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

async function verify(name) {
  const data = await readFile(new URL('../public/'+name+'.glb', import.meta.url))
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
  const parts = scene.children.map(node => node.name).sort()
  assert.deepEqual(parts, ['ForeL','ForeR','HindL','HindR','Thorax'])
  const dimensions = new Box3().setFromObject(scene,true).getSize(new Vector3())
  assert.ok(dimensions.x > .121 && dimensions.x < .125)
  assert.ok(dimensions.y > .071 && dimensions.y < .075)
  assert.ok(dimensions.z > .014)
  let triangles=0, vertices=0, scales=0
  scene.traverse(obj => {
    if (!obj.isMesh) return
    const { index,attributes } = obj.geometry
    const {position,normal,color} = attributes
    assert.equal(index.count % 3,0)
    assert.equal(normal.count,position.count)
    assert.equal(color.count,position.count)
    let maxIndex = 0
    for (const i of index.array) maxIndex=Math.max(maxIndex,i)
    assert.ok(maxIndex<position.count)
    if (name === 'aurelia') {
      // Test decoded positions, since quantization can collapse narrow tips.
      const a = new Vector3(), b = new Vector3(), c = new Vector3()
      let zero = 0
      for (let i=0; i<index.count; i+=3) {
        a.fromBufferAttribute(position,index.getX(i))
        b.fromBufferAttribute(position,index.getX(i+1))
        c.fromBufferAttribute(position,index.getX(i+2))
        if (b.sub(a).cross(c.sub(a)).lengthSq()===0) zero++
      }
      assert.equal(zero,0,'all full-resolution faces have positive area')
    }
    vertices += position.count
    triangles += index.count/3
    if (obj.material.name==='Scales') scales += index.count/3
  })
  return {triangles,vertices,scales}
}

test('the full GLB itself contains more than one million indexed triangles',async () => {
  const {triangles,vertices,scales} = await verify('aurelia')
  assert.ok(triangles > 1_000_000)
  assert.ok(vertices > 0)
  assert.equal(scales, 29_392 * 24)
})

test('motion fallback keeps all five nodes and the original physical size',async () => {
  const {triangles} = await verify('motion')
  assert.ok(triangles>0 && triangles<200_000)
})
