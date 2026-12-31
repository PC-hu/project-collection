export function engrave() {
  // A fixed dial behind the object keeps the moving silhouette easy to read.
  document.querySelector('#ticks').innerHTML = Array.from({ length: 240 }, (_, i) => {
    if (i % 60 === 0) return ''
    if (i % 5 === 0) return '<path transform="rotate(' + i*1.5 + ')" d="M0 -362v11"/>'
    return '<use href="#tick" transform="rotate(' + i*1.5 + ')"/>'
  }).join('')
  const dust = document.querySelector('#dust')
  const c = dust.getContext('2d')
  function scatter() {
    const d = Math.min(devicePixelRatio, 2)
    const w = innerWidth, h = innerHeight
    dust.width = w*d
    dust.height = h*d
    c.setTransform(d, 0, 0, d, 0, 0)
    let seed = 718
    function rand() {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < w*h / 1670; i++) {
      const x = rand()*w, y = rand()*h, k = rand()**4
      const r = .20 + k*.76
      const color = rand() < .64 ? '#ffd79c' : '#acdbff'
      c.globalAlpha = (.11 + rand()*.57)*Math.min(1,y/100, (h-y)/158)
      if (k > .84) {
        const flare = c.createRadialGradient(x,y,.1,x,y,8)
        flare.addColorStop(0, color+'38')
        flare.addColorStop(.32, color+'11')
        flare.addColorStop(1, color+'00')
        c.fillStyle = flare
        c.fillRect(x-8,y-8,16,16)
      }
      c.fillStyle = color
      c.beginPath()
      c.arc(x,y,r,0,Math.PI*2)
      c.fill()
    }
  }
  scatter()
  window.addEventListener('resize', scatter)
}
