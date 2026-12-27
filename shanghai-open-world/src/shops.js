import * as T from 'three'
import { Model, random } from '../assets/kit.js'

const labels = [
  ['浦江照相馆', 'RIVER STUDIO', '#943f36'], ['申城书局', 'SHENCHENG BOOKS', '#155859'],
  ['梧桐咖啡', 'PLANE TREE COFFEE', '#513b36'], ['春申茶社', 'CHUNSHEN TEA', '#1e6747'],
  ['海棠花店', 'BEGONIA', '#ce605d'], ['南风面馆', 'NANFENG NOODLES', '#bf342a'],
  ['弄堂生煎', 'LONGTANG', '#c25230'], ['云间百货', 'YUNJIAN', '#2d4971'],
  ['南京东路', 'E. NANJING RD.', '#1670a6'], ['中山东一路', 'E. ZHONGSHAN NO.1 RD.', '#146da0'],
  ['滨江大道', 'BINJIANG AVE.', '#1674b3'], ['世纪大道', 'CENTURY AVE.', '#107291'],
]
function atlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const c = canvas.getContext('2d')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const [i, [title, subtitle, color]] of labels.entries()) {
    const y = i * 128
    c.fillStyle = color
    c.fillRect(0, y, 1024, 128)
    c.fillStyle = '#fff6d9'
    c.font = 'bold 76px "Microsoft YaHei", sans-serif'
    c.fillText([...title].join('  '), 512, y + 47)
    c.font = 'bold 24px Arial, sans-serif'
    c.fillText([...subtitle].join(' '), 512, y + 103)
    if (i >= 8) {
      c.font = 'bold 68px Arial'
      c.fillText('←', 115, y + 64)
      c.fillText('→', 909, y + 64)
    } else {
      c.fillRect(64, y + 62, 157, 3)
      c.fillRect(803, y + 62, 157, 3)
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function shops(scene, blocks, solids) {
  const rand = random(640), facades = new Model(), signs = new Model(), uv = []
  function sign(x, y, z, yaw, w, h, id) {
    const dx = w / 2 * Math.cos(yaw), dz = -w / 2 * Math.sin(yaw)
    signs.face([[x - dx, y - h / 2, z - dz], [x + dx, y - h / 2, z + dz],
      [x + dx, y + h / 2, z + dz], [x - dx, y + h / 2, z - dz]], 0xffffff)
    const top = 1 - (id + 0.01) / 16, bottom = top - 0.98 / 16
    uv.push(0, bottom, 1, bottom, 1, top, 0, top)
  }
  for (const { x, z, w, d } of blocks) {
    if (x === -235 || Math.abs(x) > 764 || Math.abs(z) > 636 || x > 0 && x < 591) continue
    const side = Math.abs(z + 128) < 58 ? -Math.sign(z + 128) : (rand() > 0.5 ? 1 : -1)
    const face = z + side * (d / 2 + 0.31)
    const length = Math.min(w - 2, 41.5)
    facades.box(x, 1.994, face, length, 3.996, 0.53, 0x183951)
    for (let i = -1; i <= 1; i++) {
      const sx = x + i * length / 3, id = Math.floor(rand() * 8)
      const palette = parseInt(labels[id][2].slice(1), 16)
      const origin = face + side * 0.33
      sign(sx, 3.861, origin + side * 0.06, side > 0 ? 0 : Math.PI, length / 3 - 0.26, 1.44, id)
      facades.box(sx, 3, origin + side * 0.42, length / 3 - 0.249, 0.203, 1.4, palette, 0, 0.196 * side)
      facades.box(sx, 0.299, origin, length / 3 - 0.144, 0.611, 0.236, 0xbba590)
      facades.box(sx, 2.42, origin, length / 3 - 0.154, 0.107, 0.226, 0xe0c195)
      for (let j = -2; j <= 2; j++) {
        facades.box(sx + j * length / 15, 1.475, origin, 0.139, 2.961, 0.198, 0xa39382)
      }
    }
    solids.add(x, face, length, 1.039, 4.43)
  }
  for (const [x, z, yaw, id] of [[-181, -109, 0, 8], [-322, -110, 0, 8], [-455, -111, 0, 8],
    [-208, -118, Math.PI / 2, 9], [-208, 14, Math.PI / 2, 9], [170, -14, 0, 10], [343, 146, 0, 11]]) {
    facades.cyl(x, 1.93, z, 0.108, 0.081, 3.92, 0x406070, 8)
    facades.box(x, 3.84, z, 4.85, 1.02, 0.14, 0xcfdcdb, yaw)
    for (const side of [0, Math.PI]) {
      sign(x + Math.sin(yaw + side) * 0.086, 3.84, z + Math.cos(yaw + side) * 0.086, yaw + side, 4.76, 0.923, id)
    }
    solids.add(x, z, 0.237, 0.237, 4.3, true)
  }
  const panels = signs.mesh('Store names', new T.MeshBasicMaterial({ map: atlas() }))
  panels.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  scene.add(facades.mesh('Arcades'), panels)
}
