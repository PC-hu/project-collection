import { PerspectiveCamera } from 'three'

// Full-frame 27 mm reference, measured at 1/3 of the original resolution.
// Local survey frame: +X to camera right, -Z along the horizontal sight line.
// The residual pitch follows the vertical convergence, the shift fits the horizon.
export const frame = { width: 1920, height: 1280, focal: 1440, horizon: 984, pitch: 0.032, eye: 9.2 }
const { width, height, focal, horizon, pitch, eye } = frame
const slope = Math.tan(pitch)

export function bundCamera() {
  // All survey geometry is across the river. Keep precision for centimetre-wide
  // projecting mullions and glass panels several kilometres away.
  const camera = new PerspectiveCamera(360 / Math.PI * Math.atan(height / (2 * focal)), width / height, 60, 5200)
  camera.position.y = eye
  camera.rotation.x = pitch
  camera.setViewOffset(width, height, 0, height / 2 - horizon + focal * slope, width, height)
  camera.updateMatrixWorld()
  return camera
}

// Intersect a measured picture ray with a plane at the estimated building depth.
// Distances are an artistic fit, not a cadastral survey.
export function atDepth(u, v, depth) {
  const rise = horizon - v
  const y = depth * rise / (focal * (1 + slope ** 2) - slope * rise)
  const scale = (depth * Math.cos(pitch) + y * Math.sin(pitch)) / focal
  return { x: (u - width / 2) * scale, y: eye + y, z: -depth, scale }
}
