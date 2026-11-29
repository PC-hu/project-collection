import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { Redis } from '@upstash/redis'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin, type PreviewServer, type ServerOptions, type ViteDevServer } from 'vite'
import { createRoomHandler, reply } from './server/rooms'

function localHttps(): ServerOptions['https'] {
  try {
    return {
      cert: readFileSync(new URL('./.cert/dev-cert.pem', import.meta.url)),
      key: readFileSync(new URL('./.cert/dev-key.pem', import.meta.url)),
    }
  } catch (error) {
    throw new Error('无法读取本地 HTTPS 证书。请按 README 将证书和私钥放入 .cert 目录。', { cause: error })
  }
}

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const base = env.APP_BASE_PATH || '/'
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN
  const handle = createRoomHandler(url && token ? new Redis({ url, token, automaticDeserialization: false }) : undefined)
  function addLocalRooms(server: ViteDevServer | PreviewServer) {
    server.middlewares.use(`${base}api/rooms`, async (req, res) => {
      const headers = new Headers()
      for (const [name, value] of Object.entries(req.headers)) if (value) headers.set(name, String(value))
      const method = req.method ?? 'GET'
      let response: Response
      try {
        const request = new Request(`http://localhost${base}api/rooms`, {
          method, headers, ...(method === 'POST' ? { body: Readable.toWeb(req) as unknown as ReadableStream, duplex: 'half' } : {}),
        })
        response = await handle(request, req.socket.remoteAddress ?? 'local')
      } catch { response = reply(400) }
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(await response.text())
    })
  }

  const offline: Plugin = {
    name: 'offline-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      const paths = ['', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', ...Object.keys(bundle)].map(path => `${base}${path}`)
      const version = createHash('sha256').update(JSON.stringify(paths)).digest('hex').slice(0, 12)
      const template = readFileSync(new URL('./server/sw.js', import.meta.url), 'utf8')
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: template.replace('/* BUILD_MANIFEST */ null', JSON.stringify({ base, version, paths })) })
    },
  }
  return {
    base,
    server: {
      host: '0.0.0.0',
      port: 24469,
      strictPort: true,
      https: command === 'serve' && mode === 'local-https' ? localHttps() : undefined,
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cert/**'] },
    },
    plugins: [react(), { name: 'local-rooms', configureServer: addLocalRooms, configurePreviewServer: addLocalRooms }, offline],
  }
})
