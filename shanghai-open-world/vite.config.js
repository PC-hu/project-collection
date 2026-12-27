export default ({ command }) => ({
  base: process.env.APP_BASE_PATH || '/',
  publicDir: command === 'serve' ? 'exports' : false,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three'
        },
      },
    },
  },
})
