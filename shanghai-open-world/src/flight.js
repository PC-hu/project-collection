import * as T from 'three'
import { angleDiff, stops } from './layout.js'

// Guide players from the Bund across the river, up through the skyline and
// through the financial centre. Rings are scored by crossing their planes.
export const course = [
  [-87, 21, 8], [8, 41, 21], [104, 47, 4], [215, 84, -21], [306, 119, -24],
  [398, 157, -14], [463, 194, 43], [479, 215, 87], [533, 231, 94],
].map(([x, y, z], i) => ({ x, y, z, r: i === 8 ? 10 : 16 }))

export class TimeTrial {
  index = -1
  time = 0
  get goal() { return course[this.index] }
  begin(p) {
    p.travel(stops[0])
    p.change('fly')
    p.y = 21
    p.pitch = -0.033
    this.index = this.time = 0
    this.previousX = p.x
  }
  advance(p, dt) {
    if (!this.goal) return
    if (p.mode !== 'fly') {
      this.index = -1
      return
    }
    this.time += dt
    const { x, y, z, r } = this.goal
    if ((this.previousX - x) * (p.x - x) <= 0 && this.previousX !== p.x && Math.hypot(p.z - z, p.y - y) <= r) {
      this.index++
    }
    this.previousX = p.x
  }
}

export function flightTrial(scene) {
  const state = new TimeTrial()
  const rings = course.map(({ x, y, z, r }) => {
    const ring = new T.Mesh(new T.TorusGeometry(r, 0.49, 7, 64), new T.MeshBasicMaterial({
      color: 0xff762a, transparent: true, depthWrite: false, fog: false,
    }))
    ring.position.set(x, y, z)
    ring.rotation.y = Math.PI / 2
    const rim = new T.Mesh(new T.TorusGeometry(r - 0.65, 0.176, 5, 64), new T.MeshBasicMaterial({ color: 0xfffbdc }))
    ring.add(rim)
    ring.visible = false
    scene.add(ring)
    return ring
  })
  const ui = document.querySelector('#trial')
  const score = document.querySelector('#trialStats')
  const pointer = document.querySelector('#direction')
  const best = document.querySelector('#record')
  function record() {
    try {
      const time = Number(localStorage.getItem('sh-roam:trial'))
      if (time > 0) {
        best.textContent = '最佳 ' + time.toFixed(1) + ' 秒'
        return time
      }
    } catch {}
    return Infinity
  }
  record()
  const cancel = () => {
    state.index = -1
    ui.hidden = true
    rings.forEach(ring => { ring.visible = false })
  }
  document.querySelector('#cancelTrial').onclick = cancel
  function update(p, dt, notify) {
    if (state.index < 0) return
    const last = state.index
    state.advance(p, dt)
    if (!state.goal) {
      if (state.index === course.length) {
        const improved = state.time < record()
        if (improved) {
          try { localStorage.setItem('sh-roam:trial', state.time) } catch {}
          record()
        }
        notify((improved ? '新纪录！' : '穿云完成！') + '　' + state.time.toFixed(1) + ' 秒')
      }
      return cancel()
    }
    if (last !== state.index) notify('穿过光环　' + state.index + ' / ' + course.length)
    const goal = state.goal
    const dx = goal.x - p.x, dz = goal.z - p.z, dy = Math.round(goal.y - p.y)
    const turn = angleDiff(Math.atan2(dx, -dz), p.view)
    ui.hidden = false
    pointer.style.transform = 'rotate(' + turn + 'rad)'
    const height = Math.abs(dy) > 3 ? (dy > 0 ? '升 ' : '降 ') + Math.abs(dy) + ' m' : '保持高度'
    score.textContent = (state.index + 1) + '/9　' + Math.round(Math.hypot(dx, dz)) + ' m　' + height + '　' + state.time.toFixed(1) + ' s'
    rings.forEach((ring, i) => {
      ring.visible = i === state.index || i === state.index + 1
      ring.material.opacity = i === state.index ? 1 : 0.44
      ring.children[0].visible = i === state.index
    })
  }
  return { begin: p => state.begin(p), update, cancel }
}
