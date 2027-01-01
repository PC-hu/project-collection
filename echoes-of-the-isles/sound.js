let a,
  master,
  wind,
  noise,
  source,
  enabled = true
export function audioStart() {
  if (!enabled) return
  if (a) {
    if (a.state === 'suspended') a.resume().catch(() => {})
    return
  }
  try {
    a = new AudioContext()
    master = a.createGain()
    master.gain.value = 0.32
    master.connect(a.destination)
    noise = a.createBuffer(1, 4 * a.sampleRate, a.sampleRate)
    const arr = noise.getChannelData(0)
    for (let j = 0; j < arr.length; j++) arr[j] = (Math.random() - 0.5) * 2
    source = a.createBufferSource()
    source.buffer = noise
    source.loop = true
    wind = a.createBiquadFilter()
    wind.type = 'lowpass'
    wind.frequency.value = 280
    wind.Q.value = 0.1
    const level = a.createGain()
    level.gain.value = 0.19
    source.connect(wind).connect(level).connect(master)
    source.start()
  } catch {
    a = null
  }
}
export function breeze(t, move) {
  if (wind)
    wind.frequency.setTargetAtTime(
      (move ? 670 : 365) + 85 * Math.sin(t * 0.66),
      a.currentTime,
      0.33,
    )
}
export function soundOn() {
  return enabled
}
export function toggleSound() {
  enabled = !enabled
  if (enabled) audioStart()
  if (master) master.gain.setTargetAtTime(enabled ? 0.32 : 0, a.currentTime, 0.03)
}
export function fx(kind = 'tap') {
  if (!a || !enabled) return
  const [freq, end, len, vol, q] = {
    swing: [2311, 366, 0.22, 0.46, 1.35],
    hit: [204, 90, 0.17, 0.71, 2.45],
    tap: [1615, 710, 0.104, 0.14, 6],
    wind: [820, 135, 0.6, 0.44, 0.7],
    pick: [2920, 4270, 0.31, 0.09, 15],
    power: [312, 2184, 0.73, 0.34, 2.8],
    step: [280, 128, 0.092, 0.32, 2],
  }[kind]
  const t = a.currentTime,
    src = a.createBufferSource(),
    filter = a.createBiquadFilter(),
    level = a.createGain()
  src.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(freq, t)
  filter.frequency.exponentialRampToValueAtTime(end, t + len)
  filter.Q.value = q
  level.gain.setValueAtTime(0.0001, t)
  level.gain.exponentialRampToValueAtTime(vol, t + 0.013)
  level.gain.exponentialRampToValueAtTime(0.0001, t + len)
  src.connect(filter).connect(level).connect(master)
  src.start(t, Math.random())
  src.stop(t + len)
}
