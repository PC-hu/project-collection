import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })
cpSync('src', 'dist', { recursive: true })
const base = process.env.APP_BASE_PATH || './'
const html = readFileSync('src/index.html', 'utf8')
writeFileSync('dist/index.html', html.replace('<base href="./">', `<base href="${base}">`))
