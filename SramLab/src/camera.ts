export type Viewport = { scale: number; x: number; y: number; width: number; height: number }
type Position = { x: number; y: number }
type Options = {
  zoomAnchor?: (view: Viewport, pointer?: Position) => Position | undefined
  magnification?: boolean
  maxZoom?: number
  animate?: boolean
}
type Controls = { minus: HTMLButtonElement; plus: HTMLButtonElement; home: HTMLButtonElement; readout: HTMLOutputElement }

export function bindViewport(
  surface: SVGSVGElement | HTMLCanvasElement, controls: Controls,
  board: { width: number; height: number }, render: (view: Viewport) => void,
  options: Options = {},
) {
  const events: GlobalEventHandlers = surface
  const margin = 18
  let width = 1
  let height = 1
  let fit = { scale: 1, x: 0, y: 0 }
  let camera = fit
  let atHome = true
  let animation = 0
  let destination: typeof camera | undefined
  let ignoreClick = false
  let dragging = false
  const pointers = new Map<number, { x: number; y: number }>()
  const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })

  function limits() {
    return { min: fit.scale * 0.56, max: options.maxZoom ? fit.scale * options.maxZoom : Math.max(3.8, fit.scale * 5) }
  }

  function draw() {
    const magnification = camera.scale / fit.scale
    controls.readout.value = options.magnification ? magnification.toFixed(magnification < 10 ? 1 : 0) + '×'
      : `${Math.round(100 * magnification)}%`
    controls.minus.disabled = camera.scale <= limits().min
    controls.plus.disabled = camera.scale >= limits().max
    render({ ...camera, width, height })
  }

  function stopMotion() {
    if (animation) window.cancelAnimationFrame(animation)
    animation = 0
    destination = undefined
  }

  function between(a: typeof camera, b: typeof camera, t: number) {
    const ease = t * t * (3 - 2 * t)
    const scale = a.scale * (b.scale / a.scale) ** ease
    const fraction = a.scale === b.scale ? ease : (scale - a.scale) / (b.scale - a.scale)
    return { scale, x: a.x + fraction * (b.x - a.x), y: a.y + fraction * (b.y - a.y) }
  }

  // A short continuous trip keeps a distant block in context. Direct
  // manipulation (wheel, drag, pinch) always takes over immediately.
  function move(next: typeof camera, home: boolean) {
    stopMotion()
    atHome = home
    const start = camera
    if (!options.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      camera = next
      draw()
      return
    }
    // Between distant pins, briefly frame both endpoints. Sliding at MOS
    // scale across many screens would lose the trace between bends.
    const x1 = (width / 2 - start.x) / start.scale, y1 = (height / 2 - start.y) / start.scale
    const x2 = (width / 2 - next.x) / next.scale, y2 = (height / 2 - next.y) / next.scale
    const span = Math.max(Math.abs(x2 - x1) / width, Math.abs(y2 - y1) / height)
    const scale = Math.max(limits().min, .72 / span)
    const via = scale < Math.min(start.scale, next.scale) * .7
      ? { scale, x: (width - (x1 + x2) * scale) / 2, y: (height - (y1 + y2) * scale) / 2 } : null
    const change = Math.abs(Math.log(next.scale / start.scale))
    if (!via && change < .5) {
      camera = next
      draw()
      return
    }
    const began = performance.now()
    const duration = via ? 520 : Math.min(460, 180 + change * 60)
    destination = next
    function step(now: number) {
      const t = Math.min(1, Math.max(0, (now - began) / duration))
      if (t === 1) {
        camera = next
        stopMotion()
      } else {
        camera = !via ? between(start, next, t) : t < .5
          ? between(start, via, t * 2) : between(via, next, t * 2 - 1)
        animation = window.requestAnimationFrame(step)
      }
      draw()
    }
    animation = window.requestAnimationFrame(step)
  }

  function home() {
    move(fit, true)
  }

  function keepVisible(point: Position) {
    // Leave room for the terminal, its neighbours and the corner overview.
    // Only surfaces which supply a zoom anchor opt into this constraint.
    const keep = (n: number, size: number) => {
      const inset = Math.min(size * .34, Math.max(104, size * .18))
      return Math.min(size - inset, Math.max(inset, n)) - n
    }
    camera.x += keep(point.x, width)
    camera.y += keep(point.y, height)
  }

  function resize() {
    const size = surface.getBoundingClientRect()
    if (size.width <= 0 || size.height <= 0 || (size.width === width && size.height === height)) return
    const scale = Math.max(0.0001, Math.min((size.width - margin * 2) / board.width, (size.height - margin * 2) / board.height))
    fit = {
      scale, x: (size.width - board.width * scale) / 2,
      y: (size.height - board.height * scale) / 2,
    }
    if (destination) camera = destination
    stopMotion()
    const anchor = options.zoomAnchor?.({ ...camera, width, height })
    const offsetX = (size.width - width) / 2
    const offsetY = (size.height - height) / 2
    width = size.width
    height = size.height
    if (atHome) camera = fit
    else {
      camera = { ...camera, x: camera.x + offsetX, y: camera.y + offsetY }
      if (anchor) keepVisible({ x: anchor.x + offsetX, y: anchor.y + offsetY })
    }
    draw()
  }

  function zoom(factor: number, x?: number, y?: number, destinationX?: number, destinationY?: number) {
    const { min, max } = limits()
    stopMotion()
    const scale = Math.max(min, Math.min(max, camera.scale * factor))
    const ratio = scale / camera.scale
    const pointer = x !== undefined && y !== undefined ? { x, y } : undefined
    const anchor = ratio > 1 ? options.zoomAnchor?.({ ...camera, width, height }, pointer) : undefined
    const origin = pointer ?? anchor ?? { x: width / 2, y: height / 2 }
    const dx = destinationX ?? origin.x, dy = destinationY ?? origin.y
    camera = { scale, x: dx - (origin.x - camera.x) * ratio, y: dy - (origin.y - camera.y) * ratio }
    // Preserve cursor/pinch zoom while the selected point is in the safe
    // area. Explicit panning is always free.
    if (anchor) keepVisible({ x: dx + (anchor.x - origin.x) * ratio, y: dy + (anchor.y - origin.y) * ratio })
    atHome = false
    draw()
  }

  function pan(dx: number, dy: number) {
    stopMotion()
    camera = { ...camera, x: camera.x + dx, y: camera.y + dy }
    atHome = false
    draw()
  }

  function focus(x: number, y: number, scale: number) {
    const { min, max } = limits()
    const next = Math.max(min, Math.min(max, scale))
    move({ scale: next, x: width / 2 - next * x, y: height / 2 - next * y }, false)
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
