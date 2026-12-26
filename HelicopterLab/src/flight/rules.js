export const PAD_RADIUS = 8
export const PULSE_RADIUS = 17
export const PULSE_TIME = 0.8

export const beacons = [
  { x: -38, y: 8, z: 0 },
  { x: -73, y: 13, z: -29 },
  { x: -118, y: 19, z: -8 },
  { x: -95, y: 14, z: 39 },
]

const limits = { west: -178, east: 54, side: 100, height: 51 }
const padBonus = 150
const beaconPoints = 100
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

export function terrainHeight(x, z) {
  const edge = clamp(Math.max(Math.abs(z) - 53, -x - 134, x - 28) / 74, 0, 1)
  const base = Math.min(1, Math.max(0, (Math.hypot(x, z) - 10) / 16))
  const ripple = 0.9 * (1 + Math.sin(x * 0.11 + z * 0.058) * Math.cos(z * 0.087))
  const ridge = 21 + 9 * Math.sin(x * 0.058 - z * 0.046) + 9 * Math.cos(z * 0.114 + x * 0.035)
  return base * ripple + edge * edge * ridge
}

export function newFlight() {
  return {
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    yaw: 0, phase: 0, tilt: 0, bank: 0,
    landed: true, started: false, complete: false,
    elapsed: 0, score: 0, visited: 0,
    pulse: null, cooldown: 0,
  }
}

export function emitPulse(flight) {
  if (flight.landed || flight.complete || flight.cooldown > 0) return false
  const { x, y, z } = flight
  flight.pulse = { x, y: y + 1.5, z, age: 0 }
  flight.cooldown = 1.25
  return true
}

export function advanceFlight(flight, input, dt) {
  const blend = 1 - Math.exp(-dt * 5)
  const { forward, side, lift, turn, sensitivity } = input
  flight.yaw += turn * sensitivity * 1.55 * dt
  const sin = Math.sin(flight.yaw), cos = Math.cos(flight.yaw)
  const canMove = !flight.landed || lift > 0
  const speed = canMove ? 26 / Math.max(1, Math.hypot(forward, side)) : 0
  flight.vx += ((-cos * forward - sin * side) * speed - flight.vx) * blend
  flight.vz += ((sin * forward - cos * side) * speed - flight.vz) * blend
  flight.vy += (lift * 12 - flight.vy) * blend
  flight.x = clamp(flight.x + flight.vx * dt, limits.west, limits.east)
  flight.z = clamp(flight.z + flight.vz * dt, -limits.side, limits.side)

  const floor = terrainHeight(flight.x, flight.z)
  flight.y = clamp(flight.y + flight.vy * dt, floor, limits.height)
  flight.landed = flight.y <= floor + 0.015 && lift <= 0
  if (flight.landed) {
    flight.y = floor
    flight.vx = flight.vy = flight.vz = 0
  }
  if (flight.y === limits.height && flight.vy > 0) flight.vy = 0

  const pitch = flight.landed ? 0 : forward * 0.12
  const roll = flight.landed ? 0 : side * 0.15 + turn * 0.09
  flight.tilt += (pitch - flight.tilt) * blend
  flight.bank += (roll - flight.bank) * blend
  flight.phase = (flight.phase + dt * (flight.landed ? 5 : 19)) % (Math.PI * 2)

  flight.started ||= !flight.landed
  if (flight.started && !flight.complete) flight.elapsed += dt
  flight.cooldown = Math.max(0, flight.cooldown - dt)
  if (flight.pulse) {
    const pulse = flight.pulse
    const oldRadius = (pulse.age / PULSE_TIME) * PULSE_RADIUS
    pulse.age += dt
    const radius = Math.min(1, pulse.age / PULSE_TIME) * PULSE_RADIUS
    const beacon = beacons[flight.visited]
    if (beacon) {
      const distance = Math.hypot(pulse.x - beacon.x, pulse.y - beacon.y, pulse.z - beacon.z)
      if (distance >= oldRadius && distance <= radius) {
        flight.visited += 1
        flight.score += beaconPoints
      }
    }
    if (pulse.age >= PULSE_TIME) flight.pulse = null
  }

  if (!flight.complete && flight.visited === beacons.length && flight.landed && Math.hypot(flight.x, flight.z) < PAD_RADIUS) {
    flight.complete = true
    flight.score += padBonus
  }
}
