import { clamp, angleDiff, toward, inRiver, street, stops, limit, bank } from './layout.js'

export class Player {
  mode = 'walk'
  speed = 0
  vy = 0
  stride = 0
  steer = 0
  view = 0
  pitch = 0
  freeLook = 0
  zoom = 1
  constructor(solids) {
    this.solids = solids
    this.travel(stops[0])
  }
  travel(stop) {
    this.mode = 'walk'
    this.speed = this.vy = this.steer = this.y = this.freeLook = 0
    this.pitch = stop.pitch ?? 0
    this.zoom = 1
    this.x = stop.x
    this.z = stop.z
    this.yaw = this.view = stop.yaw
  }
  change(mode) {
    if (this.mode === mode) return
    const { x, z, view } = this
    this.speed = this.vy = this.steer = this.freeLook = 0
    this.pitch = mode === 'fly' ? 0.16 : mode === 'drive' ? 0.085 : 0
    this.zoom = 1
    this.mode = mode
    if (mode === 'fly') {
      this.yaw = view
      this.y = Math.max(this.y, 3)
      while (this.solids.blocked(x, this.y, z, 0.65, 0.6) && this.y < 375) this.y++
      return
    }
    this.y = 0
    if (mode === 'drive' || inRiver(x, z, 0.55) || this.solids.blocked(x, 0, z, 0.42, 1.8)) {
      Object.assign(this, street(x, z, view))
      this.view = this.yaw
    } else if (Math.abs(x) < bank) this.yaw = view
  }
  look(dx, dy) {
    this.view += dx
    this.pitch = clamp(this.pitch + dy, -0.95, 1.34)
    this.freeLook = 1.25
  }
  move(dx, dy, dz) {
    const fly = this.mode === 'fly', drive = this.mode === 'drive'
    const radius = fly ? 0.65 : drive ? 1.2 : 0.42
    const height = fly ? 0.6 : drive ? 1.5 : 1.8
    const blocked = (x, y, z) => {
      if (Math.abs(x) > limit.x || Math.abs(z) > limit.z) return true
      if (!fly && inRiver(x, z, radius)) return true
      // Sample both axles too, so the nose and tail can't pass through buildings.
      if (drive) {
        const ax = 1.02 * Math.sin(this.yaw), az = -1.02 * Math.cos(this.yaw)
        for (const side of [-1, 1]) {
          const sx = x + ax * side, sz = z + az * side
          if (inRiver(sx, sz, radius) || this.solids.blocked(sx, 0, sz, radius, height)) return true
        }
      }
      return this.solids.blocked(x, y, z, radius, height)
    }
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 0.35))
    for (let i = 0; i < count; i++) {
      const nx = this.x + dx / count, nz = this.z + dz / count
      const ny = clamp(this.y + dy / count, fly ? 1.45 : 0, 375)
      if (dy && !blocked(this.x, ny, this.z)) this.y = ny
      else if (dy) this.vy = 0
      if (!blocked(nx, this.y, nz)) {
        this.x = nx
        this.z = nz
      } else if (drive) {
        this.speed *= -0.12
        return i > 0
      } else {
        if (!blocked(nx, this.y, this.z)) this.x = nx
        if (!blocked(this.x, this.y, nz)) this.z = nz
      }
    }
    return true
  }
  step(dt, { forward = 0, right = 0, boost = false, up = false, down = false } = {}) {
    this.freeLook = Math.max(0, this.freeLook - dt)
    if (this.mode === 'drive') {
      const reverse = this.speed * forward < 0
      const target = forward < 0 ? 12 * forward : forward * (boost ? 54 : 36)
      this.speed = toward(this.speed, up ? 0 : target, dt * (up ? 44 : reverse ? 28 : forward ? 14 : 8))
      this.steer = toward(this.steer, right, 6 * dt)
      const turn = this.steer * clamp(this.speed / 5, -1, 1) * (2.25 - Math.min(1.08, Math.abs(this.speed) * 0.03))
      const oldYaw = this.yaw
      this.yaw += turn * dt
      if (!this.freeLook && Math.abs(this.speed) > 0.5) this.view += angleDiff(this.yaw, this.view) * (1 - Math.exp(-6 * dt))
      const moved = this.move(Math.sin(this.yaw) * this.speed * dt, 0, -Math.cos(this.yaw) * this.speed * dt)
      if (!moved) this.yaw = oldYaw
    } else {
      const fly = this.mode === 'fly'
      const magnitude = Math.min(1, Math.hypot(right, forward))
      const velocity = fly ? (boost ? 57 : 25) : (boost ? 9.5 : 4.5)
      this.speed = toward(this.speed, magnitude * velocity, (fly ? 55 : 24) * dt)
      if (magnitude > 0) {
        const heading = this.view + Math.atan2(right, forward)
        this.yaw += angleDiff(heading, this.yaw) * (1 - Math.exp(-dt * (fly ? 7 : 19)))
      }
      if (fly) this.vy = toward(this.vy, (Number(up) - Number(down)) * (boost ? 37 : 18), 74 * dt)
      else {
        if (up && (this.y === 0 || this.solids.blocked(this.x, this.y - 0.011, this.z, 0.42, 0.011))) this.vy = 7
        this.vy = Math.max(-18, this.vy - 20 * dt)
      }
      this.move(Math.sin(this.yaw) * this.speed * dt, this.vy * dt, -Math.cos(this.yaw) * this.speed * dt)
      if (!fly && this.y < 0.001) this.y = this.vy = 0
    }
    this.stride += Math.abs(this.speed) * dt
  }
}
