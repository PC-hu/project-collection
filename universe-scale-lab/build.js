import { cpSync, readFileSync, writeFileSync } from 'node:fs'

const base = process.env.APP_BASE_PATH || './'
if (base !== './' && !/^\/[\w/-]*\/$/.test(base) && base !== '/') throw Error('Invalid APP_BASE_PATH')
cpSync('src', 'dist', { recursive: true })
writeFileSync(
  'dist/index.html',
  readFileSync('src/index.html', 'utf8').replace('<head>', `<head>\n  <base href="${base}">`),
)
