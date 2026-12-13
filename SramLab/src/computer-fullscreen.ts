import { element } from './lab-controls'

/** Keep the same canvas, machine and inspector mounted when the display changes. */
export function bindComputerFullscreen(canvas: HTMLCanvasElement) {
  const lab = element<HTMLElement>('#computer-lab')
  const toggle = element<HTMLButtonElement>('#cpu-fullscreen')
  const panel = element<HTMLButtonElement>('#cpu-toggle-panel')
  const text = element('#cpu-fullscreen-label')
  const header = element<HTMLElement>('.lab-header')
  const diagram = element<HTMLElement>('.computer-diagram')
  const buses = element<HTMLElement>('.computer-buses')
  const probes = element<HTMLElement>('.computer-probe-panel')
  let expanded = false
  let returnY = 0

  function setPanel(open: boolean) {
    panel.setAttribute('aria-expanded', String(open))
    lab.classList.toggle('with-panel', open)
  }

  function show(on: boolean) {
    if (expanded === on) return
    if (on) returnY = window.scrollY
    expanded = on
    lab.classList.toggle('is-expanded', on)
    document.documentElement.classList.toggle('cpu-expanded', on)
    // In an embedded browser that disallows the Fullscreen API, the fixed
    // viewport still occupies the window. Keep focus inside that viewport.
    header.inert = on
    setPanel(false)
    // In full screen keep the bus controls reachable in the same scrollable
    // console as the switches, including on narrow and landscape displays.
    if (on) probes.before(buses)
    else diagram.append(buses)
    text.textContent = on ? '退出全屏' : '全屏'
    toggle.setAttribute('aria-label', text.textContent)
    toggle.setAttribute('aria-pressed', String(on))
    toggle.title = on ? '退出全屏 (Esc)' : '全屏 (F)'
    const target = on ? canvas : toggle
    target.focus({ preventScroll: true })
    if (!on) window.scrollTo(0, returnY)
  }

  async function enter() {
    show(true)
    if (!document.fullscreenEnabled || !lab.requestFullscreen) return
    try {
      await lab.requestFullscreen()
    } catch {
      // Cross-origin frames and some mobile browsers only support window fill.
    }
  }

  async function leave() {
    if (document.fullscreenElement === lab) {
      try {
        await document.exitFullscreen()
      } catch {
        // The browser may already be handling an Escape key.
        if (document.fullscreenElement === lab) return
      }
    }
    show(false)
  }

  document.addEventListener('fullscreenchange', () => show(document.fullscreenElement === lab))
  toggle.addEventListener('click', () => expanded ? leave() : enter())
  panel.addEventListener('click', () => setPanel(!lab.classList.contains('with-panel')))
  lab.addEventListener('click', event => {
    if (!expanded || !matchMedia('(max-width: 1000px)').matches) return
    if (event.target instanceof Element && event.target.closest('.computer-buses button, [data-track-net], #cpu-trace-phases button')) {
      setPanel(false)
      canvas.focus({ preventScroll: true })
    }
  })
  document.addEventListener('keydown', event => {
    if (lab.hidden || event.repeat || event.defaultPrevented) return
    if (event.key === 'Escape' && expanded) {
      event.preventDefault()
      void leave()
    } else if (event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.altKey && !event.metaKey &&
      !(event.target instanceof HTMLElement && event.target.matches('input, select, textarea, [contenteditable]'))) {
      event.preventDefault()
      if (expanded) void leave()
      else void enter()
    }
  })
  return { leave }
}
