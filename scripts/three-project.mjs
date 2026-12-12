import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

export const examples = [
  { name: 'MonoStudio', slug: 'mono-studio', template: 'showroom', port: 36528 },
  { name: 'CoolingUnit', slug: 'cooling-unit', template: 'assembly', port: 40405 },
]

// Recreate only the generated inputs during a root build, retaining npm ci's node_modules.
export function createProject({ name, slug, template, port }, generated = false) {
  const directory = generated ? '.generated/' + name : name
  const project = join(root, directory)
  const kit = relative(project, join(root, 'shared/three-kit')).split(sep).join('/')
  const files = new Map()
  for (const folder of ['three', '3d-' + template]) {
    const dir = join(root, 'templates', folder)
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      if (!file.isFile()) continue
      const text = readFileSync(join(dir, file.name), 'utf8')
      files.set(file.name, text.replaceAll('{{name}}', name).replaceAll('{{slug}}', slug)
        .replaceAll('{{port}}', String(port)).replaceAll('{{template}}', template)
        .replaceAll('{{kit}}', kit))
    }
  }
  mkdirSync(project, { recursive: generated })
  for (const [file, contents] of files) writeFileSync(join(project, file), contents, { flag: generated ? 'w' : 'wx' })
  return { directory, slug, output: 'dist' }
}
