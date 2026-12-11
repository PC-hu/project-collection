type Camera = { scale: number; x: number; y: number }
type Controls = { minus: HTMLButtonElement; plus: HTMLButtonElement; home: HTMLButtonElement; readout: HTMLOutputElement }

export function bindCamera(
  svg: SVGSVGElement, world: SVGGElement, controls: Controls,
  board: { width: number; height: number }, setScale: (scale: number) => void = () => {},
) {
  const margin = 18
  let size = { width: 0, height: 0 }
  let fit: Camera = { scale: 1, x: 0, y: 0 }
  let camera = fit
  let atHome = true
  let drag: { id: number; x: number; y: number; origin: Camera; moved: boolean } | null = null
  let ignoreClick = false

  function limits() {
    return { min: fit.scale * 0.56, max: Math.max(3.8, fit.scale * 5) }
  }

  function draw() {
    const { x, y, scale } = camera
    world.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`)
    controls.readout.value = `${Math.round(100 * scale / fit.scale)}%`
    controls.minus.disabled = scale <= limits().min
    controls.plus.disabled = scale >= limits().max
    setScale(scale)
  }

  function home() {
    camera = fit
    atHome = true
    draw()
  }

  function resize() {
    const { width, height } = svg.getBoundingClientRect()
    if (width === size.width && height === size.height) return
    const scale = Math.max(0.05, Math.min((width - margin * 2) / board.width, (height - margin * 2) / board.height))
    fit = { scale, x: (width - board.width * scale) / 2, y: (height - board.height * scale) / 2 }
    const offsetX = (width - size.width) / 2
    const offsetY = (height - size.height) / 2
    size = { width, height }
    if (atHome) home()
    else {
      camera = { ...camera, x: camera.x + offsetX, y: camera.y + offsetY }
      draw()
    }
  }

  function zoom(factor: number, x = size.width / 2, y = size.height / 2) {
    const { min, max } = limits()
    const scale = Math.max(min, Math.min(max, camera.scale * factor))
    if (scale === camera.scale) return
    const ratio = scale / camera.scale
    camera = { scale, x: x - (x - camera.x) * ratio, y: y - (y - camera.y) * ratio }
    atHome = false
    draw()
  }

  controls.home.addEventListener('click', home)
  controls.minus.addEventListener('click', () => zoom(1 / 1.28))
  controls.plus.addEventListener('click', () => zoom(1.28))

  svg.addEventListener('wheel', event => {
    event.preventDefault()
    const rect = svg.getBoundingClientRect()
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.height : 1)
    zoom(Math.exp(-pixels * 0.0016), event.clientX - rect.left, event.clientY - rect.top)
  }, { passive: false })

  svg.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    ignoreClick = false
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: camera, moved: false }
  })
  svg.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return
      drag.moved = true
      svg.setPointerCapture(event.pointerId)
      svg.classList.add('panning')
    }
    camera = { ...drag.origin, x: drag.origin.x + dx, y: drag.origin.y + dy }
    atHome = false
    draw()
  })
  function endDrag(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return
    ignoreClick = drag.moved
    drag = null
    svg.classList.remove('panning')
  }
  svg.addEventListener('pointerup', endDrag)
  svg.addEventListener('pointercancel', endDrag)
  svg.addEventListener('lostpointercapture', endDrag)
  svg.addEventListener('click', event => {
    if (!ignoreClick || event.detail === 0) return
    event.stopImmediatePropagation()
    ignoreClick = false
  }, { capture: true })

  svg.addEventListener('keydown', event => {
    if (event.target !== svg) return
    const distance = 36
    const movement: Record<string, [number, number]> = {
      ArrowLeft: [distance, 0], ArrowRight: [-distance, 0], ArrowUp: [0, distance], ArrowDown: [0, -distance],
    }
    const offset = movement[event.key]
    if (offset) {
      camera = { ...camera, x: camera.x + offset[0], y: camera.y + offset[1] }
      atHome = false
      draw()
    } else if (event.key === '+' || event.key === '=') zoom(1.28)
    else if (event.key === '-') zoom(1 / 1.28)
    else if (event.key === 'Home') home()
    else return
    event.preventDefault()
  })

  new ResizeObserver(resize).observe(svg)
  resize()
  return { home }
}
