// XY in mm as seen from the dial. Positive angles are counterclockwise.
export const TAU = Math.PI * 2
export const axis = {
  drum: [-3.5, 5.9],
  center: [0, 0],
  third: [5, -2.95],
  fourth: [0, -7.35],
  escape: [-5.12, -7.38],
  balance: [-9.6, -1.9],
  minute: [3.15, 1.25],
  setter: [3.15 + (Math.hypot(3.15, 1.25) * 64) / 48, 1.25],
  ratchet: [-3.5, 5.9],
  winding: [6.15, 5.38],
  crown: [
    6.15 + ((Math.hypot(9.65, 0.52) * 32) / 58) * 0.75,
    5.38 - ((Math.hypot(9.65, 0.52) * 32) / 58) * Math.sqrt(1 - 0.75 ** 2),
  ],
  cannon: [0, 0],
  hour: [0, 0],
}

export function pair(a, b, teeth, leaves, z) {
  const dx = axis[b][0] - axis[a][0],
    dy = axis[b][1] - axis[a][1]
  const distance = Math.hypot(dx, dy)
  const module = (2 * distance) / (teeth + leaves)
  const line = Math.atan2(dy, dx)
  // A tooth on one end of the line of centres meets a gap on the other.
  return [
    { id: a, n: teeth, r: (module * teeth) / 2, angle: line, z },
    { id: b, n: leaves, r: (module * leaves) / 2, angle: line + Math.PI + Math.PI / leaves, z },
  ]
}
export const going = [
  pair('drum', 'center', 84, 14, 0),
  pair('center', 'third', 80, 10, -1.36),
  pair('third', 'fourth', 75, 10, -0.92),
  pair('fourth', 'escape', 80, 8, -0.48),
]
export const motion = [pair('cannon', 'minute', 12, 36, 0.95), pair('minute', 'hour', 10, 40, 1.33)]
export const corrector = pair('minute', 'setter', 36, 28, 0.95)
corrector[1].angle += ((corrector[0].angle - motion[0][1].angle) * 36) / 28
corrector[0].angle = motion[0][1].angle
export const winding = [pair('ratchet', 'winding', 64, 52, 0.55), pair('winding', 'crown', 52, 12, 0.55)]
// The winding wheel meshes twice on the same plane. Index the crown pinion against its actual tooth phase.
winding[1][1].angle += ((winding[1][0].angle - winding[0][1].angle) * 52) / 12
winding[1][0].angle = winding[0][1].angle
export const ratio = ([a, b]) => -a.n / b.n
export const escapeTeeth = 15
// The opposite pallet lies 3.5 tooth pitches away from the first.
// Transform the two contact points into the frame of the swinging fork.
export const lock = {
  radius: 2.48,
  leverArm: 2.95,
  halfSwing: Math.PI / 30,
  halfSpan: (1.75 * TAU) / escapeTeeth,
}
export function pallet(sign) {
  const x = lock.radius * Math.cos(lock.halfSpan) - lock.leverArm
  const y = sign * lock.radius * Math.sin(lock.halfSpan)
  const c = Math.cos(lock.halfSwing),
    s = sign * Math.sin(lock.halfSwing)
  return [x * c + y * s, y * c - x * s]
}
export const beatsPerSec = 5
export const beatAngle = TAU / (2 * escapeTeeth)
const drumStep = beatAngle / going.reduce((r, p) => r * ratio(p), 1)
export const capacity = Math.round((6 * TAU) / drumStep)
const retention = 0.972 // balance energy retained per half swing
const equilibrium = (x) => 0.48 + 0.52 * x // dimensionless mainspring torque
const smooth = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x))

export class Calibre {
  elapsed = 0
  released = 0
  setting = (10 * 60 + 8) * 60 + 36
  constructor(fraction = 0.72) {
    this.stock = Math.round(capacity * fraction)
    this.energy = equilibrium(this.stock / capacity)
  }
  wind(hours = 3) {
    const increment = Math.min(capacity - this.stock, Math.round(hours * 3600 * beatsPerSec))
    if (!this.stock) this.energy = equilibrium(increment / capacity) * 0.7
    this.stock += increment
    return increment
  }
  setMinutes(minutes) {
    this.setting += Math.round(minutes) * 60
  }
  advance(seconds) {
    if (!this.stock || seconds <= 0) return
    this.elapsed = Math.min(this.released + this.stock, this.elapsed + seconds * beatsPerSec)
    // A crossing transfers one parcel of work from the preloaded spring.
    const target = Math.floor(this.elapsed + 0.5)
    while (this.released < target) {
      const torque = equilibrium((this.stock - 0.5) / capacity)
      this.energy = this.energy * retention + torque * (1 - retention)
      this.stock--
      this.released++
    }
    if (!this.stock) this.elapsed = this.released
  }
  step() {
    this.advance((this.released + 1 - this.elapsed) / beatsPerSec)
  }
  sample(windingLag = 0, settingLag = 0) {
    const t = this.elapsed,
      phase = t % 1
    const unlock = smooth((phase - 0.466) / 0.068)
    const ticks = Math.floor(t) + unlock
    const amplitude = (280 * Math.sqrt(this.energy) * Math.PI) / 180
    const balance = -amplitude * Math.cos(Math.PI * t)
    const lever = (1 - 2 * unlock) * lock.halfSwing * (Math.floor(t) % 2 ? -1 : 1)
    const angles = { escape: ticks * beatAngle, balance, lever }
    for (const p of going.slice().reverse()) angles[p[0].id] = angles[p[1].id] / ratio(p)
    angles.cannon = angles.center - ((this.setting - settingLag) * TAU) / 3600
    for (const p of motion) angles[p[1].id] = angles[p[0].id] * ratio(p)
    angles.setter = angles.minute * ratio(corrector)
    angles.seconds = angles.fourth - ((this.setting % 60) * TAU) / 60
    angles.ratchet = (this.stock + this.released - windingLag) * drumStep
    for (const p of winding) angles[p[1].id] = angles[p[0].id] * ratio(p)
    return {
      angles,
      amplitude,
      ticks,
      reserve: this.stock / capacity,
      time: this.setting - settingLag + ticks / beatsPerSec,
    }
  }
}
