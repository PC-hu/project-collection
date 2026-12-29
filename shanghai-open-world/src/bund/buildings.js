import * as T from 'three'
import { Model, random } from '../../assets/kit.js'
import { pearl, tower, world, jinmao } from '../../assets/skyline.js'
import { aurora } from '../../assets/aurora.js'
import { waterfront } from './waterfront.js'
import { atDepth } from './lens.js'
import { finish, curtainWall, waterfrontProbe } from './materials.js'

// Roof centres and widths measured in the 1920 × 1280 working frame. Depth
// separates the four rows of buildings and controls parallax and occlusion.
const offices = [
  // u, roof, span, depth, tint, envelope, lateral roof drop
  [67, 875, 46, 2680, 0x8e9aa7, 'glass', 4],
  [165, 939, 49, 2300, 0xbbbabb, 'stone'],
  [249, 801, 52, 1530, 0x89aabe, 'glass', 6],
  [341, 850, 81, 1330, 0x616f83, 'ribbon', 6],
  [481, 791, 59, 1150, 0x76969b, 'glass', 42],
  [605, 764, 49, 1260, 0x466477, 'ribbon', -18],
  [662, 811, 48, 1210, 0xb6a598, 'stone', -20],
  [728, 742, 55, 1340, 0x797988, 'glass', 4],
  [779, 737, 54, 1270, 0x79838b, 'glass', -30],
  [801, 762, 77, 1140, 0x858f99, 'ribbon', 42],
  [889, 722, 43, 1340, 0x728483, 'round'],
  [1074, 640, 77, 1175, 0x8296a0, 'ribbon', 20],
  [1163, 625, 78, 1135, 0x83939c, 'ribbon', -16],
  [1279, 705, 84, 1060, 0x78adaf, 'valley', 35],
  [1416, 691, 83, 1095, 0x54716c, 'round'],
  [1727, 779, 44, 1520, 0x968879, 'stone'],
  [1797, 794, 47, 1730, 0xab9c90, 'stone', -5],
  [1849, 829, 41, 1840, 0x9b9790, 'stone'],
  [1888, 844, 37, 1890, 0x73808c, 'stone'],
  [719, 775, 88, 968, 0xb9a38f, 'stone'],
  [901, 804, 58, 1000, 0x9b8174, 'stone'],
  [962, 808, 111, 902, 0x9f9d9b, 'glass', 5],
  [1073, 862, 68, 860, 0xa49d99, 'ribbon'],
]

const stone = 0xb4a99b, steel = 0x687581, shadow = 0x292e39

function highRises(scene) {
  const ceramic = finish(0.56, 0.09)
  ceramic.emissive.set(0x30313a)
  for (const [model, u, top, height, span, widthScale, yaw] of [
    [pearl(), 558, 199, 216, 468, 0.965, Math.PI * 0.355],
    [tower(), 1466, 338, 296, 632, 0.535, -0.08],
    [world(), 1314, 542, 256, 492, 0.68, -1.806],
    [jinmao(), 1274, 562, 211, 421, 0.96, 0.15],
  ]) {
    const depth = (span - 9.2) / (atDepth(u, top, 1).y - 9.2)
    const pos = atDepth(u, top, depth)
    model.position.set(pos.x, 0, pos.z)
    model.rotation.y = yaw
    model.scale.set(widthScale, 1, widthScale).multiplyScalar(span / height)
    if (model.name === 'Oriental Pearl') model.material = ceramic
    if (model.name === 'World Financial Center') {
      // In this oblique view the trapezoid's crosspiece rises to the right.
      const p = model.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i)
        const top = Math.max(0, (y - 172) / 84)
        const lift = y < 213 ? Math.max(0, (y - 159) / 54) : Math.max(0, (249 - y) / 36)
        p.setY(i, y + 16.3 * lift - top * z * 0.124)
        const edge = 1 - Math.min(1, (Math.abs(z) / 26) ** 3)
        p.setZ(i, z * (1 + 0.75 * top * (1 - top) * edge))
      }
      model.geometry.computeVertexNormals()
    }
    scene.add(model)
  }
}

function goldFacade(scene) {
  const model = aurora()
  const { x, y, z } = atDepth(1610, 681, 1110)
  model.scale.set(2.18, y / 96, 2.18)
  model.position.set(x, 0, z)
  model.rotation.y = -Math.atan2(x, -z)
  // Only the fixed view sees this neighbourhood. Keep the reusable material
  // independent of camera, environment texture and game lighting.
  const glass = model.material[1].clone()
  glass.envMap = waterfrontProbe()
  glass.roughness = 0.049
  glass.metalness = 0.91
  glass.envMapIntensity = 0.76
  model.material[1] = glass
  scene.add(model)
}

export function businessDistrict(scene) {
  highRises(scene)
  goldFacade(scene)
  waterfront(scene)
  const trim = new Model(), glass = new Model(), ribbon = new Model(), masonry = new Model()
  const rand = random(530)
  for (const [u, top, span, d, paint, type, drop = 0] of offices) {
    const { x, y: h, z, scale: k } = atDepth(u, top, d)
    const w = span * k, half = w / 2, depth = w * 0.56
    const shell = type === 'stone' ? masonry : type === 'ribbon' ? ribbon : glass
    if (type === 'round') {
      shell.cyl(x, h / 2, z, half, half, h, paint, 40)
      for (let i = 0; i < 32; i++) {
        const a = i * Math.PI / 16
        trim.cyl(x + Math.sin(a) * half, h / 2, z + Math.cos(a) * half, 0.24, 0.24, h, steel, 5)
      }
      for (const dy of [0, 0.12, 0.145, 0.16, 0.21, 0.47]) {
        trim.cyl(x, h * (1 - dy), z, half + 0.5, half + 0.5, dy === 0.145 ? 5 : 1, dy === 0 ? stone : shadow, 40)
      }
      if (u === 889) {
        trim.cyl(x, h, z, half + 1, half + 1, 6, shadow, 32)
        trim.cyl(x - 10, h + 11, z, 0.36, 0.18, 28, steel)
      }
      continue
    }
    const left = x - half, right = x + half, front = z + depth / 2, rear = z - depth / 2
    const valley = type === 'valley'
    // Folded curtain walls with a narrow return on either side.
    const rim = [[left, front - depth * 0.32, h + Math.min(drop, 0) * k],
      [left + w * 0.14, front, h + Math.min(drop, 0) * k - (valley ? 8 : 0)],
      [x + w * (valley ? 0 : 0.13), front + 3, h - (valley ? drop * k : 0)],
      [right - w * 0.1, front, h - Math.max(drop, 0) * k * (valley ? 0.57 : 0.5)],
      [right, front - depth * 0.26, h - Math.max(drop, 0) * k],
      [right, rear, h - Math.max(drop, 0) * k], [left, rear, h + Math.min(drop, 0) * k]]
    for (let j = 0; j < rim.length; j++) {
      const [a, b, y] = rim[j], [c, e, v] = rim[(j + 1) % rim.length]
      shell.face([[a, 0, b], [c, 0, e], [c, v, e], [a, y, b]], paint)
      trim.rod([a, y, b], [c, v, e], 0.82, steel)
      trim.rod([a, 0, b], [a, y, b], valley ? 1.24 : 0.54, j === 2 ? shadow : steel)
      if (type === 'ribbon' || valley) {
        for (const t of [0.19, 0.41, 0.69, 0.71]) {
          trim.rod([a, h * t, b], [c, h * t, e], 1.32, shadow)
        }
      }
    }
    if (type === 'stone' || u === 962) {
      for (let i = 0; i <= span / 9; i++) {
        const dx = left + i * 9 * k
        trim.box(dx, h * 0.49, front + 3.2, 1.34, h * 0.98, 1.54, u === 962 ? 0xe0e0df : stone)
      }
      for (let j = 0; j < h - 2; j += u === 962 ? 11 : 18) {
        trim.box(x, j, z, w + 2.3, 1, depth + 7, u === 962 ? 0xe2e1df : stone)
      }
    }
    if (u === 1074 || u === 1163 || u === 605) {
      const dir = Math.sign(drop)
      trim.box(x - dir * 8, h - 9, front + 2, 28, 5, 1, 0xd8dbd8)
      for (let t = 0; t < 7; t++) trim.box(x - dir * 8 - 10 + t * 3, h - 9, front + 2.65, 1.54, 2.8, 0.6, shadow)
      trim.cyl(x - dir * 9, h + 4, z, 0.38, 0.14, 9, steel)
      trim.rod([x - dir * 9, h + 4, z], [x, h + 4, z], 0.51, steel)
    }
    if (u === 249) {
      glass.box(x, h * 0.38, z, 1.41 * w, h * 0.76, w, paint)
      trim.cyl(x, h + 7, z, 21, 21, 14, shadow, 20)
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * i / 6
        trim.rod([x + Math.sin(a) * 22, h + 14, z + Math.cos(a) * 22], [x, h + 27, z], 0.66, steel)
      }
      trim.cyl(x, h + 45, z, 2.3, 0.35, 53, steel, 8)
    }
    if (u === 719) {
      for (let i = 0; i < 16; i++) {
        function rib(k) {
          const a = i * Math.PI / 8
          return [x + 7 + 17.2 * Math.cos(a) * Math.cos(k), h + 10 + 21.4 * Math.sin(k),
            z + 17.2 * Math.sin(a) * Math.cos(k)]
        }
        for (let j = 0; j < 6; j++) trim.rod(rib(j * Math.PI / 12), rib((j + 1) * Math.PI / 12), 0.36, shadow)
      }
      masonry.box(x - 23, h * 0.46, z - 13, 54, h * 0.92, 49, 0xb7a999)
      trim.oval(x + 7, h + 10, z, 17, 21, 17, 0x545763, 24)
      trim.cyl(x + 7, h + 6, z, 18, 18, 7, stone, 24)
      trim.cyl(x + 7, h + 31, z, 3, 0.7, 5, shadow)
    }
    if (u === 901) {
      trim.cyl(x + 5, h + 7, z, 15, 15, 12, 0x75614d, 24)
      trim.cyl(x + 5, h + 14, z, 23, 4, 8, 0x897b6f, 32)
    }
  }

  // Receding residential slabs and smaller shopping podiums.
  for (let i = 0; i < 65; i++) {
    const u = rand() * 2100 - 90, top = 865 + rand() * 115 + (u < 200 ? 50 : 0)
    const { x, y, z } = atDepth(u, top, 2150 + rand() * 840)
    if (y < 5) continue
    const w = 26 + rand() * 70
    masonry.box(x, y / 2, z, w, y, w, rand() > 0.5 ? 0x8a8380 : 0x939b9d)
    trim.box(x, y + 1, z, w * 0.68, 4, w * 0.67, steel)
  }
  for (const [u, v, w, color] of [[789, 918, 284, 0x51463f]]) {
    const { x, y, z, scale: k } = atDepth(u, v, 795)
    ribbon.box(x, y / 2, z, w * k, y, 32, color)
    for (let j = 0; j < y; j += 6) trim.box(x, j, z, w * k + 1, 1.7, 34, color)
    for (let j = 0; j < 7; j++) trim.box(x + (rand() - 0.5) * w * k, y + 1, z, 6, 7 * rand(), 8, steel)
  }
  for (const [u, v, span, h, paint] of [[666, 918, 34, 42, 0x87817b], [687, 933, 13, 22, 0x392a23],
    [857, 929, 13, 29, 0x50362b], [887, 924, 20, 32, 0x423c34], [1119, 887, 43, 48, 0x465f85],
    [1150, 948, 53, 17, 0x8e8a7f], [1173, 970, 27, 19, 0x343434], [1320, 900, 39, 14, 0x4a4242]]) {
    const { x, y, z, scale } = atDepth(u, v, 752)
    glass.box(x, y - h/2, z, span * scale, h, 21, paint)
    trim.box(x, y, z, span * scale + 0.96, 1.2, 21.2, steel)
  }
  const badge = atDepth(797, 934, 777)
  trim.rod([badge.x, badge.y, -778], [badge.x, badge.y, -775], 13.4, 0x7c9ec7, 36)
  trim.rod([badge.x, badge.y, -776], [badge.x, badge.y, -774], 11, 0x354560, 36)
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI / 16
    trim.oval(badge.x + Math.sin(angle) * 10, badge.y + Math.cos(angle) * 10, -774, 0.56, 0.56, 0.79, 0xc0c4b6)
    if (i < 10) trim.rod([badge.x - 6 + i * 1.42, badge.y - 5, -774], [badge.x - 6 + i * 1.42, badge.y + rand() * 9 - 2, -774],
      0.65, i > 5 ? 0xba4249 : 0xc1b8b0)
  }
  scene.add(glass.mesh('Prismatic offices', curtainWall()), masonry.mesh('Hotels', curtainWall('stone')),
    ribbon.mesh('Ribbed cladding', curtainWall('ribbon')), trim.mesh('Piers and cornices', finish(0.46, 0.19)))
}

// Draw the lettering from type, without embedding brand artwork or a photograph.
export function roofLettering(scene) {
  for (const [text, u, v, w, h, d, color] of [
    ['震 旦', 1611, 692, 61, 23, 1057, '#622926'],
    ['上海国际会议中心', 384, 885, 88, 6, 724, '#624232'],
    ['东 方 明 珠', 799, 958, 68, 7, 763, '#dbc19b'],
    ['浦 东', 1395, 706, 23, 7, 1054, '#e0d8b9'],
    ['浦东香格里拉', 1432, 789, 39, 7, 881, '#c89437'],
    ['花旗集团', 1674, 705, 33, 7, 1235, '#aaa89f'],
    ['未来资产', 1430, 704, 33, 6, 1041, '#dbd2bf'],
    ['中国太平', 1485, 744, 27, 6, 1042, '#b8b9be'],
  ]) {
    const canvas = document.createElement('canvas')
    canvas.width = w * 6
    canvas.height = h * 6
    const c = canvas.getContext('2d')
    c.font = '700 ' + 5.6 * h + 'px sans-serif'
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, w * 3, h * 3, w * 6)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const { x, y, z, scale } = atDepth(u, v, d)
    const letters = new T.Mesh(new T.PlaneGeometry(w * scale, h * scale),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
    letters.position.set(x, y, z)
    scene.add(letters)
  }
}
