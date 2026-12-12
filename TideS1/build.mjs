import { build } from 'esbuild'
import { zipSync } from 'fflate'
import { readFileSync, writeFileSync, cpSync, readdirSync } from 'node:fs'

const base = process.env.APP_BASE_PATH || './'
const text = file => readFileSync(file, 'utf8')
const { outputFiles } = await build({
  entryPoints: ['viewer.js'], bundle: true, write: false, minify: true,
  format: 'iife', target: 'es2020', legalComments: 'none',
})
const template = text('viewer.html')
  .replace('@license@', () => text('node_modules/three/LICENSE'))
  .replace('@bundle@', () => outputFiles[0].text)
const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4"/></svg>'
const panel = text('dl.html').replaceAll('@icon@', icon).replaceAll('@path@', base)
const button = '<button class="download" id="save" aria-label="下载模型和效果图" title="下载" aria-haspopup="dialog">'+icon+'<span>下载</span></button>'
const web = template.replace('<div class="colors"', '<div class="tools"><div class="colors"')
  .replace('</header>', button+'</div></header>').replace('</main>', () => '</main>'+panel)
  .replace('@source@', base+'S1.glb').replace('@fallback@', base+'S1-front.png').replace('@car@','')
const offline = template.replace('@source@', '')
  .replace('@car@', readFileSync('assets/S1.glb').toString('base64'))
  .replace('@fallback@','data:image/png;base64,'+readFileSync('assets/S1-front.png').toString('base64'))

cpSync('assets', 'dist', {recursive:true})
writeFileSync('dist/index.html', web)
writeFileSync('dist/S1.html', offline)
const files = {'使用说明.txt':readFileSync('guide.txt'), 'S1.html':Buffer.from(offline)}
for (const file of readdirSync('assets')) files[file] = readFileSync('assets/'+file)
writeFileSync('dist/S1.zip', zipSync({S1:files}))
