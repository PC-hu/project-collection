import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { Document, NodeIO } from '@gltf-transform/core'
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { buildHull } from './hull.mjs'
import { buildRings } from './rings.mjs'

const finishes = {
  armor: ['#798794', .71, .48], light: ['#bdc1be', .62, .40],
  dark: ['#3b4757', .71, .47], recess: ['#202a36', .54, .54],
  trim: ['#a5afba', .81, .33], brass: ['#ae8960', .72, .46],
  orange: ['#c76836', .46, .44], cyan: ['#174d5c', .2, .24, '#03c8f0'],
  blue: ['#1a296c', .22, .28, '#275cff'], glass: ['#142e3b', .72, .17],
}
// The less reflective hull coating distinguishes the pressurized body from the ring cassettes.
finishes.hullArmor = ['#526070', .59, .51]
finishes.hullLight = ['#86919a', .57, .46]
const unitBox = new T.BoxGeometry()
const cylinders = new Map()
const v3 = p => Array.isArray(p) ? new T.Vector3(...p) : p
const up = new T.Vector3(0,1,0)
const identity = new T.Quaternion()
const sections = new Map()
let source = ''
let seed = 117
let objectCount = 0
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
function component(x) {
  if (source === 'hull') return x < -2.8 ? 'Aft spine' : x < 4.5 ? 'Main hull' : x < 6.4 ? 'Forward truss' : 'Command pod'
  return x < -8.7 ? 'Aft ring' : x < -5.4 ? 'Coupling ring' : x < -2.8 ? 'Secondary ring' : 'Primary ring'
}
function add(geo, finish, at = [0,0,0], rotation = identity, scale = [1,1,1]) {
  if (source === 'hull' && finish === 'armor') finish='hullArmor'
  if (source === 'hull' && finish === 'light') finish='hullLight'
  if (!finishes[finish]) throw new Error('Unknown finish ' + finish)
  const rot = rotation?.isQuaternion ? rotation : new T.Quaternion().setFromEuler(
    rotation?.isEuler ? rotation : new T.Euler(...(rotation || [0,0,0])))
  const world = new T.Matrix4().compose(v3(at), rot, v3(scale))
  const normalMatrix = new T.Matrix3().getNormalMatrix(world)
  const p = new T.Vector3(), n = new T.Vector3()
  if (!geo.attributes.normal) geo.computeVertexNormals()
  geo.computeBoundingBox()
  const region = component(geo.boundingBox.getCenter(p).applyMatrix4(world).x)
  if (!sections.has(region)) sections.set(region, new Map())
  const section = sections.get(region)
  if (!section.has(finish)) section.set(finish, {positions:[], normals:[], indices:[], shade:[], uv:[]})
  const batch = section.get(finish)
  const base = batch.positions.length/3
  const tint = .79 + random() * .21, phase = random() * 4
  const verts = geo.attributes.position
  for(let i=0;i<verts.count;i++) {
    p.fromBufferAttribute(verts,i).applyMatrix4(world)
    n.fromBufferAttribute(geo.attributes.normal,i).applyNormalMatrix(normalMatrix)
    batch.positions.push(p.x,p.y,p.z)
    batch.normals.push(n.x,n.y,n.z)
    batch.shade.push(tint)
    const axis = Math.abs(n.x) > Math.abs(n.y) && Math.abs(n.x)>Math.abs(n.z) ? 0 : Math.abs(n.y)>Math.abs(n.z) ? 1 : 2
    batch.uv.push((axis === 0 ? p.z : p.x) * 1.55 + phase, (axis === 1 ? p.z : p.y)*1.55)
  }
  if(geo.index) for(const i of geo.index.array) batch.indices.push(base+i)
  else for(let i=0;i<verts.count;i++) batch.indices.push(base+i)
  objectCount++
}
const kit = {
  add,
  box(finish, at, size, rotation) { add(unitBox,finish,at,rotation,size) },
  beam(finish, start, end, radius, segments=6) {
    const a=v3(start), b=v3(end), delta=b.clone().sub(a), length=delta.length()
    if(length < 1e-7) return
    if(!cylinders.has(segments)) cylinders.set(segments, new T.CylinderGeometry(1,1,1,segments))
    add(cylinders.get(segments),finish,a.clone().lerp(b,.5),new T.Quaternion().setFromUnitVectors(up,delta.normalize()),[radius,length,radius])
  },
}
function occlusionSampler(batches) {
  const vertices=[], indices=[]
  for(const b of batches) {
    const base=vertices.length/3
    for(const value of b.positions) vertices.push(value)
    for(const i of b.indices) indices.push(base+i)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  const tree = new MeshBVH(g)
  const cache = new Map(), ray = new T.Ray()
  const tangent = new T.Vector3(), bitangent = new T.Vector3(), normal = new T.Vector3()
  const directions = Array.from({length:7}, (_,i) => {
    const y = Math.sqrt(1-(i+.5)/7), r=Math.sqrt(1-y*y), theta=i*2.39996
    return [r*Math.cos(theta),y,r*Math.sin(theta)]
  })
  return (pos,nor,i) => {
    const off=i*3
    const key=[pos[off],pos[off+1],pos[off+2],nor[off],nor[off+1],nor[off+2]].map(n=>Math.round(n*500)).join(',')
    if(cache.has(key)) return cache.get(key)
    normal.fromArray(nor,off)
    tangent.set(Math.abs(normal.y)>.9 ? 1 : 0,Math.abs(normal.y)>.9 ? 0 : 1,0).cross(normal).normalize()
    bitangent.crossVectors(normal,tangent)
    ray.origin.fromArray(pos,off).addScaledVector(normal,.008)
    let blocked=0
    for(const d of directions) {
      ray.direction.copy(tangent).multiplyScalar(d[0]).addScaledVector(normal,d[1]).addScaledVector(bitangent,d[2])
      const hit = tree.raycastFirst(ray,T.DoubleSide,.002,.53)
      if(hit) blocked+= Math.max(0,1-hit.distance/.53)
    }
    const value = 1-.66*blocked/directions.length
    cache.set(key,value)
    return value
  }
}
export async function generateModel(assetDir) {
  sections.clear()
  seed=117
  objectCount=0
  source='rings'; buildRings(kit)
  source='hull'; buildHull(kit)
  const batches=[...sections.values()].flatMap(s=>[...s.values()])
  const ambient = occlusionSampler(batches)
  const doc = new Document(), buffer=doc.createBuffer(), scene=doc.createScene('R-07 Orbiter')
  const texture=doc.createTexture('Brushed and weathered alloy').setImage(await readFile(new URL('../art/alloy.jpg',import.meta.url))).setMimeType('image/jpeg')
  const materials={}
  for(const [key,[color,metal,rough,emission]] of Object.entries(finishes)) {
    const c = new T.Color(color), mat=doc.createMaterial(key).setBaseColorFactor([...c.toArray(),1]).setMetallicFactor(metal).setRoughnessFactor(rough)
    if(emission) mat.setEmissiveFactor(new T.Color(emission).toArray())
    else if(key!=='glass') mat.setBaseColorTexture(texture)
    materials[key]=mat
  }
  const attr=(type, array)=>doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  let triangles=0
  for(const [name,section] of sections) {
    const mesh=doc.createMesh(name)
    for(const [key,b] of section) {
      const count=b.positions.length/3
      const colors=new Uint8Array(count*4)
      for(let i=0;i<count;i++){
        const shade=finishes[key][3] ? 1 : b.shade[i]*ambient(b.positions,b.normals,i)
        colors.set([shade*255,shade*255,shade*255,255],i*4)
      }
      const Idx=count>65535 ? Uint32Array : Uint16Array
      const p=doc.createPrimitive().setAttribute('POSITION',attr('VEC3',new Float32Array(b.positions)))
        .setAttribute('NORMAL',attr('VEC3',new Float32Array(b.normals)))
        .setAttribute('COLOR_0',attr('VEC4',colors).setNormalized(true))
        .setIndices(attr('SCALAR',new Idx(b.indices))).setMaterial(materials[key])
      if(materials[key].getBaseColorTexture()) p.setAttribute('TEXCOORD_0',attr('VEC2',new Float32Array(b.uv)))
      mesh.addPrimitive(p)
      triangles+=b.indices.length/3
    }
    scene.addChild(doc.createNode(name).setMesh(mesh))
  }
  const bytes = await new NodeIO().writeBinary(doc)
  const stats = {triangles, parts:objectCount, sections:sections.size, bytes:bytes.length}
  await writeFile(new URL('orbital-r07.glb',assetDir), bytes)
  await writeFile(new URL('orbital-r07.glb.gz',assetDir), gzipSync(bytes,{level:9}))
  await writeFile(new URL('model.json',assetDir),JSON.stringify(stats))
  console.log('Model generated',stats)
}
