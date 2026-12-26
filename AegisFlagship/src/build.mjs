import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = new URL('../', import.meta.url)
const dist = new URL('dist/', root)
await mkdir(dist, { recursive: true })
const base = process.env.APP_BASE_PATH || './'
const html = await readFile(new URL('index.html', import.meta.url), 'utf8')
await writeFile(new URL('index.html', dist), html.replace('__BASE__', base))
await copyFile(new URL('style.css', import.meta.url), new URL('style.css', dist))
await build({
  entryPoints: [fileURLToPath(new URL('app.mjs', import.meta.url))],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  outfile: fileURLToPath(new URL('app.js', dist)),
})
