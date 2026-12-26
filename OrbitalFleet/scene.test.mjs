import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFleet } from './src/fleet.mjs'
import { makeHull, hullBounds } from './src/hull.mjs'
import { makeIsland } from './src/island.mjs'

const home = new THREE.PerspectiveCamera(30.67639228,1028/576,.072,900)
home.position.set(39.14237,10.51678,18.45078)
home.lookAt(8.14097,-1.144195,-2.138889)
home.updateMatrixWorld()

test('the flagship fits within the reference frame and uses valid triangles',()=>{
  const parts=[makeHull(),makeIsland()]
  const projected=new THREE.Box3()
  const p=new THREE.Vector3()
  for(const part of parts) {
    assert.equal(part.positions.length,part.finish.length*3)
    assert.equal(part.indices.length%3,0)
    assert.ok(part.indices.every(i=>i>=0 && i<part.finish.length))
    assert.ok(part.positions.every(Number.isFinite))
    assert.ok(part.finish.every(Number.isFinite))
    for(let i=0;i<part.positions.length;i+=3) {
      projected.expandByPoint(p.fromArray(part.positions,i).project(home))
    }
  }
  assert.ok(projected.max.x<1 && projected.max.x>.8)
  assert.ok(projected.min.x> -1 && projected.min.x< -.75)
  assert.ok(projected.min.y> -1 && projected.max.y<1)
  for(const [min,max] of hullBounds()){
    assert.ok(min.every((n,i)=>n<max[i]))
  }
})

test('escorts are instanced and clear of the main camera orbit',()=>{
  const fleet=createFleet(home)
  const matrix=new THREE.Matrix4()
  const center=new THREE.Vector3(8.14097,-1.144195,-2.138889)
  assert.ok(fleet.children.length<=10)
  assert.equal(fleet.children.reduce((count,mesh)=>count+mesh.count,0),598)
  for(const mesh of fleet.children) {
    assert.ok(mesh.isInstancedMesh)
    mesh.geometry.computeBoundingSphere()
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const sphere=mesh.geometry.boundingSphere.clone().applyMatrix4(matrix)
      assert.ok(sphere.distanceToPoint(center)>68)
      assert.ok(sphere.center.distanceTo(center)+sphere.radius<home.far-68)
    }
  }
})
