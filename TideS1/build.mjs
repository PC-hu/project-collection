import { readFileSync, readdirSync } from 'node:fs'
import { buildPages, read, writeDist, zip } from '@collection/three-kit/build'

const assets = Object.fromEntries(readdirSync('assets').map(name => [name, readFileSync('assets/' + name)]))
const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4"/></svg>'
const button = '<button class="download" id="save" aria-label="下载模型和效果图" title="下载" aria-haspopup="dialog">'+icon+'<span>下载</span></button>'
const pages = await buildPages({
  entry: 'viewer.js', template: 'viewer.html', offlineFile: 'S1.html',
  render(html, { offline, base }) {
    if (offline) return html.replace('@source@', '')
      .replace('@car@', assets['S1.glb'].toString('base64'))
      .replace('@fallback@', 'data:image/png;base64,' + assets['S1-front.png'].toString('base64'))
    const panel = read('dl.html').replaceAll('@icon@', icon).replaceAll('@path@', base)
    return html.replace('<div class="colors"', '<div class="tools"><div class="colors"')
      .replace('</header>', button + '</div></header>').replace('</main>', () => '</main>' + panel)
      .replace('@source@', base + 'S1.glb').replace('@fallback@', base + 'S1-front.png').replace('@car@', '')
  },
})
const files = { ...assets, '使用说明.txt': readFileSync('guide.txt'), 'S1.html': Buffer.from(pages['S1.html']) }
writeDist({ ...assets, ...pages, 'S1.zip': zip({ S1: files }) })
