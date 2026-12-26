import * as T from 'three'
import { mesh } from './metal.js'
import { TAU } from './calibre.js'

// Printed enamel and the recessed seconds track are separate from the applied indices.
export function dialPrint(face) {
  const size = 1536,
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.translate(size / 2, size / 2)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#13283a'
  ctx.strokeStyle = '#a27e45'
  function circle(r, y = 0, width = 2) {
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(0, y, r, 0, TAU)
    ctx.stroke()
  }
  circle(662)
  circle(655)
  circle(514)
  circle(511, 0, 1)
  circle(389)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.arc(0, 392, 168, 0, TAU)
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'
  circle(170, 392, 3)
  for (let i = 1; i <= 12; i++) {
    if (i === 6) continue
    ctx.font = '78px Georgia,serif'
    ctx.fillText(i, 572 * Math.sin((i * TAU) / 12), -572 * Math.cos((i * TAU) / 12))
  }
  ctx.font = 'bold 43px Georgia,serif'
  ctx.fillText('CAL. 05', 0, -272)
  ctx.fillStyle = '#836236'
  ctx.font = '18px Arial,sans-serif'
  ctx.fillText('H A N D   W O U N D', 0, -225)
  ctx.fillText('1 8  0 0 0    V P H', 0, 133)
  ctx.fillText('3 6   H O U R S', 0, 170)
  ctx.fillStyle = '#13283a'
  ctx.font = '26px Georgia,serif'
  for (let i = 0; i < 6; i++)
    ctx.fillText(i ? i * 10 : '60', 105 * Math.sin((i * TAU) / 6), 392 - 105 * Math.cos((i * TAU) / 6))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  mesh(
    face,
    new T.PlaneGeometry(28.8, 28.8),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
    }),
    0,
    0,
    2.127,
  )
}
