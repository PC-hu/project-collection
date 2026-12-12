// Run after install:apps and build. Check both generation paths and the source packages.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { examples } from './three-project.mjs'

const npm = (cwd, ...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
  cwd, stdio: 'inherit',
})
const temp = mkdtempSync(join(tmpdir(), 'three-kit-'))
try {
  mkdirSync(join(temp, 'scripts'))
  for (const file of ['scripts/new-3d.mjs', 'scripts/three-project.mjs', 'templates', 'shared/three-kit']) {
    cpSync(file, join(temp, file), { recursive: true })
  }
  const generate = (...args) => spawnSync(process.execPath, ['scripts/new-3d.mjs', '--skip-install', ...args], {
    cwd: temp, encoding: 'utf8',
  })
  for (const { template, name } of examples) {
    const sample = 'Test' + name
    const result = generate(sample, '--template', template)
    assert.equal(result.status, 0, result.stderr)
    const project = join(temp, sample)
    const manifest = JSON.parse(readFileSync(join(project, 'package.json')))
    assert.equal(manifest.devDependencies['@collection/three-kit'], 'file:../shared/three-kit')
    assert.deepEqual(readFileSync(join(project, 'model.js')), readFileSync('templates/3d-' + template + '/model.js'))
    assert.notEqual(generate(sample).status, 0, 'existing project was overwritten')
  }
  for (const args of [['../escape'], ['index'], ['Demo', '--template', 'invalid']]) {
    assert.notEqual(generate(...args).status, 0, args.join(' '))
  }

  for (const project of ['ChipAssembly', 'TideS1', ...examples.map(item => '.generated/' + item.name)]) {
    npm(project, 'test')
  }
  const { unzipSync } = createRequire(resolve('ChipAssembly/package.json'))('fflate')
  for (const [slug, filename] of [
    ['chip-assembly', 'chip-source.zip'],
    ...examples.map(({ slug }) => [slug, slug + '-source.zip']),
  ]) {
    const bytes = readFileSync(join('dist', slug, filename))
    const archive = unzipSync(bytes)
    assert(archive['three-kit/viewer.js'] && archive['three-kit/build.mjs'])
    const manifest = JSON.parse(Buffer.from(archive['package.json']))
    assert.equal(manifest.devDependencies['@collection/three-kit'], 'file:three-kit')
    assert(!Buffer.from(archive['package-lock.json']).toString().includes('../shared/three-kit'))
    if (slug === 'chip-assembly') {
      const encoded = bytes.toString('base64')
      assert(readFileSync('dist/chip-assembly/chip-model.html', 'utf8').includes(encoded))
      assert(!readFileSync('dist/chip-assembly/index.html', 'utf8').includes(encoded))
    }
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
