import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

// Expand meshopt data and positions into core glTF 2.0 for importers without
// compression plugins. Export the original pose, in metres, even during motion.
export async function saveModel(original) {
  const out = new Group()
  original.updateMatrixWorld(true)
  for (const part of original.children) {
    const node = new Group()
    node.name = part.name
    out.add(node)
    part.traverse(mesh => {
      if (!mesh.isMesh) return
      const geometry = new BufferGeometry()
      const { position, normal, color } = mesh.geometry.attributes
      for (const [key, attribute] of [['position',position], ['normal',normal]]) {
        const float = new BufferAttribute(new Float32Array(3*attribute.count), 3)
        for (let i = 0; i < attribute.count; i++) float.setXYZ(i, attribute.getX(i), attribute.getY(i), attribute.getZ(i))
        geometry.setAttribute(key, float)
      }
      geometry.applyMatrix4(mesh.matrixWorld)
      geometry.setAttribute('color', color)
      geometry.setIndex(mesh.geometry.index)
      node.add(new Mesh(geometry, mesh.material))
    })
  }
  const data = await new GLTFExporter().parseAsync(out, { binary: true })
  const url = URL.createObjectURL(new Blob([data], { type:'model/gltf-binary' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'Aurelia.glb'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
