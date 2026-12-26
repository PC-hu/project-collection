import { Vector3 } from 'three'

export const parts = {
  blades: ['主旋翼桨叶', 'fan', '四片桨叶绕主轴旋转，同时可绕各自的长轴翻转。'],
  head: ['旋翼头', 'cog', '把主轴和各片桨叶相连，桨根能随桨距杆转动。'],
  links: ['桨距杆', 'spline', '橙色连杆将倾斜盘上环的运动传到桨根。'],
  plate: ['倾斜盘', 'disc-3', '上环随旋翼转动，下环保持方位，两环一起升降和倾斜。'],
  mast: ['主轴', 'cylinder', '旋翼头围绕这条轴线转动。'],
  cabin: ['机身与座舱', 'cuboid', '虚构的轻型民用机身和驾驶舱。'],
  tail: ['尾梁与尾桨', 'orbit', '尾梁末端为涵道式尾桨。'],
  skids: ['起落滑橇', 'align-end-horizontal', '机身下方的两条着地滑橇。'],
}

export function createLabels(container, { model, camera }) {
  const { layers } = model
  const svg = container.querySelector('svg')
  function element(type) {
    const tag = document.createElementNS(svg.namespaceURI, type)
    svg.append(tag)
    return tag
  }
  const items = Object.entries(parts).map(([key, [title]]) => {
    const name = document.createElement('div')
    name.textContent = title
    container.append(name)
    return { key, name, line: element('path'), dot: element('circle') }
  })
  // Follow the nearest exposed link and the leftmost blade as the rotor turns.
  const world = (node, x = 0, y = 0, z = 0) => new Vector3(x, y, z).applyMatrix4(node.matrixWorld)
  const anchors = {
    blades: () =>
      layers.blades.children
        .map((a) => world(a.children[0], close ? 1.1 : 1.8, 0, 0))
        .sort((a, b) => a.clone().project(camera).x - b.clone().project(camera).x)[0],
    head: () => world(layers.head, 0, 0.162, 0),
    links: () =>
      layers.links.children
        .map((link) => world(link.children[0]))
        .sort((a, b) => a.distanceTo(camera.position) - b.distanceTo(camera.position))[0],
    plate: () => world(layers.plate, 0.1, 0, 0.238),
    mast: () => world(layers.mast, 0, 1.485, 0),
    cabin: () => world(layers.cabin, -1.1, -0.183, 0.94),
    skids: () => world(layers.skids, -0.951, -1.435, 1.012),
    tail: () => world(layers.tail, 5.2, 0.71, 0),
  }

  return function position(mode) {
    if (container.hidden) return
    const w = container.clientWidth,
      h = container.clientHeight
    const close = mode === 'rotor'
    const right = ['head', 'plate', 'tail', 'skids']
    const floor = h - 104
    const rows = [[], []]
    for (const item of items) {
      const { key, line, dot, name } = item
      const q = anchors[key]().project(camera)
      const x = (q.x + 1) * w * 0.5,
        y = (1 - q.y) * h * 0.5
      const visible =
        layers[key].visible &&
        Math.abs(q.z) < 1 &&
        x > 0 &&
        x < w &&
        y > 0 &&
        y < h &&
        !(close && ['cabin', 'tail', 'skids'].includes(key))
      name.hidden = !visible
      line.style.display = dot.style.display = visible ? '' : 'none'
      if (visible) rows[Number(right.includes(key))].push({ ...item, x, y })
    }
    for (const [side, row] of rows.entries()) {
      row.sort((a, b) => a.y - b.y)
      let last = side || mode !== 'whole' ? 44 : 164
      row.forEach(({ key, x, y, name, line, dot }, i) => {
        const top = Math.min(
          floor - 43 * (row.length - i - 1),
          Math.max(last, y + (key === 'head' ? -14 : key === 'links' ? 26 : key === 'blades' ? -60 : 0)),
        )
        last = top + 43
        const left = side
          ? Math.min(w - name.offsetWidth - 22, Math.max(w * 0.697, x + 62))
          : Math.max(24, Math.min(w * 0.205, x - 130))
        const end = left + (side ? 0 : name.offsetWidth)
        name.style.left = left + 'px'
        name.style.top = top + 'px'
        line.setAttribute('d', `M${x} ${y} L${end + (x - end) * 0.43} ${top} H${end}`)
        dot.setAttribute('cx', x)
        dot.setAttribute('cy', y)
        dot.setAttribute('r', 4.3)
      })
    }
  }
}
