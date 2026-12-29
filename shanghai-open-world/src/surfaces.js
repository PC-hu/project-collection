import * as T from 'three'
import { random } from '../assets/kit.js'

function texture(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d'), size)
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// A repeating 7.2 m field of flame-finished granite. The transverse inlay
// and individual stone joints also drive the bump map on the promenade.
export function paving() {
  return texture(1024, (c, n) => {
    const rand = random(414)
    const grout = '#746e67'
    c.fillStyle = grout
    c.fillRect(0, 0, n, n)
    for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) {
      const x = n * i / 6, y = n * j / 8
      c.fillStyle = (j % 4 === 0
        ? ['#97928e', '#968f87', '#928c83', '#999089']
        : ['#beb5ac', '#bbb1a6', '#c4b8ad', '#baafa6'])[Math.floor(rand() * 4)]
      c.fillRect(x + 1, y + 1, n / 6 - 1.4, n / 8 - 1.4)
      c.fillStyle = 'rgba(255,242,225,.37)'
      c.fillRect(x + 1, y + 1, n / 6 - 2, 0.82)
      c.fillRect(x + 1, y + 1, 0.82, n / 8 - 2)
    }
    const pixels = c.getImageData(0, 0, n, n)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grain = (rand() + rand() - 1) * 22 + (rand() > 0.984 ? -35 : 0)
      for (let j = i; j < i + 3; j++) pixels.data[j] += grain
    }
    c.putImageData(pixels, 0, 0)
  })
}

export function plane(scene, x, y, z, w, d, color, map, repeat = 7, granite = false) {
  const geom = new T.PlaneGeometry(w, d)
  const uv = geom.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / repeat, uv.getY(i) * d / repeat)
  const mat = granite
    ? new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.009, roughness: 0.79, metalness: 0.035 })
    : new T.MeshLambertMaterial({ map: map || null, color })
  const mesh = new T.Mesh(geom, mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  mesh.position.set(x, y, z)
  scene.add(mesh)
  return mesh
}

// World-space windows on all four walls. Mipmaps filter individual panes in the distance.
export function facadeMaterial(glass) {
  const map = texture(512, (c, n) => {
    const rand = random(glass ? 7 : 8)
    c.fillStyle = glass ? '#8ab5ce' : '#fff4df'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = 64 * i, y = 64 * j
      if (glass) {
        c.fillStyle = ['#c2cad1', '#afbfc8', '#b5c2c6', '#c3cad0', '#94a0ac', '#dae2e7'][Math.floor(rand() * 6)]
        c.fillRect(x, y, 64, 64)
        c.fillStyle = '#586270'
        c.fillRect(x, y + 51, 64, 11)
        c.fillStyle = '#bcc3cd'
        c.fillRect(x, y, 3, 64)
        c.fillRect(x, y, 64, 3)
      } else {
        c.fillStyle = '#8d8992'
        c.fillRect(x + 9, y + 9, 44, 42)
        c.fillStyle = rand() < 0.096 ? '#fcd393' : ['#486279', '#62859b', '#5c7189'][Math.floor(rand() * 3)]
        c.fillRect(x + 11, y + 12, 40, 38)
        c.fillStyle = '#fdf1db'
        c.fillRect(x + 30, y + 12, 2, 42)
        c.fillRect(x + 7, y + 50, 48, 4)
        c.fillStyle = '#bca99c'
        c.fillRect(x, y + 57, 64, 4)
      }
    }
  })
  const mat = new T.MeshLambertMaterial({ vertexColors: true, map })
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec3 p = position;
      vMapUv = abs(normal.y) > 0.6 ? vec2(0.002) : vec2(abs(normal.x) > 0.6 ? p.z : p.x, p.y) / vec2(24.0, 27.0);
    `)
  }
  return mat
}

export function contactTexture() {
  return texture(128, c => {
    const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, 'rgba(16,24,35,0.8)')
    gradient.addColorStop(0.5, 'rgba(16,24,35,0.56)')
    gradient.addColorStop(1, 'rgba(16,24,35,0)')
    c.fillStyle = gradient
    c.fillRect(0, 0, 128, 128)
  })
}
