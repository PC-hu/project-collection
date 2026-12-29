import * as T from 'three'
import { bundCamera, frame } from './lens.js'
import { businessDistrict, roofLettering } from './buildings.js'
import { riverbank } from './shore.js'
import { cloudyProbe } from './materials.js'
import { weather } from './weather.js'

// The picture has a different scale from the playable street grid. Reuse the
// actual four landmark meshes, but keep the flight gates and game coordinates.
export function bundView(renderer) {
  const scene = new T.Scene(), camera = bundCamera()
  const plate = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
  const { sky, composite, time } = weather(plate.texture, 1 - frame.horizon / frame.height)
  scene.environment = cloudyProbe()
  scene.environmentIntensity = 0.48
  scene.fog = new T.FogExp2(0xbcbec3, 0.000214)
  const sun = new T.DirectionalLight(0xfff3e9, 1.75)
  sun.position.set(-0.82, 0.83, 0.54)
  scene.add(sky, sun, new T.HemisphereLight(0xe7edff, 0x99948c, 1.62))
  businessDistrict(scene)
  riverbank(scene)
  roofLettering(scene)

  let dirty = true
  function resize(level) {
    const size = renderer.getDrawingBufferSize(new T.Vector2())
    const samples = Math.min(renderer.capabilities.maxSamples, [2, 2, 4][level])
    if (samples !== plate.samples) plate.dispose()
    plate.samples = samples
    plate.setSize(size.width, size.height)
    dirty = true
  }
  function draw(dt) {
    if (dirty) {
      // Geometry, probe and cloud deck are static at a locked camera. Rebuild
      // the off-screen pass only on resize or a quality change.
      const clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha()
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(plate)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.setClearColor(clear, alpha)
      dirty = false
    }
    time.value += dt
    const mapping = renderer.toneMapping
    renderer.toneMapping = T.NeutralToneMapping
    renderer.render(composite, camera)
    renderer.toneMapping = mapping
  }
  return { resize, draw }
}
