export function element<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector)
  if (!node) throw new Error(`Missing element ${selector}`)
  return node
}

export function bindPlayback(
  next: HTMLButtonElement, play: HTMLButtonElement, step: () => boolean, render: () => void,
) {
  let playing = false
  let timer: number | undefined

  function stop() {
    window.clearTimeout(timer)
    timer = undefined
    playing = false
  }

  function advance() {
    if (!step()) stop()
    if (playing) timer = window.setTimeout(advance, 760)
    render()
  }

  next.addEventListener('click', advance)
  play.addEventListener('click', () => {
    if (playing) {
      stop()
      render()
    } else {
      playing = true
      advance()
    }
  })

  return { get playing() { return playing }, stop }
}
