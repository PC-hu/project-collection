const fs = require('node:fs'),
  esbuild = require('esbuild')

const read = (p) => fs.readFileSync(p, 'utf-8')
const uri = (mime, file) => 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64')
;(async () => {
  const dir = 'node_modules/@fontsource/ma-shan-zheng/'
  const font = uri('font/woff2', dir + 'files/ma-shan-zheng-chinese-simplified-400-normal.woff2')
  const licenses = [read(dir + 'LICENSE'), read('node_modules/three/LICENSE')].join('\n')
  const { outputFiles } = await esbuild.build({
    entryPoints: ['game.js'],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
    legalComments: 'inline',
  })
  const page = read('index.html')
    .replace('/*STYLE*/', () => read('style.css'))
    .replace('SKY_URL', uri('image/webp', 'sky.webp'))
    .replace('COVER_URL', uri('image/webp', 'cover.webp'))
    .replace('FACES_URL', uri('image/webp', 'portraits.webp'))
    .replace('FONT_URL', font)
    .replace('/*GAME*/', () => outputFiles[0].text.replaceAll('</script', '<\\/script'))
    .replace('</body>', () => '<!--\n' + licenses + '\n-->\n</body>')
  fs.mkdirSync('dist', { recursive: true })
  fs.writeFileSync('dist/index.html', page)
  console.log('HTML', Buffer.byteLength(page))
})()
