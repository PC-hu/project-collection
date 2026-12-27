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

export function paving(asphalt = false) {
  return texture(512, (c, n) => {
    const rand = random(asphalt ? 7 : 4)
    c.fillStyle = asphalt ? '#535965' : '#9d9083'
    c.fillRect(0, 0, n, n)
    if (!asphalt) {
      for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
        c.fillStyle = ['#d4c9b6', '#e1d5be', '#d8cbb7', '#cbbfae', '#d8cdbf'][Math.floor(rand() * 5)]
        const x = i * 128 + (j % 2) * 64
        c.fillRect(x + 1, j * 64 + 1, 126, 62)
        c.fillStyle = '#f2e5ce'
        c.fillRect(x + 1, j * 64 + 1, 126, 1)
        c.fillRect(x + 1, j * 64 + 1, 1, 62)
      }
    }
    for (let i = 0; i < 37500; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.085)' : 'rgba(30,17,28,.07)'
      c.fillRect(rand() * n, rand() * n, 1.8, 1.8)
    }
  })
}

export function plane(scene, x, y, z, w, d, color, map, repeat = 7) {
  const geom = new T.PlaneGeometry(w, d)
  const uv = geom.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / repeat, uv.getY(i) * d / repeat)
  const mesh = new T.Mesh(geom, new T.MeshLambertMaterial({ map: map || null, color }))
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
        c.fillStyle = ['#acd7ea', '#98c2db', '#9ac6d6', '#a8d3ec', '#7fa4bc', '#badbea'][Math.floor(rand() * 6)]
        c.fillRect(x, y, 64, 64)
        c.fillStyle = '#6791a9'
        c.fillRect(x, y + 51, 64, 11)
        c.fillStyle = '#dfebfa'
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
