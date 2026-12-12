import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'

// Resolve peers from the consuming project even when npm links this directory.
const require = createRequire(resolve('package.json'))
const { build } = require('esbuild')
const { zipSync } = require('fflate')

export const read = file => readFileSync(file, 'utf8')
export const zip = files => Buffer.from(zipSync(files))

export async function buildPages({ entry, template, offlineFile, render = html => html }) {
  const base = process.env.APP_BASE_PATH || './'
  if (base !== './' && !/^\/(?:[\w-]+\/)*$/.test(base)) throw Error('Invalid APP_BASE_PATH')
  if (offlineFile === 'index.html' || !offlineFile?.endsWith('.html')) throw Error('Expected a separate offline HTML file')
  const html = read(template)
  const marker = '<!-- THREE_KIT -->'
  if (html.split(marker).length !== 2) throw Error('Expected one ' + marker + ' in ' + template)
  const { outputFiles } = await build({
    entryPoints: [entry], format: 'iife', platform: 'browser', minify: true, bundle: true,
    write: false, target: 'es2020', legalComments: 'inline', preserveSymlinks: true,
  })
  const js = outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  const script = '<script>/*\n' + read('node_modules/three/LICENSE') + '*/\n' + js + '</script>'
  const page = offline => render(html, { offline, base }).replace(marker, () => script)
  return { 'index.html': page(false), [offlineFile]: page(true) }
}

// A downloaded project must rebuild without a sibling checkout of this repository.
export function sourceArchive(paths) {
  const files = Object.fromEntries(paths.map(path => [path, readFileSync(path)]))
  const kit = JSON.parse(read('package.json')).devDependencies['@collection/three-kit'].slice('file:'.length)
  for (const name of ['package.json', 'package-lock.json']) {
    const manifest = read(name).replaceAll(kit, 'three-kit')
    files[name] = Buffer.from(manifest)
  }
  for (const name of ['package.json', 'viewer.js', 'build.mjs']) {
    files['three-kit/' + name] = readFileSync(new URL(name, import.meta.url))
  }
  return zip(files)
}

// Prepare all outputs before replacing the project's previous build.
export function writeDist(files) {
  if (!files['index.html']) throw Error('Missing index.html')
  for (const name of Object.keys(files)) {
    if (!name || name === '.' || name === '..' || basename(name) !== name || name.includes('\\')) {
      throw Error('Expected flat dist filename: ' + name)
    }
  }
  rmSync('dist', { recursive: true, force: true })
  mkdirSync('dist')
  for (const [name, bytes] of Object.entries(files)) writeFileSync('dist/' + name, bytes)
}
