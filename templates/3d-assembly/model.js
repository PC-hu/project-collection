import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// A fan above a fin array and copper base. Each group owns its local geometry.
export function createModel() {
  const object = new T.Group()
  const base = new T.Group(), sink = new T.Group(), rotor = new T.Group(), cover = new T.Group()
  object.add(base, sink, rotor, cover)
  const metal = (color, metalness = 0.73) => new T.MeshStandardMaterial({ color, metalness, roughness: 0.31, side: T.DoubleSide })
  const copper = metal(0xe58248), silver = metal(0xb8c4c8), graphite = metal(0x323d43, 0.42)
  const box = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r)
  const disc = (r, h) => new T.CylinderGeometry(r, r, h, 64)
  function add(group, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  add(base, box(2.85, 0.17, 2.85, 0.06), copper)
  add(base, box(1.9, 0.09, 1.9, 0.04), silver, 0, -0.12)
  add(sink, box(2.78, 0.1, 2.78, 0.03), silver, 0, -0.31)
  const fin = box(0.059, 0.63, 2.77, 0.015)
  for (let i = -11; i <= 11; i++) add(sink, fin, silver, i * 0.12, 0.05)
  const blade = new T.Shape()
  blade.moveTo(0.2, -0.12)
  blade.bezierCurveTo(0.7, -0.39, 1.17, -0.32, 1.185, -0.09)
  blade.quadraticCurveTo(1.18, 0.13, 1.09, 0.41)
  blade.quadraticCurveTo(0.71, 0.12, 0.2, 0.08)
  const geometry = new T.ExtrudeGeometry(blade, { depth: 0.035, bevelSize: 0.01, bevelThickness: 0.012 })
  geometry.rotateX(-Math.PI / 2 + 0.32)
  for (let i = 0; i < 9; i++) add(rotor, geometry, graphite).rotation.y = i * Math.PI * 2 / 9
  add(rotor, disc(0.37, 0.32), graphite)
  add(rotor, disc(0.28, 0.04), copper, 0, 0.17)
  const frame = new T.Shape()
  frame.moveTo(-1.4, -1.4)
  frame.lineTo(1.4, -1.4)
  frame.lineTo(1.4, 1.4)
  frame.lineTo(-1.4, 1.4)
  const hole = new T.Path()
  hole.absarc(0, 0, 1.25, 0, Math.PI * 2, true)
  frame.holes.push(hole)
  const rim = new T.ExtrudeGeometry(frame, { depth: 0.3, bevelThickness: 0.04, bevelSize: 0.035, curveSegments: 32 })
  add(cover, rim, graphite, 0, -0.15).rotation.x = -Math.PI / 2
  for (const x of [-1.18, 1.18]) for (const z of [-1.18, 1.18]) {
    add(cover, disc(0.11, 0.055), silver, x, 0.2, z)
    add(cover, disc(0.055, 0.01), graphite, x, 0.225, z)
  }
  function spread(fraction) {
    base.position.y = -0.55 - 1.12 * fraction
    sink.position.y = -0.1 - 0.35 * fraction
    rotor.position.y = 0.49 + 0.32 * fraction
    cover.position.y = 0.49 + 1.12 * fraction
  }
  spread(0.8)
  function mount(panel, redraw) {
    panel.innerHTML = '<label for="gap">拆解</label><input id="gap" type="range" value="80"><output for="gap">80%</output>'
    const gap = panel.querySelector('input')
    gap.oninput = () => {
      spread(gap.valueAsNumber / 100)
      panel.querySelector('output').value = gap.value + '%'
      redraw()
    }
  }
  return { object, caption: '散热器组件', mount }
}
