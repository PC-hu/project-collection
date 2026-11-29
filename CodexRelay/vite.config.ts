import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const backend = `127.0.0.1:${process.env.PORT ?? '4310'}`

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: `http://${backend}`, changeOrigin: false },
      '/ws': { target: `ws://${backend}`, ws: true, changeOrigin: false },
    },
  },
  build: { outDir: 'dist/web' },
})
