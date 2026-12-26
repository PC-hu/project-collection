import { build } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const base = process.env.APP_BASE_PATH || './'
const offline = process.argv.includes('--offline')
const html = await readFile('src/index.html','utf8')
const texture = async file => offline
  ? 'data:image/png;base64,'+(await readFile('art/'+file)).toString('base64')
  : file

const {outputFiles} = await build({
  entryPoints: ['src/app.mjs'],
  format: 'iife',
  bundle: true,
  minify: true,
  target: 'es2020',
  legalComments: 'eof',
  write: false,
  define: {
    DAWN_MAP:JSON.stringify(await texture('earth.png')),
    NIGHT_MAP:JSON.stringify(await texture('night.png'))
  }
})
await mkdir('dist',{recursive:true})
if (offline) {
  const css = await readFile('src/style.css','utf8')
  const js = outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')
  const page = html.replace('__BASE__','./')
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
    .replace('<script type="module" src="app.js"></script>',()=>'<script>'+js+'</script>')
  await writeFile('dist/OrbitalFleet.html',page)
} else {
  await writeFile('dist/index.html',html.replace('__BASE__',base))
  for(const file of ['src/style.css','art/night.png','art/earth.png']){
    await copyFile(file,'dist/'+file.split('/')[1])
  }
  await writeFile('dist/app.js',outputFiles[0].contents)
}
