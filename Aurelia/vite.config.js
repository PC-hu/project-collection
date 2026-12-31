export default {
  base: process.env.APP_BASE_PATH || '/',
  optimizeDeps: { include: ['three/addons/exporters/GLTFExporter.js'] },
}
