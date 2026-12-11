import { defineConfig } from 'vite'

const port = 27431

export default defineConfig({
  base: process.env.APP_BASE_PATH || '/',
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
})
