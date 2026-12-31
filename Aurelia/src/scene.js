import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { finish } from './finish.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
function asset(name) {
  const embedded = document.getElementById(name)
  if (!embedded) return import.meta.env.BASE_URL + name
  // A self-contained file has no server. Decode its two inline GLBs locally.
  const data = atob(embedded.textContent)
  embedded.remove()
  const bytes = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], {type:'model/gltf-binary'}))
}
export const modelURL = asset('aurelia.glb')

export function cameraFor(width, height) {
  const camera = new THREE.PerspectiveCamera(21, width / height, .035, 120)
  compose(camera, width, height)
  camera.position.copy(home(width, height))
  camera.lookAt(0, 0, 0)
  return camera
}

export function compose(camera, w, h) {
  camera.setViewOffset(w, h, 0, h * .035, w, h)
}

export function home(w, h) {
  const distance = Math.max(10.86, 14.75 * h/w) / (2 * Math.tan(THREE.MathUtils.degToRad(10.5)))
  return new THREE.Vector3(0, -.174, 1).setLength(distance)
}

export async function loadModel(light = false, progress) {
  const {scene: root} = await loader.loadAsync(light ? asset('motion.glb') : modelURL, progress)
  // Preserve an unmodified copy of the PBR scene for export, sharing geometry.
  const original = light ? null : root.clone()
  root.scale.setScalar(100)
  let vertices = 0, triangles = 0
  const meshes = [], materials = new Map()
  root.traverse(mesh => {
    if (!mesh.isMesh) return
    const { geometry, material } = mesh
    vertices += geometry.attributes.position.count
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3
    if (!materials.has(material.name)) materials.set(material.name, finish(material))
    mesh.material = materials.get(material.name)
    meshes.push({ mesh, solid: mesh.material, metal: material.name === 'Metal' })
  })
  const wings = ['ForeL', 'ForeR', 'HindL', 'HindR'].map(name => {
    const wing = root.getObjectByName(name)
    const sign = name.endsWith('R') ? 1 : -1
    const fore = name.startsWith('Fore')
    // The two pairs have different hinge heights. Use local metres here.
    const pivot = new THREE.Group()
    pivot.position.set(sign * .0034, 0, fore ? .0014 : -.0007)
    root.add(pivot)
    pivot.add(wing)
    wing.position.sub(pivot.position)
    return { pivot, sign, fore }
  })
  function pose(phase, strength) {
    for (const {pivot, sign, fore} of wings) {
      const sweep = .5 - .5 * Math.cos(phase - (fore ? 0 : .19))
      pivot.rotation.y = -sign * sweep * strength * (fore ? .86 : .74)
    }
  }
  return {root, original, triangles, vertices, meshes, pose}
}
