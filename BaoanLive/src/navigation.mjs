// Metres. The screens face +Z. Heading zero looks down the pitch towards -Z.
export const TAU = Math.PI * 2
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const mix = (a, b, t) => a + (b - a) * t
export function boundary(angle) {
  // A track with two straight sides and two semicircles, outside the safety strip.
  const s = Math.abs(Math.sin(angle)),
    c = Math.abs(Math.cos(angle))
  return 51 * c < 38 * s ? 51 / s : 38 * c + Math.sqrt(51 ** 2 - (38 * s) ** 2)
}

export function tiers(angle) {
  const r = boundary(angle)
  const depth = 109 - r
  const rise = depth * 0.43
  return { r, middle: r + 0.47 * depth, concourse: r + 0.47 * depth + 3, lo: rise * 0.4 + 1, hi: rise + 3.8 }
}

export function floor(x, z) {
  const { r, middle, concourse, lo, hi } = tiers(Math.atan2(x, z))
  const d = Math.hypot(x, z)
  // Smooth ramps alongside the visible steps prevent camera shake on stairways.
  if (d <= r) return 0
  if (d < middle) return mix(0, lo, (d - r) / (middle - r))
  if (d < concourse - 1) return lo
  if (d < concourse) return mix(lo, lo + 2.8, d - concourse + 1)
  return mix(lo + 2.8, hi, (d - concourse) / (109 - concourse))
}

export const views = [
  { name: '内场中区', x: 0, z: -6, pitch: 0.159, yaw: 0, icon: 'crowd' },
  { name: '前排舞台', x: -6, z: -35, pitch: 0.29, yaw: -0.19, icon: 'mic' },
  { name: '侧面看台', x: -84, z: -14, pitch: -0.06, yaw: -1.12, icon: 'seat' },
  { name: '全场鸟瞰', x: 0, z: 134, y: 158, pitch: -0.962, yaw: 0, icon: 'aerial' },
]

export function place(player, view) {
  Object.assign(player, view, {
    y: view.y ?? floor(view.x, view.z),
    vx: 0,
    vz: 0,
    vy: 0,
    inAir: false,
    aerial: !!view.y,
    stride: 0,
    bob: 0,
  })
}

export function move(player, dx, dz) {
  const { x, z } = player
  player.x += dx
  player.z += dz
  if (player.aerial) {
    player.x = clamp(player.x, -155, 155)
    player.z = clamp(player.z, -155, 155)
    return
  }
  // The front-of-house barrier surrounds the entire raised deck.
  const left = -39.7,
    right = 39.7,
    front = -47.8,
    back = -70.4
  if (player.x > left && player.x < right && player.z < front && player.z > back) {
    if (z >= front) player.z = front
    else if (z <= back) player.z = back
    else player.x = x <= left ? left : right
  }
  const radius = Math.hypot(player.x, player.z)
  if (radius > 108) {
    player.x *= 108 / radius
    player.z *= 108 / radius
  }
}

export function jump(p) {
  if (p.inAir || p.aerial) return
  p.vy = 6.5
  p.inAir = true
}

export function advance(p, right, forward, running, elapsed) {
  const gain = (p.aerial ? 25 : running ? 10 : 4.7) / Math.max(1, Math.hypot(right, forward))
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  // Limit each step so a slow frame cannot skip collisions or a landing.
  for (let left = Math.min(elapsed, 0.16); left > 0; left -= 1 / 90) {
    const dt = Math.min(left, 1 / 90),
      a = 1 - Math.exp(-dt * 14)
    p.vx = mix(p.vx, (right * c - forward * s) * gain, a)
    p.vz = mix(p.vz, (-forward * c - right * s) * gain, a)
    move(p, dt * p.vx, dt * p.vz)
    if (p.aerial) continue
    const ground = floor(p.x, p.z)
    if (p.inAir) {
      p.vy -= dt * 18
      p.y += dt * p.vy
      if (p.y <= ground) {
        p.vy = 0
        p.inAir = false
      }
    }
    if (!p.inAir) p.y = ground
    const speed = Math.hypot(p.vx, p.vz)
    p.stride += dt * speed * (running ? 1.75 : 2.3)
    p.bob = mix(p.bob, p.inAir ? 0 : Math.sin(p.stride) * Math.min(speed * 0.007, 0.048), a)
  }
}
