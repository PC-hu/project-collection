import * as T from 'three'
import { random } from '../../assets/kit.js'

// Synthetic lighting probe. The bright cloud deck, dark buildings across the river
// and narrow river strip are filtered by Three's PMREM according to roughness.
export function cloudyProbe() {
  const width = 256, height = 128
  const pixels = new Uint8Array(width * height * 4), rand = random(418)
  let roof = 0, shade = 0
  for (let x = 0; x < width; x++) {
    if (x % 4 === 0) {
      roof = 65 + rand() ** 2 * 11
      shade = 32 + rand() * 48
    }
    for (let y = 0; y < height; y++) {
      const glow = Math.max(0, Math.cos(2 * Math.PI * (x / width - 0.61))) ** 6
      const v = y >= roof ? 177 + 58 * glow + rand() * 8 :
        y > 61 ? shade + rand() * 15 : y > 56 ? 116 : 50
      pixels.set([v, v + 3, v + (y >= roof ? 11 : 3), 255], (y * width + x) * 4)
    }
  }
  const tex = new T.DataTexture(pixels, width, height)
  tex.mapping = T.EquirectangularReflectionMapping
  tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export function finish(roughness, metalness) {
  return new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness })
}

// Tile in local metres. A mipmapped grid keeps the mullions from sparkling when
// they cover less than a pixel. Each pane also picks up the lighting probe.
export function curtainWall(style = 'glass') {
  const rand = random(945)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  const masonry = style === 'stone', stripe = style === 'ribbon'
  for (let j = 0; j < 16; j++) {
    const blinds = rand() * 50
    for (let i = 0; i < 16; i++) {
      const x = i * 32, y = j * 32
      const light = Math.floor(162 + blinds + rand() * 40)
      c.fillStyle = 'rgb(' + [light - 4, light, light + 5].join(',') + ')'
      c.fillRect(x, y, 32, 32)
      c.fillStyle = '#70727c'
      c.fillRect(x, y + 24, 32, stripe ? 4 : 6)
      c.fillStyle = '#f0f0ee'
      c.fillRect(x, y, masonry ? 10 : stripe ? 1 : 2, 32)
      c.fillRect(x, y, 32, masonry ? 6 : stripe ? 5 : 2)
      if (masonry) {
        c.fillStyle = rand() < 0.94 ? '#494f5a' : '#ffc478'
        c.fillRect(x + 10, y + 6, 19, 21)
        c.fillStyle = '#212834'
        c.fillRect(x + 10, y + 6, 19, 4)
        c.fillRect(x + 18, y + 6, 2, 21)
      }
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  const mat = finish(masonry ? 0.69 : 0.245, masonry ? 0.05 : 0.25)
  mat.map = map
  mat.envMapIntensity = masonry ? 0.34 : 0.91
  mat.customProgramCacheKey = () => 'quay-' + style
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vMapUv = vec2(abs(normal.x) > 0.7 ? position.z : position.x, position.y)
          / vec2(${masonry ? '55.' : '32.'}, 59.);
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // Recesses under the podium overhangs and the adjacent tree line.
      diffuseColor.rgb *= 0.44 + 0.56 * smoothstep(4.,57.,vMapUv.y*59.);
    `)
  }
  return mat
}
