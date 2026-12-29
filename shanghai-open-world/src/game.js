import * as T from 'three'
import { walker, gull, coupe, ferry } from '../assets/index.js'
import { buildCity } from './city.js'
import { flightTrial } from './flight.js'
import { streetLife } from './life.js'
import { sunlight } from './lighting.js'
import { bundView } from './bund/view.js'
import { Player } from './player.js'
import { atmosphere } from './atmosphere.js'
import { contactTexture, plane } from './surfaces.js'
import { inRiver, angleDiff, clamp, limit } from './layout.js'

export function createGame(canvas, notify) {
  const renderer = new T.WebGLRenderer({ antialias: true, canvas, powerPreference: 'high-performance' })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 1, 0.08, 3400)
  const lighting = atmosphere(scene, renderer)
  const city = buildCity(scene)
  const trial = flightTrial(scene)
  const player = new Player(city.solids)
  const light = sunlight(scene, renderer, city.blocks)
  const animate = streetLife(scene)
  const figures = { walk: walker(), fly: gull(), drive: coupe() }
  scene.add(...Object.values(figures))
  for (const body of Object.values(figures)) body.traverse(object => {
    if (object.isMesh) object.castShadow = true
  })
  const contact = plane(scene, 0, 0.099, 0, 1, 1, 0xffffff, contactTexture())
  contact.material.transparent = true
  contact.material.depthWrite = false
  const boats = [ferry(), ferry(), ferry()]
  for (const boat of boats) boat.layers.enable(1)
  scene.traverse(obj => { if (obj.isLight) obj.layers.enable(1) })
  scene.add(...boats)
  const eye = new T.Vector3(), offset = new T.Vector3(), normal = new T.Vector3()
  let time = 0, targetDistance = 0, lastMode, quality = 1, lastX = Infinity, lastZ = Infinity
  let photo, framed = false
  function setPhoto(active) {
    if (active) photo ??= bundView(renderer, scene.environment)
    framed = active
    resize()
  }
  function resize(level = quality) {
    quality = level
    lastX = Infinity
    const ratio = [0.72, 1.15, 1.8][level]
    const w = framed ? Math.min(innerWidth, innerHeight * 1.5) : innerWidth
    const h = framed ? w / 1.5 : innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, ratio, Math.sqrt([960000, 2080000, 4150000][level] / (w * h))))
    renderer.setSize(w, h, false)
    if (framed) return photo.resize(level)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }

  function pose(p) {
    for (const [mode, body] of Object.entries(figures)) body.visible = p.mode === mode
    const model = figures[p.mode]
    model.position.set(p.x, p.y + 0.019, p.z)
    model.rotation.set(0, -p.yaw, 0, 'YXZ')
    if (p.mode === 'walk') {
      const cycle = Math.sin(p.stride * 2.442)
      const run = Math.min(p.speed / 6, 1)
      const step = p.y > 0 ? 0.54 : cycle * 0.787 * run
      model.position.y += Math.abs(cycle) * 0.081 * run
      model.children[0].position.y = 0.864 + Math.sin(time * 2.7) * 0.008
      for (const [i, s] of [[1, -1], [3, 1]]) {
        model.children[i].rotation.x = s * step
        model.children[i + 1].rotation.x = -s * step * 0.91 + 0.076
        model.children[i + 1].rotation.z = s * (0.058 + 0.026 * Math.sin(time * 1.8))
      }
    } else if (p.mode === 'fly') {
      const flap = (Math.sin(time * 6.9) * 0.447 + 0.106) * (p.vy > 0 || p.speed < 12 ? 1.35 : 0.39)
      model.children[0].rotation.z = -flap
      model.children[1].rotation.z = flap
      model.rotation.x = clamp(p.vy * 0.023, -0.6, 0.6)
      model.rotation.z = clamp(angleDiff(p.yaw, p.view) * 0.39, -0.56, 0.56) * Math.min(1, p.speed / 7)
      model.position.y += Math.sin(time * 3.6) * 0.07
    } else model.rotation.z = p.steer * Math.min(Math.abs(p.speed) * 0.002, 0.037)
    contact.visible = p.y < 8 && !inRiver(p.x, p.z)
    contact.position.set(p.x, 0.106, p.z)
    contact.rotation.z = -p.yaw
    contact.material.opacity = Math.max(0, 1 - p.y * 0.125)
    contact.scale.set(...(p.mode === 'drive' ? [3.83, 6.31, 1] : [1.64, 1.08, 1]))
  }
  function follow(p, dt) {
    const fly = p.mode === 'fly', drive = p.mode === 'drive'
    const far = (fly ? 5.5 : drive ? 8.92 : 7.05) * p.zoom
    const pitch = p.pitch + (fly ? 0.168 : drive ? 0.153 : 0.16)
    normal.set(-Math.sin(p.view) * Math.cos(pitch), Math.sin(pitch), Math.cos(p.view) * Math.cos(pitch))
    eye.set(p.x, p.y + (fly ? 0.434 : drive ? 0.89 : 1.18), p.z)
    normal.y = Math.max(normal.y, (0.46 - eye.y) / far)
    let dist = far
    for (let i = 0.269; i < far; i += 0.247) {
      offset.copy(eye).addScaledVector(normal, i)
      if (offset.y < 0.42 || city.solids.blocked(offset.x, offset.y - 0.17, offset.z, 0.232, 0.34)) {
        dist = Math.max(0.191, i - 0.29)
        break
      }
    }
    if (p.mode !== lastMode || dist < targetDistance) targetDistance = dist
    else targetDistance = T.MathUtils.damp(targetDistance, dist, 9, dt)
    lastMode = p.mode
    camera.position.copy(eye).addScaledVector(normal, targetDistance)
    const tilt = -p.pitch + (fly ? 0 : 0.043)
    camera.rotation.set(tilt, -p.view, 0, 'YXZ')
    if (targetDistance < (drive ? 2.6 : 0.92)) figures[p.mode].visible = false
  }
  let atEdge = false
  function render(dt, input, elapsed) {
    if (framed) return photo.draw(dt)
    time += dt
    const steps = Math.max(1, Math.ceil(dt * 60))
    for (let i = 0; i < steps; i++) player.step(dt / steps, input)
    const edge = Math.abs(player.x) > limit.x - 1 || Math.abs(player.z) > limit.z - 1
    if (edge && !atEdge) notify('已到达城区边缘，可转向或打开地图')
    atEdge = edge
    trial.update(player, elapsed, notify)
    pose(player)
    follow(player, dt)
    if (Math.hypot(player.x - lastX, player.z - lastZ) > 9) {
      lastX = player.x
      lastZ = player.z
      city.nearby(lastX, lastZ, [103, 193, 264][quality])
    }
    boats.forEach((boat, i) => {
      const path = ((time * (4 + i) + [412, 299, 591][i]) % 684) - 342
      boat.position.set([-69, 47, 95][i], -1.54 + Math.sin(time * 0.9 + i) * 0.091, i === 1 ? path : -path)
      boat.rotation.y = i === 1 ? Math.PI : 0
    })
    animate(player, dt, time, quality)
    light(player, time, quality)
    lighting(camera, time, quality)
    renderer.render(scene, camera)
  }
  return { player, trial, render, resize, setPhoto, blocks: city.blocks }
}
