import { readFileSync, readdirSync } from 'node:fs'
import { buildPages, read, sourceArchive, writeDist } from '@collection/three-kit/build'

const source = sourceArchive([
  'README.md', 'build.mjs', 'serve.mjs', 'tests.mjs',
  ...readdirSync('src').filter(name => /\.(js|html|css|webp)$/.test(name)).map(name => 'src/' + name),
])
const poster = 'data:image/webp;base64,' + readFileSync('src/poster.webp').toString('base64')
const pages = await buildPages({
  entry: 'src/main.js', template: 'src/index.html', offlineFile: 'chip-model.html',
  render: (html, { offline }) => html
    .replace('/*STYLES*/', () => read('src/style.css'))
    .replace('/*POSTER*/', poster)
    .replace('/*ARCHIVE*/', offline ? source.toString('base64') : ''),
})
writeDist({ ...pages, 'chip-source.zip': source })
