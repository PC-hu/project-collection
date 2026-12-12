import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// A compact speaker. Replace this factory with your own model and optional controls.
export function createModel() {
  const object = new T.Group()
  const finishes = { 深松绿: '#245652', 陶土橙: '#c3552a', 沙岩白: '#d9cdb5', 石墨黑: '#35383e' }
  const paint = new T.MeshStandardMaterial({ color: Object.values(finishes)[0], roughness: 0.36, metalness: 0.28 })
  const dark = new T.MeshStandardMaterial({ color: 0x101518, roughness: 0.65 })
  const brass = new T.MeshStandardMaterial({ color: 0xffcc86, metalness: 0.82, roughness: 0.29 })
  function add(geometry, material, x, y, z) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    object.add(mesh)
    return mesh
  }
  const box = (w, h, d, radius) => new RoundedBoxGeometry(w, h, d, 4, radius)
  const disc = (r, h) => new T.CylinderGeometry(r, r, h, 64)
  add(box(3.6, 1.96, 1.48, 0.23), paint, 0, 0, 0)
  add(box(3.34, 1.7, 0.2, 0.1), dark, 0, 0, 0.67)
  const ribs = new T.InstancedMesh(box(0.039, 1.6, 0.095, 0.019), paint, 59)
  for (let i = 0; i < ribs.count; i++) {
    ribs.setMatrixAt(i, new T.Matrix4().makeTranslation((i - 29) * 0.055, 0, 0.792))
  }
  object.add(ribs)
  for (const x of [-1.25, 1.25]) {
    add(box(0.42, 0.12, 0.89, 0.05), dark, x, -1, 0)
    add(disc(0.19, 0.035), dark, x, 1, 0)
    add(disc(0.16, 0.15), brass, x, 1.085, 0)
    add(box(0.015, 0.01, 0.084, 0.003), dark, x, 1.16, 0.088)
  }
  for (let i = -2; i <= 2; i++) add(disc(0.066, 0.07), dark, i * 0.22, 0.993, 0)
  add(box(0.48, 0.18, 0.045, 0.022), brass, 1.2, -0.5, 0.855)
  for (let i = -2; i <= 2; i++) add(box(0.018, 0.105 - Math.abs(i) * 0.03, 0.01, 0.005), dark, 1.2 + i * 0.055, -0.5, 0.88)

  function mount(panel, redraw) {
    for (const [label, color] of Object.entries(finishes)) {
      const button = document.createElement('button')
      button.title = label
      button.dataset.finish = color
      button.style.setProperty('--finish', color)
      button.setAttribute('aria-label', label)
      button.setAttribute('aria-pressed', String(!panel.childElementCount))
      button.onclick = () => {
        paint.color.set(color)
        for (const item of panel.children) item.setAttribute('aria-pressed', String(item === button))
        redraw()
      }
      panel.append(button)
    }
  }
  return { object, caption: '桌面音箱', mount }
}
