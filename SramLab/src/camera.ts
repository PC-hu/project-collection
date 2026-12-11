export type Viewport = { scale: number; x: number; y: number; width: number; height: number }
type Controls = { minus: HTMLButtonElement; plus: HTMLButtonElement; home: HTMLButtonElement; readout: HTMLOutputElement }

export function bindViewport(
  surface: SVGSVGElement | HTMLCanvasElement, controls: Controls,
  board: { width: number; height: number }, render: (view: Viewport) => void,
) {
  const events: GlobalEventHandlers = surface
  const margin = 18
  let width = 1
  let height = 1
  let fit = { scale: 1, x: 0, y: 0 }
  let camera = fit
  let atHome = true
  let ignoreClick = false
  let dragging = false
  const pointers = new Map<number, { x: number; y: number }>()
  const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })

  function limits() {
    return { min: fit.scale * 0.56, max: Math.max(3.8, fit.scale * 5) }
  }

  function draw() {
    controls.readout.value = `${Math.round(100 * camera.scale / fit.scale)}%`
    controls.minus.disabled = camera.scale <= limits().min
    controls.plus.disabled = camera.scale >= limits().max
    render({ ...camera, width, height })
  }

  function home() {
    camera = fit
    atHome = true
    draw()
  }

  function resize() {
    const size = surface.getBoundingClientRect()
    if (size.width <= 0 || size.height <= 0 || (size.width === width && size.height === height)) return
    const scale = Math.max(0.0001, Math.min((size.width - margin * 2) / board.width, (size.height - margin * 2) / board.height))
    fit = {
      scale, x: (size.width - board.width * scale) / 2,
      y: (size.height - board.height * scale) / 2,
    }
    const offsetX = (size.width - width) / 2
    const offsetY = (size.height - height) / 2
    width = size.width
    height = size.height
    if (atHome) home()
    else {
      camera = { ...camera, x: camera.x + offsetX, y: camera.y + offsetY }
      draw()
    }
  }

  function zoom(factor: number, x = width / 2, y = height / 2, destinationX = x, destinationY = y) {
    const { min, max } = limits()
    const scale = Math.max(min, Math.min(max, camera.scale * factor))
    const ratio = scale / camera.scale
    camera = { scale, x: destinationX - (x - camera.x) * ratio, y: destinationY - (y - camera.y) * ratio }
    atHome = false
    draw()
  }

  function pan(dx: number, dy: number) {
    camera = { ...camera, x: camera.x + dx, y: camera.y + dy }
    atHome = false
    draw()
  }

  function focus(x: number, y: number, scale: number) {
    const { min, max } = limits()
    const next = Math.max(min, Math.min(max, scale))
    camera = { scale: next, x: width / 2 - next * x, y: height / 2 - next * y }
    atHome = false
    draw()
  }

  controls.home.addEventListener('click', home)
  controls.minus.addEventListener('click', () => zoom(1 / 1.28))
  controls.plus.addEventListener('click', () => zoom(1.28))

  events.addEventListener('wheel', (event: WheelEvent) => {
    event.preventDefault()
    const rect = surface.getBoundingClientRect()
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1)
    zoom(Math.exp(-pixels * 0.0016), event.clientX - rect.left, event.clientY - rect.top)
  }, { passive: false })

  events.addEventListener('pointerdown', (event: PointerEvent) => {
    if (event.button !== 0 || pointers.size === 2) return
    if (pointers.size === 0) ignoreClick = false
    pointers.set(event.pointerId, point(event))
    if (event.pointerType === 'touch') surface.setPointerCapture(event.pointerId)
  })

  events.addEventListener('pointermove', (event: PointerEvent) => {
    const previous = pointers.get(event.pointerId)
    if (!previous) return
    const next = point(event)
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1]
    if (other) {
      const before = Math.hypot(other.x - previous.x, other.y - previous.y)
      const after = Math.hypot(other.x - next.x, other.y - next.y)
      const rect = surface.getBoundingClientRect()
      if (before && after) zoom(after / before,
        (other.x + previous.x) / 2 - rect.left, (other.y + previous.y) / 2 - rect.top,
        (other.x + next.x) / 2 - rect.left, (other.y + next.y) / 2 - rect.top)
    } else {
      const dx = next.x - previous.x
      const dy = next.y - previous.y
      if (!dragging && Math.hypot(dx, dy) < 5) return
      if (!dragging) surface.setPointerCapture(event.pointerId)
      pan(dx, dy)
    }
    dragging = true
    ignoreClick = true
    surface.classList.add('panning')
    pointers.set(event.pointerId, next)
  })

  function endDrag(event: PointerEvent) {
    pointers.delete(event.pointerId)
    if (pointers.size) return
    dragging = false
    surface.classList.remove('panning')
  }
  events.addEventListener('pointerup', endDrag)
  events.addEventListener('pointercancel', endDrag)
  events.addEventListener('lostpointercapture', endDrag)
  events.addEventListener('pointerleave', (event: PointerEvent) => {
    if (!surface.hasPointerCapture(event.pointerId)) endDrag(event)
  })
  events.addEventListener('click', event => {
    if (!ignoreClick || event.detail === 0) return
    event.stopImmediatePropagation()
    ignoreClick = false
  }, { capture: true })

  const direction: Record<string, readonly [number, number]> = {
    ArrowLeft: [36, 0], ArrowRight: [-36, 0], ArrowUp: [0, 36], ArrowDown: [0, -36],
  }
  events.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.target !== surface) return
    const offset = direction[event.key]
    if (offset) pan(...offset)
    else if (event.key === '+' || event.key === '=') zoom(1.28)
    else if (event.key === '-') zoom(1 / 1.28)
    else if (event.key === 'Home') home()
    else return
    event.preventDefault()
  })

  new ResizeObserver(resize).observe(surface)
  resize()
  return { home, focus }
}

export function bindCamera(
  svg: SVGSVGElement, world: SVGGElement, controls: Controls,
  board: { width: number; height: number }, setScale: (scale: number) => void = () => {},
) {
  return bindViewport(svg, controls, board, ({ x, y, scale }) => {
    world.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`)
    setScale(scale)
  })
}
