import { MeshStandardMaterial } from 'three'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { zipSync } from 'three/addons/libs/fflate.module.js'
import * as assets from './assets/index.js'

// GLTFExporter reads its own binary Blob via the browser FileReader API.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const build = process.argv.includes('--build')
const dir = build ? 'dist' : 'exports'
await mkdir(dir, { recursive: true })
const archive = { 'README.md': await readFile('assets/README.md') }
const exporter = new GLTFExporter()
const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
for (const [id, factory] of Object.entries(assets)) {
  const object = factory()
  object.traverse(part => {
    if (!part.isMesh) return
    const physical = m => m.isMeshStandardMaterial ? m : material
    part.material = Array.isArray(part.material) ? part.material.map(physical) : physical(part.material)
  })
  const buffer = await exporter.parseAsync(object, { binary: true })
  const loaded = await new GLTFLoader().parseAsync(buffer, '')
  if (!loaded.scene.children.length) throw new Error('Empty model: ' + id)
  archive[id + '.glb'] = new Uint8Array(buffer)
  if (!build) await writeFile(dir + '/' + id + '.glb', archive[id + '.glb'])
}
await writeFile(dir + '/shanghai-assets.zip', zipSync(archive, { level: 5 }))
console.log('Exported and reloaded', Object.keys(assets).length, 'GLBs in', dir)
if (build) {
  const notices = await Promise.all(['three', 'lucide'].map(async name =>
    name + '\n\n' + await readFile('node_modules/' + name + '/LICENSE', 'utf8')))
  await writeFile(dir + '/third-party-licenses.txt', notices.join('\n\n'))
}
