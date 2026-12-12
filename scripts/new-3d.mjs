import { execFileSync } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createProject, examples } from './three-project.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    template: { type: 'string', default: 'showroom' },
    'skip-install': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
})
const [name] = positionals
const usage = 'npm run new:3d -- MechanicalWatch [--template showroom|assembly] [--skip-install]'
if (values.help) {
  console.log(usage)
  process.exit(0)
}
if (positionals.length !== 1 || !/^[A-Za-z][A-Za-z0-9-]{0,62}$/.test(name) ||
    !['showroom', 'assembly'].includes(values.template)) {
  console.error(usage)
  process.exit(1)
}

const slug = name.replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
  .replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/-+/g, '-').replace(/-$/, '').toLowerCase()
if (slug === 'index' || examples.some(example => example.slug === slug) ||
    readdirSync(root).some(file => file.toLowerCase() === name.toLowerCase()) ||
    /^(node_modules|dist|build|tmp|con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) {
  throw Error('目录已存在或名称保留，无法创建 ' + name)
}

async function previewPort() {
  const used = new Set(examples.map(example => example.port))
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue
    try {
      const scripts = JSON.parse(readFileSync(join(root, dir.name, 'package.json'), 'utf8')).scripts
      for (const port of (scripts?.start ?? '').match(/\b\d{5}\b/g) ?? []) used.add(Number(port))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  for (let i = 0; i < 20; i++) {
    const port = randomInt(33000, 49000)
    if (used.has(port)) continue
    const free = await new Promise((resolve, reject) => {
      const server = createServer()
      server.once('error', error => error.code === 'EADDRINUSE' ? resolve(false) : reject(error))
      server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)))
    })
    if (free) return port
  }
  throw Error('无法分配本地预览端口')
}

const port = await previewPort()
const project = join(root, name)
createProject({ name, slug, template: values.template, port })
console.log('已创建 ' + name + '，模板 ' + values.template + '。尚未登记到门户。')
if (!values['skip-install']) {
  for (const args of [['ci', '--include=dev'], ['run', 'build'], ['test']]) {
    execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd: project, stdio: 'inherit' })
  }
}
console.log('cd ' + name + (values['skip-install'] ? ' && npm ci && npm run build && npm test' : '') + ' && npm start')
console.log('http://127.0.0.1:' + port + '/')
