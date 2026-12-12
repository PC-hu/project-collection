import { buildPages, read, sourceArchive, writeDist } from '@collection/three-kit/build'

const pages = await buildPages({
  entry: 'viewer.js', template: 'index.html', offlineFile: '{{slug}}.html',
  render: (html, { offline }) => html
    .replace('/*STYLE*/', () => read('style.css'))
    .replace('<!-- DOWNLOADS -->', offline ? '' : '<a id="offline" download href="./{{slug}}.html">离线页面</a><a id="source" download href="./{{slug}}-source.zip">源码 ZIP</a>'),
})
const source = sourceArchive(['build.mjs', 'index.html', 'style.css', 'viewer.js', 'model.js', 'tests.mjs', 'README.md'])
writeDist({ ...pages, '{{slug}}-source.zip': source })
