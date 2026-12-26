import { build } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const single = process.argv.includes('--offline')
const base = single ? './' : process.env.APP_BASE_PATH || './'
await mkdir('dist', { recursive: true })
async function asset(file, type) {
  if (single) return 'data:' + type + ';base64,' + (await readFile('assets/' + file)).toString('base64')
  await copyFile('assets/' + file, 'dist/' + file)
  return base + file
}
const bundle = await build({
  entryPoints: ['src/app.mjs'],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  legalComments: 'eof',
  write: false,
  define: {
    SCREEN_URL: JSON.stringify(await asset('led.webp', 'image/webp')),
    AUDIO_URL: JSON.stringify(await asset('festival.mp3', 'audio/mpeg')),
  },
})
const css = await readFile('src/style.css', 'utf8')
let html = await readFile('src/index.html', 'utf8')
if (single) {
  html = html
    .replace('<link rel="stylesheet" href="__BASE__style.css">', () => '<style>' + css + '</style>')
    .replace('<script defer src="__BASE__app.js"></script>', '')
    .replace(
      '</body>',
      () => '<script>' + bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script') + '</script></body>',
    )
  await writeFile('BaoanLive.html', html)
} else {
  await writeFile('dist/index.html', html.replaceAll('__BASE__', base))
  await writeFile('dist/app.js', bundle.outputFiles[0].contents)
  await writeFile('dist/style.css', css)
}
