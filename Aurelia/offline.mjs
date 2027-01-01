// Build a portable, offline page with the same viewer and the same GLBs.
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {build} from 'vite'

const [{output}] = await build({
  configFile: false, publicDir: false,
  build: {
    write: false, lib: {entry: 'src/main.js', formats:['iife'], name:'Aurelia'},
    rollupOptions: {output: {inlineDynamicImports:true}},
  },
})
const [entry, css, icon, cover, glasshouse, high, low, license] = await Promise.all([
  readFile('index.html','utf8'), readFile('src/viewer.css','utf8'),
  readFile('public/emblem.svg','base64'), readFile('public/cover.webp','base64'),
  readFile('public/glasshouse.webp','base64'),
  readFile('public/aurelia.glb','base64'), readFile('public/motion.glb','base64'),
  readFile('node_modules/three/LICENSE','utf8'),
])
const js = output.find(f => f.type === 'chunk').code.replaceAll('</script', '<\\/script')
const file = entry
  .replaceAll('%BASE_URL%emblem.svg','data:image/svg+xml;base64,' + icon)
  .replace('%BASE_URL%glasshouse.webp','data:image/webp;base64,' + glasshouse)
  .replace('%BASE_URL%cover.webp','data:image/webp;base64,' + cover)
  .replace('<link rel="stylesheet" href="./src/viewer.css">',() => '<style>'+css+'</style>')
  .replace('<script type="module" src="./src/main.js"></script>', () => [
    '<script id="aurelia.glb" type="model/gltf-binary">'+high+'</script>',
    '<script id="motion.glb" type="model/gltf-binary">'+low+'</script>',
    '<!-- Three.js\n'+license+' -->',
    '<script>'+js+'</script>',
  ].join('\n'))
await mkdir('offline', {recursive:true})
await writeFile('offline/Aurelia.html',file)
console.log('Saved offline/Aurelia.html')
