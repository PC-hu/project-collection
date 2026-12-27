import * as T from 'three'

// Building shadows stay on a fixed ground texture, even in the aerial view.
// Close-up moving shadows have their own smaller, camera-following light frustum.
export function sunlight(scene, renderer, blocks) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
  c.translate(1024, 1024)
  c.fillStyle = '#192443'
  for (const { x, z, w, d, h } of blocks) {
    const dx = Math.min(h * 0.42, 105), dz = Math.min(h * 0.69, 145)
    const l = x - w / 2, r = x + w / 2, a = z - d / 2, b = z + d / 2
    c.beginPath()
    c.moveTo(l, a)
    c.lineTo(r, a)
    c.lineTo(r, b)
    c.lineTo(r - dx, b + dz)
    c.lineTo(l - dx, b + dz)
    c.lineTo(l - dx, a + dz)
    c.fill()
  }
  c.clearRect(-146, -1024, 292, 2048)
  const map = new T.CanvasTexture(canvas)
  const projected = new T.Mesh(new T.PlaneGeometry(2048, 2048), new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, opacity: 0.29, polygonOffset: true, polygonOffsetFactor: -1,
  }))
  projected.rotation.x = -Math.PI / 2
  projected.position.y = 0.092
  scene.add(projected)
  const sun = new T.DirectionalLight(0xffe3bf, 2.21)
  const fill = new T.DirectionalLight(0xfff1d9, 1.18)
  fill.position.set(-1, 0.24, 0.1)
  scene.add(new T.HemisphereLight(0xd2e7ff, 0xffdbc5, 1.72), sun, sun.target, fill)
  Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, near: 5, far: 165 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.035
  sun.shadow.bias = -0.00013
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  let last = -1
  return (player, time, quality) => {
    sun.castShadow = renderer.shadowMap.enabled = quality > 0
    const x = Math.round(player.x), z = Math.round(player.z)
    if (Math.abs(x - sun.target.position.x) + Math.abs(z - sun.target.position.z) > 3 || time - last > (quality > 1 ? 0.03 : 0.08)) {
      sun.position.set(x + 33.6, 80, z - 55.2)
      sun.target.position.set(x, 0, z)
      renderer.shadowMap.needsUpdate = true
      last = time
    }
  }
}
