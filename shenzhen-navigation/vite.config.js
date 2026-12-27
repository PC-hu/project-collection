import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { unzipSync } from 'fflate'
import { defineConfig } from 'vite'

// Keep thousands of static vector tiles out of git. Neither GDAL nor a tile
// server is needed in development or on Vercel.
const archive = readFileSync('map.zip')
const hash = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16)
const tiles = 'tiles'
for (const [path, data] of Object.entries(unzipSync(archive))) {
  if (!/^\d+\/\d+\/\d+\.pbf$/.test(path)) throw new Error('Unexpected tile path')
  const file = 'public/' + tiles + '/' + path
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
}

export default defineConfig({
  base: process.env.APP_BASE_PATH || '/',
  server: { port: 27420, strictPort: true },
  define: {
    __MAP_VERSION__: JSON.stringify(hash(archive)),
    __GRAPH__: JSON.stringify(hash(readFileSync('public/data/graph.bin.gz'))),
  },
  worker: { format: 'es' },
})
