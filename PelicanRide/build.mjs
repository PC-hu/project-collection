import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const base = process.env.APP_BASE_PATH || './'
mkdirSync('dist', { recursive: true })
copyFileSync('pelican.svg', 'dist/pelican.svg')
const html = readFileSync('index.html', 'utf8')
writeFileSync('dist/index.html', html.replace('./pelican.svg', base + 'pelican.svg'))
